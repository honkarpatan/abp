import { LinearLayout } from './LinearLayout.js';
import { patchRootElement, getAttr } from '../../utils/htmlUtils.js';

export class AppBarLayout extends LinearLayout {
    constructor(resolver) {
        super(resolver);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const rawAttr = node.attributes || {};
        // AppBarLayout is always vertical and wraps its content height unless overridden
        const attrs = {
            ...rawAttr,
            'android:orientation': 'vertical',
            orientation: 'vertical'
        };

        if (!getAttr(attrs, 'background')) {
            attrs['android:background'] = '?attr/colorPrimary';
        }
        if (!getAttr(attrs, 'elevation')) {
            attrs['android:elevation'] = '4dp';
        }

        const appBarRenderChild = (child, _pType, cw, ch) =>
            renderChildCallback(child, 'AppBarLayout', cw, ch);

        const html = await super.renderWithBounds({ ...node, attributes: attrs }, width, height, appBarRenderChild, parentType);

        const elevation = parseFloat(this.converter.parse(getAttr(attrs, 'elevation') || '4dp', this.resolver)) || 4;
        const extraStyle = `position: relative; width: 100%; flex-shrink: 0; z-index: 10; box-shadow: 0px ${Math.round(elevation / 2)}px ${elevation}px rgba(0,0,0,0.24);`;

        return patchRootElement(html, {
            addClasses: 'app-bar-layout',
            appendStyle: extraStyle
        });
    }
}