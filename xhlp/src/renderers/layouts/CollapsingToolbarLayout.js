import { FrameLayout } from './FrameLayout.js';
import { escapeHtml, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class CollapsingToolbarLayout extends FrameLayout {
    constructor(resolver) {
        super(resolver);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const scrimColor = this.resolver.resolveColor(
            getAttr(attr, 'contentScrim') || '?attr/colorPrimary'
        ) || '#6200EE';

        const hasImage = (node.children || []).some((c) => c.type && c.type.includes('ImageView'));
        const nextAttrs = { ...attr };
        if (!hasImage && !getAttr(nextAttrs, 'background')) {
            nextAttrs['android:background'] = scrimColor;
        }

        const collapsingRenderChild = async (child, _pType, cw, ch) => {
            const cAttr = child.attributes || {};
            const collapseMode = getAttr(cAttr, 'layout_collapseMode') || '';
            const isToolbar = Boolean(child.type && child.type.includes('Toolbar'));
            const childHtml = await renderChildCallback(child, 'CollapsingToolbarLayout', cw, ch);

            if (collapseMode === 'parallax') {
                return patchRootElement(childHtml, {
                    addClasses: 'collapsing-parallax',
                    addAttrs: 'data-collapse-mode="parallax"',
                    appendStyle: 'position:absolute; inset:0; width:100%; height:100%; z-index:1; will-change:transform;'
                });
            }
            if (collapseMode === 'pin' || isToolbar) {
                return patchRootElement(childHtml, {
                    addClasses: 'collapsing-pinned',
                    addAttrs: 'data-collapse-mode="pin"',
                    appendStyle: 'position:absolute; top:0; left:0; right:0; width:100%; z-index:15;'
                });
            }
            return childHtml;
        };

        let html = await super.renderWithBounds(
            { ...node, attributes: nextAttrs },
            width,
            height,
            collapsingRenderChild,
            parentType
        );

        // Insert scrim overlay layer above parallax content and beneath pinned toolbar/title
        const scrimHtml = `<div class="collapsing-scrim" aria-hidden="true" style="position:absolute; inset:0; background-color:${escapeHtml(scrimColor)}; opacity:0; pointer-events:none; z-index:8; will-change:opacity;"></div>`;

        const titleEnabled = getAttr(attr, 'titleEnabled') !== 'false';
        let titleText = '';
        if (titleEnabled) {
            const rawTitle = getAttr(attr, 'title');
            if (rawTitle) {
                titleText = this.resolver.resolveString(rawTitle) || '';
            } else {
                const appName = this.resolver.resolveString('@string/app_name');
                if (appName && !appName.startsWith('@string/')) {
                    titleText = appName;
                }
            }
        }

        const hasNavIcon = (node.children || []).some((c) => {
            if (!c.type || !c.type.includes('Toolbar')) return false;
            return Boolean(getAttr(c.attributes, 'navigationIcon') || node._inDrawer || c._inDrawer);
        });
        const collapsedLeft = hasNavIcon ? 56 : 16;

        let titleHtml = '';
        if (titleText) {
            const expandedColor = this.resolver.resolveColor(
                getAttr(attr, 'expandedTitleTextColor') || '#FFFFFF'
            ) || '#FFFFFF';
            const collapsedColor = this.resolver.resolveColor(
                getAttr(attr, 'collapsedTitleTextColor') || expandedColor
            ) || expandedColor;
            titleHtml = `<div class="collapsing-title" data-expanded-size="28" data-collapsed-size="20" data-expanded-left="16" data-collapsed-left="${collapsedLeft}" data-expanded-color="${escapeHtml(expandedColor)}" data-collapsed-color="${escapeHtml(collapsedColor)}" style="position:absolute; left:16px; bottom:18px; color:${escapeHtml(expandedColor)}; font-size:28px; font-weight:500; line-height:1.15; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:calc(100% - 32px); transform-origin:0% 50%; z-index:20; pointer-events:none; font-family:Roboto,sans-serif; will-change:transform,bottom,left,font-size;">${escapeHtml(titleText)}</div>`;
        }

        html = html.replace(/<\/div>\s*$/, `${scrimHtml}${titleHtml}</div>`);

        return patchRootElement(html, {
            addClasses: 'collapsing-toolbar-layout',
            addAttrs: `data-scrim-color="${escapeHtml(scrimColor)}"`,
            appendStyle: 'position:relative; width:100%; height:100%; overflow:hidden;'
        });
    }
}