import { FrameLayout } from './FrameLayout.js';
import { LogManager } from '../../core/LogManager.js';
import { getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class CardView extends FrameLayout {
    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, null, null, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const TAG = 'CardView';

        let html = await super.renderWithBounds(node, width, height, renderChildCallback, parentType);

        const radius = getAttr(attr, 'cardCornerRadius') || '4dp';
        const cssRadius = this.converter.parse(radius, this.resolver);

        const elevRaw = getAttr(attr, 'cardElevation') || getAttr(attr, 'elevation') || '2dp';
        const elVal = parseFloat(this.converter.parse(elevRaw, this.resolver)) || 0;
        const boxShadow = elVal > 0 ? `0px ${Math.max(1, elVal / 2)}px ${elVal * 1.5}px rgba(0,0,0,0.2)` : 'none';
        const zIndexRule = elVal > 0 ? `z-index: ${Math.round(10 + elVal)};` : '';

        const bgAttr = getAttr(attr, 'cardBackgroundColor') || getAttr(attr, 'background');
        const bgColor = bgAttr
            ? this.resolver.resolveColor(bgAttr)
            : this.resolver.resolveColor('?attr/colorSurface') || '#FFFFFF';

        const strokeW = getAttr(attr, 'strokeWidth');
        const strokeColor = getAttr(attr, 'strokeColor');
        const borderCss = strokeW && parseFloat(this.converter.parse(strokeW, this.resolver)) > 0
            ? `border: ${this.converter.parse(strokeW, this.resolver)} solid ${this.resolver.resolveColor(strokeColor || '#E0E0E0')};`
            : '';

        const cp = getAttr(attr, 'contentPadding');
        const cpL = getAttr(attr, 'contentPaddingLeft') || getAttr(attr, 'contentPaddingStart');
        const cpR = getAttr(attr, 'contentPaddingRight') || getAttr(attr, 'contentPaddingEnd');
        const cpT = getAttr(attr, 'contentPaddingTop');
        const cpB = getAttr(attr, 'contentPaddingBottom');
        let paddingCss = '';
        if (cp) paddingCss += `padding: ${this.converter.parse(cp, this.resolver)};`;
        if (cpL) paddingCss += `padding-left: ${this.converter.parse(cpL, this.resolver)};`;
        if (cpR) paddingCss += `padding-right: ${this.converter.parse(cpR, this.resolver)};`;
        if (cpT) paddingCss += `padding-top: ${this.converter.parse(cpT, this.resolver)};`;
        if (cpB) paddingCss += `padding-bottom: ${this.converter.parse(cpB, this.resolver)};`;

        const contrastText = this._getContrastColor(bgColor) || '#1C1B1F';
        const cardStyle = `background-color:${bgColor}; --auto-text:${contrastText}; color:${contrastText}; border-radius:${cssRadius}; box-shadow:${boxShadow}; ${zIndexRule} ${borderCss} ${paddingCss} overflow:hidden; background-clip:border-box;`;
        LogManager.i(TAG, 'CardView render complete.');

        return patchRootElement(
            html.replace('class="android-layout frame-layout"', 'class="android-layout card-view"'),
            { appendStyle: cardStyle }
        );
    }
}