import { BaseView } from './BaseView.js';
import { ViewGroup } from './ViewGroup.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

/**
 * Authentic preview renderers for Material navigation widgets:
 * BottomNavigationView, TabLayout, BottomAppBar, and MaterialDivider.
 */
export class BottomNavigationView extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const bg = this.resolver.resolveColor(getAttr(attr, 'background') || '?attr/colorSurface') || '#FFFFFF';
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const menuRef = getAttr(attr, 'menu');

        let items = [];
        if (menuRef && this.menuInflater && this.xmlParser) {
            const xml = await this.resolver.getMenu(menuRef);
            if (xml) items = this.menuInflater.parse(this.xmlParser.parse(xml)).filter((i) => !i.meta?.isSectionHeader).slice(0, 5);
        }
        if (items.length === 0) {
            items = [
                { meta: { id: 'navigation_home', title: 'Home', checked: true, icon: '@drawable/ic_home' } },
                { meta: { id: 'navigation_dashboard', title: 'Dashboard', checked: false, icon: '@drawable/ic_menu_search' } },
                { meta: { id: 'navigation_notifications', title: 'Notifications', checked: false, icon: '@drawable/ic_menu_manage' } }
            ];
        }

        const anyChecked = items.some((i) => i.meta?.checked);
        const htmlItems = await Promise.all(items.map(async (item, idx) => {
            const meta = item.meta || {};
            const active = meta.checked || (!anyChecked && idx === 0);
            const color = active ? primary : '#6B7280';
            const cleanItemId = cleanId(meta.id);
            const navAction = this.linker?.resolveNavAction?.(cleanItemId) || null;
            let iconHtml = `<span style="width:20px;height:20px;border-radius:50%;background:${color};opacity:0.25;display:inline-block;"></span>`;
            if (meta.icon) {
                const d = await this.resolver.resolveDrawable(meta.icon);
                if (d?.type === 'svg') {
                    const tinted = d.value.replace(/fill="[^"]*"/g, `fill="${escapeAttr(color)}"`);
                    iconHtml = `<img src="data:image/svg+xml;utf8,${encodeURIComponent(tinted)}" alt="" style="width:22px;height:22px;object-fit:contain;" />`;
                }
            }
            const extraAttrs = [
                cleanItemId ? `data-menu-id="${escapeAttr(cleanItemId)}"` : '',
                `data-title="${escapeAttr(meta.title || '')}"`,
                navAction?.layout ? `data-nav-layout="${escapeAttr(navAction.layout)}"` : '',
                navAction?.text ? `data-action-text="${escapeAttr(navAction.text)}"` : ''
            ].filter(Boolean).join(' ');
            return `<div class="bottom-nav-item${active ? ' is-active' : ''}" role="button" tabindex="0" ${extraAttrs} style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:${color};font-size:11px;font-weight:${active ? 600 : 400};font-family:Roboto,sans-serif;cursor:pointer;padding:6px 2px;user-select:none;">${iconHtml}<span>${escapeHtml(meta.title)}</span></div>`;
        }));

        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<nav ${idAttr} class="android-view bottom-navigation-view" data-active-color="${escapeAttr(primary)}" style="${baseStyle} width:100%; min-height:56px; background:${bg}; border-top:1px solid rgba(0,0,0,0.08); display:flex; flex-direction:row; align-items:center; justify-content:space-around;">${htmlItems.join('')}</nav>`;
    }
}

export class TabLayout extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const indicatorColor = this.resolver.resolveColor(getAttr(attr, 'tabIndicatorColor') || '#FFFFFF');
        const tabTextColor = this.resolver.resolveColor(getAttr(attr, 'tabTextColor') || 'rgba(255,255,255,0.75)');
        const selectedColor = this.resolver.resolveColor(getAttr(attr, 'tabSelectedTextColor') || primary);
        const tabMode = (getAttr(attr, 'tabMode') || 'fixed').toLowerCase();

        const tabChildren = (node.children || []).filter((c) => String(c.type || '').includes('TabItem'));
        let labels = [];
        if (tabChildren.length > 0) {
            labels = tabChildren.map((c) => this.resolver.resolveString(getAttr(c.attributes, 'text') || 'Tab'));
        } else if (Array.isArray(node._linkedTabTitles) && node._linkedTabTitles.length > 0) {
            labels = node._linkedTabTitles;
        } else if (attr['tools:tabTitles']) {
            labels = attr['tools:tabTitles'].split(',').map((s) => s.trim()).filter(Boolean);
        } else {
            labels = ['Tab 1', 'Tab 2', 'Tab 3'];
        }

        const segWidth = labels.length > 0 ? (100 / labels.length) : 100;
        const tabsHtml = labels.map((label, i) => {
            const active = i === 0;
            const flexRule = tabMode === 'scrollable' ? 'flex:0 0 auto; padding:0 18px;' : 'flex:1 1 0; min-width:0;';
            return `<div class="tab-item${active ? ' is-active' : ''}" role="tab" aria-selected="${active ? 'true' : 'false'}" data-tab-index="${i}" style="${flexRule} display:flex; align-items:center; justify-content:center; height:48px; font-size:13px; font-weight:${active ? 600 : 500}; text-transform:uppercase; letter-spacing:0.4px; color:${active ? selectedColor : tabTextColor}; font-family:Roboto,sans-serif; box-sizing:border-box; cursor:pointer; user-select:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(label)}</div>`;
        }).join('');

        const indicatorHtml = `<div class="tab-indicator" aria-hidden="true" style="position:absolute; bottom:0; left:0%; width:${segWidth.toFixed(3)}%; height:2.5px; background:${escapeAttr(indicatorColor)}; pointer-events:none; will-change:left,width;"></div>`;

        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view tab-layout" role="tablist" data-selected-color="${escapeAttr(selectedColor)}" data-text-color="${escapeAttr(tabTextColor)}" data-indicator-color="${escapeAttr(indicatorColor)}" style="${baseStyle} position:relative; width:100%; min-height:48px; display:flex; flex-direction:row; align-items:stretch; overflow-x:${tabMode === 'scrollable' ? 'auto' : 'hidden'}; border-bottom:1px solid rgba(0,0,0,0.08);">${tabsHtml}${indicatorHtml}</div>`;
    }
}

export class BottomAppBar extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const bg = this.resolver.resolveColor(getAttr(attr, 'backgroundTint') || getAttr(attr, 'background') || '?attr/colorPrimary') || '#6200EE';
        const children = await Promise.all((node.children || []).map((c) => renderChildCallback(c, 'LinearLayout', width, 56)));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view bottom-app-bar" style="${baseStyle} width:100%; min-height:56px; background:${bg}; display:flex; align-items:center; padding:0 12px; box-shadow:0 -2px 6px rgba(0,0,0,0.16);">${children.join('')}</div>`;
    }
}

export class MaterialDivider extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const color = this.resolver.resolveColor(getAttr(attr, 'dividerColor') || getAttr(attr, 'background') || '#E0E0E0');
        const thickness = this.converter.parse(getAttr(attr, 'dividerThickness') || '1dp', this.resolver);
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view material-divider" style="${baseStyle} width:100%; height:${thickness}; min-height:${thickness}; background:${color};"></div>`;
    }
}
