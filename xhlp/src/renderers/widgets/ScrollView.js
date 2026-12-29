import { BaseView } from './BaseView.js';
import { cleanId, escapeAttr, getAttr } from '../../utils/htmlUtils.js';

export class ScrollView extends BaseView {
    
    async render(node, renderChildCallback) {
        return this.renderWithBounds(node, 360, 640, renderChildCallback, 'ViewGroup');
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes;
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');

        const p = getAttr(attr, 'padding');
        const pH = getAttr(attr, 'paddingHorizontal');
        const pV = getAttr(attr, 'paddingVertical');
        const pl = this._parsePx(getAttr(attr, 'paddingLeft') || getAttr(attr, 'paddingStart') || pH || p);
        const pr = this._parsePx(getAttr(attr, 'paddingRight') || getAttr(attr, 'paddingEnd') || pH || p);
        const pt = this._parsePx(getAttr(attr, 'paddingTop') || pV || p);
        const pb = this._parsePx(getAttr(attr, 'paddingBottom') || pV || p);

        const innerWidth = Math.max(0, (width || 360) - pl - pr);
        const innerHeight = Math.max(0, (height || 640) - pt - pb);

        const overScroll = attr.overScrollMode || attr['android:overScrollMode'];
        let cssOverscroll = 'auto';
        if (overScroll === 'never') cssOverscroll = 'none';

        // Handle fillViewport
        const fillViewport = attr['android:fillViewport'] === 'true' || attr['fillViewport'] === 'true';

        const layoutStyle = `
            display: block;
            overflow-y: auto;
            overflow-x: hidden;
            overscroll-behavior-y: ${cssOverscroll}; 
            -webkit-overflow-scrolling: touch;
            scrollbar-width: thin; 
            height: 100%;
        `;

        const childrenHtmlArray = await Promise.all(node.children.map(async child => {
            let childHtml = await renderChildCallback(child, 'ScrollView', innerWidth, innerHeight);
            if (fillViewport) {
                childHtml = childHtml.replace(/style="([^"]*)"/, `style="$1 min-height: ${innerHeight}px;"`);
            }
            return childHtml;
        }));

        const viewId = cleanId(getAttr(attr, 'id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';

        return `
            <div ${idAttr} class="android-view scroll-view" style="${baseStyle} ${layoutStyle}">
                ${childrenHtmlArray.join('')}
            </div>
        `;
    }

    _parsePx(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val));
    }
}