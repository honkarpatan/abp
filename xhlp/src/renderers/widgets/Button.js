import { TextView } from './TextView.js';
import { LogManager } from '../../core/LogManager.js';
import { escapeAttr, escapeHtml, getAttr, patchRootElement } from '../../utils/htmlUtils.js';

export class Button extends TextView {
    async render(node, parentType, parentWidth, parentHeight) {
        const attr = node.attributes || {};
        const viewId = getAttr(attr, 'id') || 'NO_ID';
        LogManager.v('Button', `Inflating Button [${viewId}]`);

        let html = await super.render(node, parentType, parentWidth, parentHeight);
        const resolver = this.resolver;
        const styleRef = String(getAttr(attr, 'style') || '');
        const isOutlined = styleRef.includes('OutlinedButton');
        const isTextBtn = styleRef.includes('TextButton') || styleRef.includes('Borderless');

        const bgTint = getAttr(attr, 'backgroundTint');
        const rawBg = getAttr(attr, 'background');
        const hasDrawableBg = rawBg && (rawBg.startsWith('@drawable/') || rawBg.startsWith('@android:drawable/') || rawBg.startsWith('@mipmap/'));

        let bgColor = isOutlined || isTextBtn ? 'transparent' : (resolver.resolveColor('?attr/colorPrimary') || '#6200EE');
        if (bgTint) {
            bgColor = resolver.resolveColor(bgTint);
        } else if (rawBg && !hasDrawableBg) {
            bgColor = resolver.resolveColor(rawBg);
        }

        const explicitTextColor = getAttr(attr, 'textColor');
        const textColor = explicitTextColor
            ? resolver.resolveColor(explicitTextColor)
            : (isOutlined || isTextBtn ? (resolver.resolveColor('?attr/colorPrimary') || '#6200EE') : (this._getContrastColor(bgColor) || '#FFFFFF'));

        const explicitCornerRadius = getAttr(attr, 'cornerRadius');
        const cornerRadius = explicitCornerRadius
            ? this.converter.parse(explicitCornerRadius, resolver)
            : '4px';
        const strokeWidthRaw = getAttr(attr, 'strokeWidth');
        const strokeColorRaw = getAttr(attr, 'strokeColor');
        let borderCss = hasDrawableBg ? '' : 'border: none;';
        if (strokeWidthRaw) {
            const sw = this.converter.parse(strokeWidthRaw, resolver);
            const sc = resolver.resolveColor(strokeColorRaw || '?attr/colorPrimary');
            borderCss = `border: ${sw} solid ${sc};`;
        } else if (isOutlined) {
            borderCss = `border: 1px solid ${resolver.resolveColor(strokeColorRaw || '#79747E')};`;
        }

        const hasUserPadding = getAttr(attr, 'padding') || getAttr(attr, 'paddingHorizontal') || getAttr(attr, 'paddingVertical');
        const padX = this.converter.parse(getAttr(attr, 'paddingHorizontal') || getAttr(attr, 'padding') || '16dp', resolver);
        const padY = this.converter.parse(getAttr(attr, 'paddingVertical') || getAttr(attr, 'padding') || '8dp', resolver);
        const layoutW = getAttr(attr, 'layout_width');
        const isFixedW = layoutW && layoutW !== 'wrap_content';
        const elev = !isOutlined && !isTextBtn && !hasDrawableBg
            ? 'box-shadow: 0px 1px 3px rgba(0,0,0,0.22), 0px 1px 2px rgba(0,0,0,0.14);'
            : 'box-shadow: none;';
        const allCaps = getAttr(attr, 'textAllCaps') !== 'false';
        const radiusCss = (!hasDrawableBg || explicitCornerRadius) ? `border-radius: ${cornerRadius};` : '';

        const buttonStyle = `
            display: inline-flex;
            flex-direction: row;
            justify-content: center;
            align-items: center;
            gap: ${this.converter.parse(getAttr(attr, 'iconPadding') || '8dp', resolver)};
            ${hasUserPadding ? '' : `padding: ${padY} ${padX};`}
            min-width: ${isFixedW ? '0px' : '64px'};
            min-height: 36px;
            text-transform: ${allCaps ? 'uppercase' : 'none'};
            letter-spacing: ${allCaps ? '0.06em' : '0'};
            font-weight: 500;
            white-space: nowrap !important;
            ${radiusCss}
            ${hasDrawableBg ? '' : `background-color: ${bgColor};`}
            color: ${textColor};
            ${borderCss}
            ${elev}
            cursor: pointer;
        `;

        const iconRef = getAttr(attr, 'icon');
        if (iconRef) {
            const iconTint = getAttr(attr, 'iconTint') || textColor;
            const iconHtml = await this._renderDrawable(iconRef, iconTint, '18px', '18px');
            const iconGravity = getAttr(attr, 'iconGravity') || 'start';
            if (iconHtml) {
                html = iconGravity.includes('end')
                    ? html.replace('</div>', `${iconHtml}</div>`)
                    : html.replace('<span', `${iconHtml}<span`);
            }
        }

        const labelFallback = this.resolver.resolveString(getAttr(attr, 'text') || '');
        html = patchRootElement(
            html.replace('class="android-view text-view"', 'class="android-view android-button"'),
            { appendStyle: buttonStyle, attrs: { 'data-label': escapeAttr(escapeHtml(labelFallback)) } }
        );
        return html;
    }
}