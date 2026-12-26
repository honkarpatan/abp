import { ViewGroup } from '../widgets/ViewGroup.js';
import { cleanId, escapeAttr, getAttr } from '../../utils/htmlUtils.js';

/**
 * Renders Android ViewPager / ViewPager2 with linked fragment pages inside a
 * horizontal GPU-accelerated swipe track (`translate3d`).
 *
 * Page resolution order:
 *  1. Direct XML child views inside <ViewPager2>
 *  2. Explicit app:previewPages / tools:pages comma-separated @layout/* list
 *  3. ProjectLinker discovered adapter/fragment layouts (e.g. fragment_tab1..3)
 */
export class ViewPager extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        const w = width || 360;
        const h = height || 540;

        // 1. Direct children take priority if authored inline
        if (Array.isArray(node.children) && node.children.length > 0) {
            const pages = await Promise.all(
                node.children.map(async (child, idx) => {
                    const html = await renderChildCallback(child, 'FrameLayout', w, h);
                    return `<div class="viewpager-page" data-page-index="${idx}" style="flex:0 0 100%; width:100%; height:100%; overflow-y:auto; overflow-x:hidden; box-sizing:border-box;">${html}</div>`;
                })
            );
            return this._wrapTrack(idAttr, baseStyle, pages, pages.length);
        }

        // 2. Linked pages supplied by CoordinatorLayout / ProjectLinker
        const linkedPages = Array.isArray(node._linkedPages) ? node._linkedPages : [];
        if (linkedPages.length > 0 && this.resolver && typeof this.renderSubLayout === 'function') {
            const renderedPages = [];
            for (let i = 0; i < linkedPages.length; i++) {
                const page = linkedPages[i];
                const xml = await this.resolver.getLayout(page.layout);
                if (!xml) continue;
                const pageHtml = await this.renderSubLayout(xml, 'FrameLayout', w, h);
                renderedPages.push(
                    `<div class="viewpager-page" data-page-index="${renderedPages.length}" data-layout="${escapeAttr(page.layout)}" data-title="${escapeAttr(page.title || '')}" style="flex:0 0 100%; width:100%; height:100%; overflow-y:auto; overflow-x:hidden; box-sizing:border-box;">${pageHtml}</div>`
                );
            }
            if (renderedPages.length > 0) {
                return this._wrapTrack(idAttr, baseStyle, renderedPages, renderedPages.length);
            }
        }

        // 3. Clean empty container when no linked pages exist yet
        return `<div ${idAttr} class="android-layout viewpager" data-page-count="0" style="${baseStyle} width:100%; height:100%; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center; color:#9CA3AF; font-size:13px; font-family:Roboto,sans-serif;"></div>`;
    }

    _wrapTrack(idAttr, baseStyle, pagesHtml, count) {
        return `<div ${idAttr} class="android-layout viewpager" data-page-count="${count}" data-current-index="0" style="${baseStyle} width:100%; height:100%; position:relative; overflow:hidden; touch-action:pan-y; user-select:none;">
            <div class="viewpager-track" style="display:flex; flex-direction:row; width:100%; height:100%; transform:translate3d(0%,0,0); will-change:transform;">
                ${pagesHtml.join('')}
            </div>
        </div>`;
    }
}
