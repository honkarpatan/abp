// widgets/ActionMenuItemView.js
import { TextView } from './TextView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class ActionMenuItemView extends TextView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const iconRef = getAttr(attr, 'icon');
        const rawTitle = getAttr(attr, 'title') || '';
        const title = this.resolver ? this.resolver.resolveString(rawTitle) : rawTitle;

        let iconHtml = '';
        if (iconRef) {
            const tint = getAttr(attr, 'iconTint') || '#FFFFFF';
            iconHtml = await this._renderDrawable(iconRef, tint, '22px', '22px');
        }

        const content = iconHtml
            ? `<div class="icon-container" style="display:flex;align-items:center;">${iconHtml}</div>`
            : `<span class="menu-title" style="color:#FFFFFF;font-size:13px;font-weight:500;font-family:Roboto,sans-serif;white-space:nowrap;">${escapeHtml(title)}</span>`;

        const itemStyle = 'display:flex; align-items:center; justify-content:center; padding:0 10px; min-width:40px; height:40px; cursor:pointer; background:transparent; border-radius:50%;';
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `<div class="android-view action-menu-item" ${idAttr} style="${itemStyle}" title="${escapeAttr(title)}">${content}</div>`;
    }
}