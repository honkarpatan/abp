import { BaseView } from './BaseView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class RecyclerView extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');

        const layoutManager = getAttr(attr, 'layoutManager') || '';
        const spanCount = Math.max(1, parseInt(getAttr(attr, 'spanCount') || '2', 10));
        const orientation = getAttr(attr, 'orientation') || 'vertical';
        const isGrid = layoutManager.includes('GridLayoutManager');
        const isHorizontal = orientation === 'horizontal';

        const listItemRef = attr['tools:listitem'] || attr.listitem;
        const itemCount = Math.max(1, parseInt(attr['tools:itemCount'] || attr.itemCount || '5', 10));

        let contentHtml = '';
        if (listItemRef && listItemRef.startsWith('@layout/')) {
            const layoutName = listItemRef.slice('@layout/'.length);
            const layoutXml = await this.resolver.context.getLayout(layoutName);
            if (layoutXml && this.renderSubLayout) {
                const itemHtml = await this.renderSubLayout(layoutXml);
                for (let i = 0; i < itemCount; i++) {
                    contentHtml += `<div class="recycler-item" style="border-bottom:1px solid #eee; box-sizing:border-box;">${itemHtml}</div>`;
                }
            } else {
                contentHtml = `<div style="padding:16px; text-align:center; color:#888; font-family:Roboto,sans-serif;">Layout not found: ${escapeHtml(layoutName)}</div>`;
            }
        } else {
            for (let i = 1; i <= itemCount; i++) {
                contentHtml += isGrid
                    ? `<div style="padding:10px; border:1px solid #eee; border-radius:6px; background:#fafafa;"><div style="height:48px; background:#e0e0e0; border-radius:4px; margin-bottom:6px;"></div><div style="height:10px; width:70%; background:#d4d4d4;"></div></div>`
                    : `<div style="padding:12px 16px; border-bottom:1px solid #eee; display:flex; align-items:center; flex-shrink:0; min-width:${isHorizontal ? '140px' : 'auto'};"><div style="width:36px; height:36px; background:#e0e0e0; border-radius:50%; margin-right:12px; flex-shrink:0;"></div><div style="flex:1;"><div style="height:10px; width:60%; background:#d8d8d8; margin-bottom:6px;"></div><div style="height:8px; width:40%; background:#ededed;"></div></div></div>`;
            }
        }

        const containerLayout = isGrid
            ? `display:grid; grid-template-columns:repeat(${spanCount}, minmax(0, 1fr)); gap:8px; padding:8px; overflow-y:auto;`
            : isHorizontal
                ? `display:flex; flex-direction:row; overflow-x:auto; overflow-y:hidden; gap:8px;`
                : `display:block; overflow-y:auto;`;

        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        return `
            <div ${idAttr} class="android-view recycler-view" data-layout-manager="${escapeAttr(layoutManager || 'LinearLayoutManager')}" style="${baseStyle} ${containerLayout}">
                ${contentHtml}
            </div>
        `;
    }
}