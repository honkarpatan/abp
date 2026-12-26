import { ImageView } from './ImageView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class FloatingActionButton extends ImageView {
    constructor(resolver) {
        super(resolver);
    }

    async render(node, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const isExtended = String(node.type || '').includes('ExtendedFloatingActionButton');
        const labelText = isExtended ? this.resolver.resolveString(getAttr(attr, 'text') || '') : '';

        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const sizeStr = getAttr(attr, 'fabSize') === 'mini' ? '40dp' : '56dp';
        const size = this.converter.parse(sizeStr, this.resolver);

        let bgTint = getAttr(attr, 'backgroundTint')
            ? this.resolver.resolveColor(getAttr(attr, 'backgroundTint'))
            : this.resolver.resolveColor('?attr/colorSecondary');
        if (!bgTint || bgTint === 'transparent') bgTint = '#03DAC6';

        let tintColor = getAttr(attr, 'tint')
            ? this.resolver.resolveColor(getAttr(attr, 'tint'))
            : this.resolver.resolveColor('?attr/colorOnSecondary');
        if (!tintColor || tintColor === 'transparent') tintColor = '#000000';

        const elevation = getAttr(attr, 'elevation') || '6dp';
        const elevationPx = parseFloat(this.converter.parse(elevation, this.resolver)) || 6;
        const shadow = elevationPx > 0 ? `box-shadow: 0px ${Math.round(elevationPx / 2)}px ${elevationPx}px rgba(0,0,0,0.32);` : '';

        const rawSrc = getAttr(attr, 'srcCompat') || getAttr(attr, 'src');
        const encodeSvg = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
        const defaultIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="24" viewBox="0 0 24 24" width="24" fill="${tintColor}"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`;
        let iconSrc = '';

        if (rawSrc) {
            const drawable = await this.resolver.resolveDrawable(rawSrc);
            if (drawable) {
                if (drawable.type === 'svg') {
                    let svg = drawable.value;
                    if (tintColor) {
                        svg = svg.replace(/fill="[^"]*"/g, `fill="${tintColor}"`);
                        if (!svg.includes('fill=')) svg = svg.replace(/<path/g, `<path fill="${tintColor}"`);
                    }
                    iconSrc = encodeSvg(svg);
                } else if (drawable.type === 'bitmap') {
                    iconSrc = drawable.value;
                }
            }
        }
        if (!iconSrc) iconSrc = encodeSvg(defaultIcon);

        const shapeStyle = isExtended && labelText
            ? `padding: 0 20px; height: ${size}; min-height: ${size}; width: auto; min-width: ${size}; border-radius: 16px; gap: 10px;`
            : `width: ${size}; height: ${size}; min-width: ${size}; min-height: ${size}; border-radius: 50%;`;

        const fabStyle = `display: flex; align-items: center; justify-content: center; ${shapeStyle} background-color: ${bgTint}; ${shadow} cursor: pointer; z-index: 20; box-sizing: border-box;`;
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        const contentDesc = getAttr(attr, 'contentDescription');
        const ariaAttr = contentDesc ? `aria-label="${escapeAttr(this.resolver.resolveString(contentDesc))}"` : '';

        return `
            <div class="android-view floating-action-button" ${idAttr} ${ariaAttr} data-src="${escapeAttr(rawSrc || '')}" style="${baseStyle} ${fabStyle}">
                <img src="${iconSrc}" alt="" style="width: 24px; height: 24px; object-fit: contain; flex-shrink: 0;" />
                ${labelText ? `<span style="color:${tintColor}; font-size:14px; font-weight:500; font-family:Roboto,sans-serif; white-space:nowrap;">${escapeHtml(labelText)}</span>` : ''}
            </div>
        `;
    }
}