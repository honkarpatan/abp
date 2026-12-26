import { ViewGroup } from '../widgets/ViewGroup.js';
import { cleanId, escapeAttr, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class CoordinatorLayout extends ViewGroup {
    constructor(resolver) {
        super(resolver);
    }

    _estimateAppBarHeight(node) {
        let height = 56;
        for (const child of node.children || []) {
            if (!child.type || !child.type.includes('AppBarLayout')) continue;
            const hAttr = getAttr(child.attributes, 'layout_height');
            if (hAttr && hAttr !== 'wrap_content' && hAttr !== 'match_parent') {
                const parsed = parseFloat(this.converter.parse(hAttr, this.resolver));
                if (parsed > 0) return parsed;
            }
            const hasCollapsing = (child.children || []).some((c) => c.type && c.type.includes('CollapsingToolbarLayout'));
            if (hasCollapsing) {
                const collapsingChild = child.children.find((c) => c.type && c.type.includes('CollapsingToolbarLayout'));
                const ch = getAttr(collapsingChild?.attributes, 'layout_height');
                const parsed = ch && ch !== 'wrap_content' && ch !== 'match_parent'
                    ? parseFloat(this.converter.parse(ch, this.resolver))
                    : 0;
                return parsed > 0 ? parsed : 200;
            }
            // Sum child Toolbar / TabLayout heights inside wrap_content AppBarLayout
            let total = 0;
            for (const sub of child.children || []) {
                const sh = getAttr(sub.attributes, 'layout_height');
                if (sh && sh !== 'wrap_content' && sh !== 'match_parent') {
                    const p = parseFloat(this.converter.parse(sh, this.resolver));
                    total += p > 0 ? p : 56;
                } else if (sub.type?.includes('TabLayout')) {
                    total += 48;
                } else {
                    total += 56;
                }
            }
            height = total > 0 ? total : 56;
        }
        return height;
    }

    _fabGravityStyle(childAttr) {
        const gravity = getAttr(childAttr, 'layout_gravity') || 'bottom|end';
        const mEnd = this.converter.parse(getAttr(childAttr, 'layout_marginEnd') || getAttr(childAttr, 'layout_marginRight') || getAttr(childAttr, 'layout_margin') || '16dp', this.resolver);
        const mStart = this.converter.parse(getAttr(childAttr, 'layout_marginStart') || getAttr(childAttr, 'layout_marginLeft') || getAttr(childAttr, 'layout_margin') || '16dp', this.resolver);
        const mBottom = this.converter.parse(getAttr(childAttr, 'layout_marginBottom') || getAttr(childAttr, 'layout_margin') || '16dp', this.resolver);
        const mTop = this.converter.parse(getAttr(childAttr, 'layout_marginTop') || getAttr(childAttr, 'layout_margin') || '16dp', this.resolver);

        const pos = ['position: absolute !important', 'z-index: 20', 'margin: 0 !important'];
        if (gravity.includes('top')) pos.push(`top: ${mTop}`);
        else if (gravity.includes('center_vertical')) pos.push('top: 50%', 'transform: translateY(-50%)');
        else pos.push(`bottom: ${mBottom}`);

        if (gravity.includes('start') || gravity.includes('left')) pos.push(`left: ${mStart}`);
        else if (gravity.includes('center_horizontal')) pos.push('left: 50%', 'transform: translateX(-50%)');
        else pos.push(`right: ${mEnd}`);

        return pos.join('; ') + ';';
    }

    async render(node, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        let baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        baseStyle = baseStyle.replace('display: flex;', 'display: block !important;');
        if (!baseStyle.includes('position:')) baseStyle += 'position: relative; ';

        const hasAppBar = (node.children || []).some((c) => c.type && c.type.includes('AppBarLayout'));
        const appBarHeight = hasAppBar ? this._estimateAppBarHeight(node) : 0;
        const appBarNode = (node.children || []).find((c) => c.type && c.type.includes('AppBarLayout'));
        const hasCollapsing = Boolean(
            appBarNode && (appBarNode.children || []).some((c) => c.type && c.type.includes('CollapsingToolbarLayout'))
        );
        const appBarScrolls = Boolean(
            hasCollapsing ||
            (appBarNode && (appBarNode.children || []).some((c) => (getAttr(c.attributes, 'layout_scrollFlags') || '').includes('scroll')))
        );

        let collapsedHeight = 56;
        if (appBarNode) {
            for (const sub of appBarNode.children || []) {
                if (sub.type && sub.type.includes('CollapsingToolbarLayout')) {
                    const tb = (sub.children || []).find((t) => t.type && t.type.includes('Toolbar'));
                    const tbH = getAttr(tb?.attributes, 'layout_height');
                    if (tbH && tbH !== 'wrap_content' && tbH !== 'match_parent') {
                        const parsed = parseFloat(this.converter.parse(tbH, this.resolver));
                        if (parsed > 0) collapsedHeight = parsed;
                    }
                }
            }
        }

        const hasScrollingChild = (node.children || []).some((child) => {
            const rawBehavior = getAttr(child.attributes, 'layout_behavior') || '';
            const behavior = this.resolver ? this.resolver.resolveString(rawBehavior) : rawBehavior;
            return behavior.includes('scrolling_view_behavior') || rawBehavior.includes('scrolling_view_behavior');
        });
        const enableCollapseBehavior = hasAppBar && appBarScrolls && hasScrollingChild && appBarHeight > collapsedHeight;

        // Cross-link TabLayout <-> ViewPager2 / ViewPager using ProjectLinker (aapt2-like)
        const tabNode = appBarNode
            ? (appBarNode.children || []).find((c) => c.type && c.type.includes('TabLayout'))
            : (node.children || []).find((c) => c.type && c.type.includes('TabLayout'));
        const pagerNode = (node.children || []).find((c) => c.type && c.type.includes('ViewPager'));

        let linkedPagerPages = [];
        if (pagerNode && this.linker) {
            const explicitTabLabels = tabNode
                ? (tabNode.children || [])
                    .filter((c) => String(c.type || '').includes('TabItem'))
                    .map((c) => this.resolver.resolveString(getAttr(c.attributes, 'text') || 'Tab'))
                : [];
            linkedPagerPages = this.linker.resolvePagerPages(pagerNode, explicitTabLabels);
            if (linkedPagerPages.length > 0) {
                pagerNode._linkedPages = linkedPagerPages;
                if (tabNode && explicitTabLabels.length === 0) {
                    tabNode._linkedTabTitles = linkedPagerPages.map((p) => p.title);
                }
            }
        }

        const childrenHtmlArray = await Promise.all((node.children || []).map(async (child) => {
            const childAttr = child.attributes || {};
            const rawBehavior = getAttr(childAttr, 'layout_behavior') || '';
            const behavior = this.resolver ? this.resolver.resolveString(rawBehavior) : rawBehavior;
            const isScrolling = behavior.includes('scrolling_view_behavior') || rawBehavior.includes('scrolling_view_behavior');

            let html = await renderChildCallback(
                child,
                'CoordinatorLayout',
                null,
                isScrolling ? (enableCollapseBehavior ? 640 : Math.max(0, 640 - appBarHeight)) : null
            );

            if (child.type && child.type.includes('AppBarLayout')) {
                const appBarStyle = enableCollapseBehavior
                    ? `position: absolute !important; top: 0; left: 0; width: 100%; height: ${appBarHeight}px; overflow: hidden; z-index: 10; will-change: height;`
                    : 'position: absolute !important; top: 0; left: 0; width: 100%; overflow: visible !important; z-index: 40;';
                return patchRootElement(html, {
                    addClasses: 'app-bar-layout',
                    appendStyle: appBarStyle
                });
            }

            if (child.type && child.type.includes('FloatingActionButton')) {
                const anchor = getAttr(childAttr, 'layout_anchor');
                const fabPos = anchor
                    ? `position: absolute !important; z-index: 20; top: ${appBarHeight}px; transform: translateY(-50%) scale(1); transform-origin: center center; right: 16px; margin: 0 !important; will-change: top, transform, opacity;`
                    : this._fabGravityStyle(childAttr);
                return patchRootElement(html, {
                    addClasses: 'floating-action-button',
                    addAttrs: anchor ? 'data-anchored="true"' : '',
                    appendStyle: fabPos
                });
            }

            if (isScrolling) {
                const isPager = Boolean(child.type && child.type.includes('ViewPager'));
                const contentStyle = enableCollapseBehavior
                    ? `position: absolute !important; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100% !important; padding-top: ${appBarHeight}px !important; z-index: 1; overflow-y: ${isPager ? 'hidden' : 'auto'}; box-sizing: border-box;`
                    : `position: absolute !important; top: ${appBarHeight}px; left: 0; right: 0; bottom: 0; width: 100%; height: calc(100% - ${appBarHeight}px) !important; z-index: 1; overflow-y: ${isPager ? 'hidden' : 'auto'}; box-sizing: border-box;`;
                return patchRootElement(html, {
                    addClasses: 'coordinator-scrolling-content',
                    appendStyle: contentStyle
                });
            }

            const gravity = getAttr(childAttr, 'layout_gravity') || '';
            const isBottomBar = (child.type && (child.type.includes('BottomNavigationView') || child.type.includes('BottomAppBar')))
                || gravity.includes('bottom');
            if (isBottomBar) {
                return patchRootElement(html, {
                    appendStyle: 'position: absolute !important; bottom: 0; left: 0; right: 0; width: 100%; z-index: 15; margin: 0;'
                });
            }

            return html;
        }));

        const viewId = cleanId(getAttr(attr, 'id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `
            <div ${idAttr} class="android-view view-group coordinator-layout" data-appbar-height="${appBarHeight}" data-collapsed-height="${collapsedHeight}" data-collapse-enabled="${enableCollapseBehavior ? 'true' : 'false'}" style="${baseStyle} width: 100%; height: 100%; overflow: hidden;">
                ${childrenHtmlArray.join('')}
            </div>
        `;
    }
}