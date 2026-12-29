import { TextView } from './TextView.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';

export class EditText extends TextView {
    async render(node, parentType, parentWidth, parentHeight) {
        const attr = node.attributes || {};
        const viewId = cleanId(getAttr(attr, 'id'));
        const uid = `edt_${Math.random().toString(36).slice(2, 10)}`;

        const hint = this.resolver.resolveString(getAttr(attr, 'hint') || '');
        const value = this.resolver.resolveString(getAttr(attr, 'text') || '');
        const gravity = getAttr(attr, 'gravity') || 'left';
        const hintColor = this.resolver.resolveColor(getAttr(attr, 'textColorHint') || '#999999');
        const tint = this.resolver.resolveColor(getAttr(attr, 'backgroundTint') || '#747474');
        const textColor = this.resolver.resolveColor(getAttr(attr, 'textColor') || '?attr/colorOnSurface');
        const fontSize = this.converter.parse(getAttr(attr, 'textSize') || '16sp', this.resolver);

        let textAlign = 'left';
        if (gravity.includes('center')) textAlign = 'center';
        else if (gravity.includes('right') || gravity.includes('end')) textAlign = 'right';

        const inputType = String(getAttr(attr, 'inputType') || 'text');
        const isMultiLine = inputType.includes('textMultiLine');
        let htmlType = 'text';
        if (/password/i.test(inputType)) htmlType = 'password';
        else if (/email/i.test(inputType)) htmlType = 'email';
        else if (/phone/i.test(inputType)) htmlType = 'tel';
        else if (/number/i.test(inputType)) htmlType = 'number';

        const baseStyle = await this.getBaseStyles(attr, parentType, parentWidth, parentHeight);
        const layoutW = getAttr(attr, 'layout_width');
        const widthRule = layoutW === 'match_parent' ? 'width:100%;' : '';
        const hasBg = Boolean(getAttr(attr, 'background'));
        const insideTIL = parentType === 'TextInputLayout';
        const minLines = Math.max(1, parseInt(getAttr(attr, 'minLines') || getAttr(attr, 'lines') || '1', 10) || 1);

        const layoutH = getAttr(attr, 'layout_height');
        const autoMinH = (!insideTIL && (!layoutH || layoutH === 'wrap_content')) ? 'min-height: 44px;' : '';

        const defaultPadding = insideTIL ? '2px 0' : (hasBg ? '8px 12px' : '8px 4px');
        const defaultBorderBg = hasBg
            ? ''
            : (insideTIL
                ? 'border: none; background-color: transparent;'
                : `border: none; border-bottom: 1.5px solid ${tint}; background-color: transparent;`);

        const fieldStyle = `
            padding: ${defaultPadding};
            ${defaultBorderBg}
            ${baseStyle}
            display: block;
            ${widthRule}
            outline: none;
            color: ${textColor};
            font-family: Roboto, sans-serif;
            font-size: ${fontSize};
            text-align: ${textAlign};
            box-sizing: border-box;
            ${isMultiLine ? `resize: none; min-height: ${Math.max(48, minLines * 22)}px;` : autoMinH}
        `;

        const placeholderStyle = `<style>.${uid}::placeholder{color:${hintColor} !important;opacity:1;text-align:${textAlign};}</style>`;
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        const focusEvent = hasBg
            ? ''
            : `onfocus="this.style.borderBottomColor='${escapeAttr(tint)}'" onblur="this.style.borderBottomColor='#999999'"`;

        const drawableStart = getAttr(attr, 'drawableStart') || getAttr(attr, 'drawableLeft');
        const drawableEnd = getAttr(attr, 'drawableEnd') || getAttr(attr, 'drawableRight');
        const tintDraw = getAttr(attr, 'drawableTint');

        const control = isMultiLine
            ? `<textarea ${idAttr} class="android-view edit-text ${uid}" placeholder="${escapeAttr(hint)}" style="${fieldStyle}" ${focusEvent}>${escapeHtml(value)}</textarea>`
            : `<input ${idAttr} type="${htmlType}" class="android-view edit-text ${uid}" placeholder="${escapeAttr(hint)}" value="${escapeAttr(value)}" style="${fieldStyle}" ${focusEvent} />`;

        if (drawableStart || drawableEnd) {
            const leftHtml = drawableStart ? await this._renderDrawable(drawableStart, tintDraw, '18px', '18px') : '';
            const rightHtml = drawableEnd ? await this._renderDrawable(drawableEnd, tintDraw, '18px', '18px') : '';
            return `${placeholderStyle}<div class="android-view edit-text-wrapper" style="display:flex;align-items:center;gap:8px;${widthRule}">${leftHtml}${control}${rightHtml}</div>`;
        }

        return `${placeholderStyle}${control}`;
    }
}