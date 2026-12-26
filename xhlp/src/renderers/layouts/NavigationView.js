import { BaseView } from '../widgets/BaseView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class NavigationView extends BaseView {
    constructor(resolver) {
        super(resolver);
    }

    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, 280, 640, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = { ...(node.attributes || {}) };
        if (!getAttr(attr, 'background')) attr['android:background'] = '?attr/colorSurface';

        const viewId = cleanId(getAttr(attr, 'id'));
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const bgFallback = baseStyle.includes('background-color:') ? '' : 'background-color: #FFFFFF;';
        const itemIconTint = this.resolver.resolveColor(getAttr(attr, 'itemIconTint') || '#49454F');
        const itemTextColor = this.resolver.resolveColor(getAttr(attr, 'itemTextColor') || '#1C1B1F');

        // 1. Inflate app:headerLayout
        let headerHtml = '';
        const headerRef = getAttr(attr, 'headerLayout');
        if (headerRef && headerRef.startsWith('@layout/') && this.renderSubLayout) {
            const headerXml = await this.resolver.getLayout(headerRef);
            if (headerXml) {
                headerHtml = await this.renderSubLayout(headerXml, 'NavigationView', width || 280, 176);
            }
        }

        // 2. Inflate app:menu
        let menuHtml = '';
        const menuRef = getAttr(attr, 'menu');
        if (menuRef && menuRef.startsWith('@menu/') && this.menuInflater && this.xmlParser) {
            const menuXml = await this.resolver.getMenu(menuRef);
            if (menuXml) {
                const items = this.menuInflater.parse(this.xmlParser.parse(menuXml));
                menuHtml = await this._renderMenuItems(items, itemIconTint, itemTextColor);
            }
        }

        // 3. Any direct child views inside NavigationView
        let childrenHtml = '';
        if (Array.isArray(node.children) && node.children.length > 0 && typeof renderChildCallback === 'function') {
            const parts = await Promise.all(node.children.map((c) => renderChildCallback(c, 'NavigationView', width, height)));
            childrenHtml = parts.join('');
        }

        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        return `
            <div ${idAttr} class="android-layout navigation-view" style="${baseStyle} ${bgFallback} display:flex; flex-direction:column; align-items:stretch; overflow-y:auto; padding:0; box-sizing:border-box;">
                ${headerHtml ? `<div class="nav-header-container" style="width:100%; flex-shrink:0;">${headerHtml}</div>` : ''}
                ${menuHtml ? `<nav class="nav-menu-list" data-active-color="#6200EE" data-text-color="${escapeAttr(itemTextColor)}" aria-label="Drawer navigation" style="display:flex; flex-direction:column; padding:8px 0; width:100%;">${menuHtml}</nav>` : ''}
                ${childrenHtml}
            </div>
        `;
    }

    async _renderMenuItems(items, iconTint, textColor) {
        const rows = [];
        for (const item of items) {
            const meta = item.meta || {};
            if (meta.visible === false) continue;

            if (meta.isSectionHeader) {
                rows.push(`<div class="nav-section-header" style="border-top:1px solid rgba(0,0,0,0.08); margin-top:8px; padding:12px 16px 6px; font-size:12px; font-weight:500; color:#757575; font-family:Roboto,sans-serif;">${escapeHtml(meta.sectionTitle || meta.title)}</div>`);
                continue;
            }

            let iconHtml = '';
            if (meta.icon) {
                const drawable = await this.resolver.resolveDrawable(meta.icon);
                if (drawable) {
                    let src = drawable.value;
                    if (drawable.type === 'svg') {
                        const tinted = src.replace(/fill="[^"]*"/g, `fill="${escapeAttr(meta.checked ? '#6200EE' : iconTint)}"`);
                        src = `data:image/svg+xml;utf8,${encodeURIComponent(tinted)}`;
                    }
                    iconHtml = `<img src="${src}" alt="" style="width:22px; height:22px; margin-right:24px; object-fit:contain; flex-shrink:0;" />`;
                }
            }

            const cleanItemId = cleanId(meta.id);
            const navAction = this.linker?.resolveNavAction?.(cleanItemId) || null;
            const extraAttrs = [
                cleanItemId ? `data-menu-id="${escapeAttr(cleanItemId)}"` : '',
                `data-title="${escapeAttr(meta.title || '')}"`,
                navAction?.layout ? `data-nav-layout="${escapeAttr(navAction.layout)}"` : '',
                navAction?.text ? `data-action-text="${escapeAttr(navAction.text)}"` : ''
            ].filter(Boolean).join(' ');

            const rowBg = meta.checked ? 'background:rgba(98,0,238,0.10);' : 'background:transparent;';
            const rowColor = meta.checked ? '#6200EE' : textColor;
            rows.push(`
                <div class="nav-menu-item${meta.checked ? ' is-checked' : ''}" role="menuitem" tabindex="0" ${extraAttrs} style="display:flex; align-items:center; min-height:44px; padding:0 16px; margin:2px 8px; border-radius:4px; ${rowBg} color:${rowColor}; font-size:14px; font-weight:500; font-family:Roboto,sans-serif; cursor:pointer; user-select:none;">
                    ${iconHtml}
                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(meta.title)}</span>
                </div>
            `);
        }
        return rows.join('');
    }
}