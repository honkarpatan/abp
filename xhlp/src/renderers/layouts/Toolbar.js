import { BaseView } from '../widgets/BaseView.js';
import { ActionMenuItemView } from '../widgets/ActionMenuItemView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class Toolbar extends BaseView {
    constructor(resolver) {
        super(resolver);
        this.menuItemRenderer = new ActionMenuItemView(resolver);
    }

    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, 360, 56, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const isInsideCollapsing = parentType === 'CollapsingToolbarLayout';

        // Default Material Toolbar sizing and theme background
        const effectiveAttrs = { ...attr };
        if (!getAttr(effectiveAttrs, 'background') && !isInsideCollapsing) {
            effectiveAttrs['android:background'] = '?attr/colorPrimary';
        }
        if (!getAttr(effectiveAttrs, 'layout_height')) {
            effectiveAttrs['android:layout_height'] = '?attr/actionBarSize';
        }

        let baseStyle = await this.getBaseStyles(effectiveAttrs, parentType || 'ViewGroup');

        const rawTitle = getAttr(attr, 'title') || '';
        const titleText = rawTitle ? this.resolver.resolveString(rawTitle) : '';
        const rawSubtitle = getAttr(attr, 'subtitle') || '';
        const subtitleText = rawSubtitle ? this.resolver.resolveString(rawSubtitle) : '';

        const defaultFg = this.resolver.resolveColor('?attr/colorOnPrimary') || '#FFFFFF';
        const titleTextColor = this.resolver.resolveColor(getAttr(attr, 'titleTextColor') || defaultFg);
        const subtitleTextColor = this.resolver.resolveColor(getAttr(attr, 'subtitleTextColor') || titleTextColor);

        // Height resolution (?attr/actionBarSize -> 56dp)
        const hAttr = getAttr(effectiveAttrs, 'layout_height');
        let resolvedHeight = '56px';
        if (hAttr && hAttr !== 'wrap_content' && hAttr !== 'match_parent') {
            const parsed = this.converter.parse(hAttr, this.resolver);
            if (parsed && parsed !== '0px') resolvedHeight = parsed;
        }

        const bgStyle = isInsideCollapsing
            ? 'background-color: transparent;'
            : (baseStyle.includes('background-color:') ? '' : `background-color: ${this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE'};`);

        // Navigation / hamburger icon — only auto-add inside a DrawerLayout tree
        let navIcon = getAttr(attr, 'navigationIcon');
        const insideDrawer = Boolean(node._inDrawer || parentType === 'DrawerToolbar');
        if (!navIcon && insideDrawer) {
            navIcon = '@drawable/ic_menu';
        }
        let navHtml = '';
        if (navIcon) {
            const iconDrawable = await this.resolver.resolveDrawable(navIcon);
            if (iconDrawable) {
                let src = iconDrawable.value;
                if (iconDrawable.type === 'svg') {
                    const tinted = src.replace(/fill="[^"]*"/g, `fill="${escapeAttr(titleTextColor)}"`);
                    src = `data:image/svg+xml;utf8,${encodeURIComponent(tinted)}`;
                }
                const isMenuIcon = navIcon.includes('ic_menu');
                const toggleAttr = isMenuIcon ? 'data-drawer-toggle="true"' : '';
                navHtml = `<button type="button" ${toggleAttr} aria-label="Navigate" style="background:transparent; border:0; padding:0; margin:0 16px; display:flex; align-items:center; justify-content:center; width:24px; height:24px; cursor:pointer; flex-shrink:0;"><img src="${src}" alt="" style="width:24px; height:24px; object-fit:contain;" /></button>`;
            }
        }

        // Title block: never inject a placeholder 'App' label when no title is set
        const titleOpacity = isInsideCollapsing ? '0' : '1';
        const titleHtml = (titleText || subtitleText) ? `
            <div class="collapsed-title" style="display:flex; flex-direction:column; justify-content:center; min-width:0; flex:1; opacity:${titleOpacity}; transition:opacity 0.2s; ${navIcon ? '' : 'padding-left:16px;'}">
                ${titleText ? `<span style="color:${titleTextColor}; font-size:20px; font-weight:500; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-family:Roboto,sans-serif;">${escapeHtml(titleText)}</span>` : ''}
                ${subtitleText ? `<span style="color:${subtitleTextColor}; opacity:0.85; font-size:13px; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-family:Roboto,sans-serif;">${escapeHtml(subtitleText)}</span>` : ''}
            </div>
        ` : `<div class="collapsed-title" style="flex:1; min-width:0; opacity:${titleOpacity};"></div>`;

        // Menu items (direct menuItems prop OR app:menu reference)
        let menuItems = Array.isArray(node.menuItems) ? node.menuItems : [];
        if (menuItems.length === 0 && getAttr(attr, 'menu') && this.menuInflater) {
            const rawMenu = await this.resolver.getMenu(getAttr(attr, 'menu'));
            if (rawMenu && this.xmlParser) {
                menuItems = this.menuInflater.parse(this.xmlParser.parse(rawMenu));
            }
        }

        const visibleActions = menuItems.filter((item) => {
            const sa = String(item?.meta?.showAsAction || '');
            return sa.includes('always') || sa.includes('ifRoom') || Boolean(item?.meta?.icon);
        }).slice(0, 3);
        const overflowItems = menuItems.filter((item) => !visibleActions.includes(item));

        const actionsParts = await Promise.all(
            visibleActions.map((item) => this.menuItemRenderer.render(item, 'Toolbar'))
        );

        let overflowBtnHtml = '';
        let overflowPopupHtml = '';
        if (overflowItems.length > 0) {
            overflowBtnHtml = `<button type="button" data-menu-toggle="true" aria-label="More options" style="background:transparent; border:0; width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${escapeAttr(titleTextColor)}; padding:0;"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>`;
            const rows = overflowItems.map((it) => {
                const m = it.meta || {};
                const cid = cleanId(m.id);
                const navAction = this.linker?.resolveNavAction?.(cid) || null;
                return `<button type="button" class="toolbar-overflow-item" data-menu-id="${escapeAttr(cid)}" data-title="${escapeAttr(m.title || '')}" ${navAction?.layout ? `data-nav-layout="${escapeAttr(navAction.layout)}"` : ''} style="width:100%; text-align:left; padding:11px 16px; border:0; background:transparent; color:#1F2937; font-size:14px; font-family:Roboto,sans-serif; cursor:pointer; white-space:nowrap;">${escapeHtml(m.title || '')}</button>`;
            }).join('');
            overflowPopupHtml = `<div class="toolbar-overflow-popup" role="menu" hidden style="display:none; position:absolute; top:calc(100% - 4px); right:6px; min-width:168px; flex-direction:column; background:#FFFFFF; border-radius:6px; box-shadow:0 6px 20px rgba(0,0,0,0.28); padding:4px 0; z-index:180; overflow:hidden;">${rows}</div>`;
        }

        // Custom child views inside Toolbar
        let childrenHtml = '';
        if (Array.isArray(node.children) && node.children.length > 0 && typeof renderChildCallback === 'function') {
            const parts = await Promise.all(node.children.map((c) => renderChildCallback(c, 'Toolbar', width, 56)));
            childrenHtml = parts.join('');
        }

        const layoutStyle = `position:relative; display:flex; flex-direction:row; align-items:center; width:100%; height:${resolvedHeight}; min-height:${resolvedHeight}; padding-right:4px; box-sizing:border-box; overflow:visible !important; z-index:120; ${bgStyle}`;
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `
            <div ${idAttr} class="android-view android-toolbar" style="${baseStyle} ${layoutStyle}">
                ${navHtml}
                ${titleHtml}
                ${childrenHtml}
                <div class="toolbar-actions" style="display:flex; align-items:center; margin-left:auto; flex-shrink:0;">
                    ${actionsParts.join('')}
                    ${overflowBtnHtml}
                </div>
                ${overflowPopupHtml}
            </div>
        `;
    }
}