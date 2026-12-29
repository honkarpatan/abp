import { BaseView } from './BaseView.js';
import { ViewGroup } from './ViewGroup.js';
import { cleanId, escapeAttr, escapeHtml, getAttr } from '../../utils/htmlUtils.js';
import { renderSvgIcon } from '../../utils/icons.js';

/**
 * Authentic preview renderers for Material/AndroidX input & selection widgets:
 * TextInputLayout, Chip, RadioButton, Spinner, RatingBar, and SearchView.
 */
export class TextInputLayout extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const rawHint = getAttr(attr, 'hint') || '';
        const hint = rawHint ? this.resolver.resolveString(rawHint) : '';
        const rawHelper = getAttr(attr, 'helperText') || '';
        const helperText = rawHelper ? this.resolver.resolveString(rawHelper) : '';
        const rawError = getAttr(attr, 'error') || '';
        const errorText = rawError ? this.resolver.resolveString(rawError) : '';
        const counterEnabled = getAttr(attr, 'counterEnabled') === 'true';
        const counterMax = getAttr(attr, 'counterMaxLength') || '';
        const endIconMode = getAttr(attr, 'endIconMode') || '';
        const startIconRef = getAttr(attr, 'startIconDrawable');
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const isOutlined = String(getAttr(attr, 'boxBackgroundMode') || '').includes('outline') || String(getAttr(attr, 'style') || '').includes('Outlined');
        const strokeColor = errorText ? '#B3261E' : (isOutlined ? '#9CA3AF' : '#6B7280');

        const childrenHtml = await Promise.all(
            (node.children || []).map((c) => renderChildCallback(c, 'TextInputLayout', width, height))
        );

        let startIconHtml = '';
        if (startIconRef) {
            const d = await this.resolver.resolveDrawable(startIconRef);
            if (d?.type === 'svg') {
                startIconHtml = `<img src="data:image/svg+xml;utf8,${encodeURIComponent(d.value)}" style="width:18px;height:18px;flex-shrink:0;" alt="" />`;
            }
        }
        const endBadge = endIconMode === 'password_toggle'
            ? `<span class="til-end-icon" data-password-toggle="true" style="color:#6B7280;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;">${renderSvgIcon('visibility', { size: 20 })}</span>`
            : endIconMode === 'clear_text'
                ? `<span class="til-end-icon" style="color:#6B7280;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;">${renderSvgIcon('close', { size: 18 })}</span>`
                : '';

        const hasBg = Boolean(getAttr(attr, 'background'));
        const btl = getAttr(attr, 'boxCornerRadiusTopStart') || getAttr(attr, 'boxCornerRadiusTopLeft');
        const btr = getAttr(attr, 'boxCornerRadiusTopEnd') || getAttr(attr, 'boxCornerRadiusTopRight');
        const bbr = getAttr(attr, 'boxCornerRadiusBottomEnd') || getAttr(attr, 'boxCornerRadiusBottomRight');
        const bbl = getAttr(attr, 'boxCornerRadiusBottomStart') || getAttr(attr, 'boxCornerRadiusBottomLeft');
        const hasBoxCorners = Boolean(btl || btr || bbr || bbl);
        const boxRadius = hasBoxCorners
            ? `${this.converter.parse(btl || '4dp', this.resolver)} ${this.converter.parse(btr || '4dp', this.resolver)} ${this.converter.parse(bbr || (isOutlined ? '4dp' : '0dp'), this.resolver)} ${this.converter.parse(bbl || (isOutlined ? '4dp' : '0dp'), this.resolver)}`
            : (isOutlined ? '4px' : '4px 4px 0 0');
        const boxStyle = hasBg && !hasBoxCorners
            ? `border:none; background:transparent; padding:8px 12px;`
            : (isOutlined
                ? `border:1.5px solid ${strokeColor}; border-radius:${boxRadius}; background:transparent; padding:8px 12px;`
                : `border-bottom:1.5px solid ${strokeColor}; border-radius:${boxRadius}; background:${hasBg ? 'transparent' : 'rgba(0,0,0,0.04)'}; padding:10px 12px 6px;`);

        const layoutW = getAttr(attr, 'layout_width');
        const widthCss = layoutW === 'match_parent' || !layoutW ? 'width:100%;' : '';
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        const footerLeft = errorText || helperText;
        const footerColor = errorText ? '#B3261E' : '#6B7280';
        const showFooter = footerLeft || (counterEnabled && counterMax);

        return `
            <div ${idAttr} class="android-view text-input-layout" style="${baseStyle} display:flex; flex-direction:column; gap:2px; ${widthCss}">
                <div style="position:relative; ${boxStyle} display:flex; flex-direction:row; align-items:center; gap:8px; box-sizing:border-box;">
                    ${startIconHtml}
                    <div style="flex:1; display:flex; flex-direction:column; min-width:0;">
                        ${hint ? `<span style="font-size:11px; color:${errorText ? '#B3261E' : primary}; font-family:Roboto,sans-serif; margin-bottom:2px;">${escapeHtml(hint)}</span>` : ''}
                        ${childrenHtml.join('')}
                    </div>
                    ${endBadge}
                </div>
                ${showFooter ? `<div style="display:flex; justify-content:space-between; padding:0 12px; font-size:11px; color:${footerColor}; font-family:Roboto,sans-serif;"><span>${escapeHtml(footerLeft)}</span>${counterEnabled && counterMax ? `<span>0/${escapeHtml(counterMax)}</span>` : ''}</div>` : ''}
            </div>
        `;
    }
}

export class Chip extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const text = this.resolver.resolveString(getAttr(attr, 'text') || 'Chip');
        const checked = getAttr(attr, 'checked') === 'true';
        const bg = this.resolver.resolveColor(getAttr(attr, 'chipBackgroundColor') || (checked ? '#EADDFF' : '#F3F4F6'));
        const fg = this.resolver.resolveColor(getAttr(attr, 'textColor') || (checked ? '#21005D' : '#1F2937'));
        const strokeColor = this.resolver.resolveColor(getAttr(attr, 'chipStrokeColor') || '#D1D5DB');
        const strokeW = this.converter.parse(getAttr(attr, 'chipStrokeWidth') || '1dp', this.resolver);
        const radius = this.converter.parse(getAttr(attr, 'chipCornerRadius') || '8dp', this.resolver);
        const closeIcon = getAttr(attr, 'closeIconVisible') === 'true'
            ? `<span style="margin-left:6px; display:inline-flex; align-items:center; opacity:0.7;">${renderSvgIcon('close', { size: 14 })}</span>`
            : '';
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        const hasBg = Boolean(getAttr(attr, 'background'));
        const hasChipRadius = Boolean(getAttr(attr, 'chipCornerRadius'));
        const hasChipStroke = Boolean(getAttr(attr, 'chipStrokeColor') || getAttr(attr, 'chipStrokeWidth'));
        const hasChipBg = Boolean(getAttr(attr, 'chipBackgroundColor'));
        const defaultChipStyle = `${(!hasBg || hasChipRadius) ? `border-radius:${radius};` : ''} ${(!hasBg || hasChipStroke) ? `border:${strokeW} solid ${strokeColor};` : ''} ${(!hasBg || hasChipBg) ? `background:${bg};` : ''}`;
        return `<div ${idAttr} class="android-view material-chip" data-checked="${checked}" style="${baseStyle} display:inline-flex; align-items:center; height:32px; padding:0 12px; ${defaultChipStyle} color:${fg}; font-size:13px; font-weight:500; font-family:Roboto,sans-serif; white-space:nowrap;">${escapeHtml(text)}${closeIcon}</div>`;
    }
}

export class RadioButton extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const text = this.resolver.resolveString(getAttr(attr, 'text') || '');
        const checked = getAttr(attr, 'checked') === 'true';
        const primary = this.resolver.resolveColor(getAttr(attr, 'buttonTint') || '?attr/colorPrimary') || '#6200EE';
        const ring = checked
            ? `<span style="width:18px;height:18px;border-radius:50%;border:2px solid ${primary};display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"><span style="width:9px;height:9px;border-radius:50%;background:${primary};"></span></span>`
            : `<span style="width:18px;height:18px;border-radius:50%;border:2px solid #6B7280;display:inline-block;flex-shrink:0;"></span>`;
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view radio-button" style="${baseStyle} display:inline-flex; align-items:center; gap:8px; font-size:14px; font-family:Roboto,sans-serif; color:${this.resolver.resolveColor(getAttr(attr, 'textColor') || '?attr/colorOnSurface')};">${ring}<span>${escapeHtml(text)}</span></div>`;
    }
}

export class Spinner extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const entriesRef = getAttr(attr, 'entries');
        const entries = entriesRef && this.resolver.resolveStringArray ? this.resolver.resolveStringArray(entriesRef) : [];
        const label = entries.length > 0 ? entries[0] : this.resolver.resolveString(getAttr(attr, 'prompt') || 'Select option');
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view android-spinner" data-entries-count="${entries.length}" style="${baseStyle} display:flex; align-items:center; justify-content:space-between; min-height:40px; padding:0 10px; border-bottom:1px solid #9CA3AF; font-size:14px; font-family:Roboto,sans-serif; color:#1F2937;"><span>${escapeHtml(label)}</span>${renderSvgIcon('arrowDropDown', { size: 20, color: '#6B7280' })}</div>`;
    }
}

export class RatingBar extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const numStars = Math.max(1, parseInt(getAttr(attr, 'numStars') || '5', 10));
        const rawStep = parseFloat(getAttr(attr, 'stepSize') || '0.5');
        const stepSize = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : 0.5;
        const rawRating = parseFloat(getAttr(attr, 'rating'));
        const ratingInput = Number.isFinite(rawRating) ? rawRating : 3;
        const quantized = Math.round(ratingInput / stepSize) * stepSize;
        const rating = Math.max(0, Math.min(numStars, Number(quantized.toFixed(4))));
        const tint = this.resolver.resolveColor(getAttr(attr, 'progressTint') || '#F59E0B');
        const emptyColor = this.resolver.resolveColor(getAttr(attr, 'progressBackgroundTint') || '#D1D5DB');
        const isIndicator = getAttr(attr, 'isIndicator') === 'true';
        const starSize = 20;
        const stars = Array.from({ length: numStars }, (_, i) => {
            const frac = Math.max(0, Math.min(1, rating - i));
            if (frac >= 0.999) {
                return `<span class="rating-star rating-star-full" style="position:relative;display:inline-flex;width:${starSize}px;height:${starSize}px;flex-shrink:0;">${renderSvgIcon('star', { size: starSize, color: tint })}</span>`;
            }
            if (frac <= 0.001) {
                return `<span class="rating-star rating-star-empty" style="position:relative;display:inline-flex;width:${starSize}px;height:${starSize}px;flex-shrink:0;">${renderSvgIcon('star', { size: starSize, color: emptyColor })}</span>`;
            }
            const pct = Math.round(frac * 1000) / 10;
            const kind = Math.abs(frac - 0.5) < 0.06 ? 'rating-star-half' : 'rating-star-partial';
            return `<span class="rating-star ${kind}" data-fill="${pct}" style="position:relative;display:inline-flex;width:${starSize}px;height:${starSize}px;flex-shrink:0;overflow:hidden;">${renderSvgIcon('star', { size: starSize, color: emptyColor })}<span style="position:absolute;left:0;top:0;bottom:0;width:${pct}%;overflow:hidden;display:inline-flex;pointer-events:none;">${renderSvgIcon('star', { size: starSize, color: tint })}</span></span>`;
        }).join('');
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        const cursorStyle = isIndicator ? '' : ' cursor:pointer;';
        return `<div ${idAttr} class="android-view rating-bar" data-rating="${rating}" data-stars="${numStars}" data-step-size="${stepSize}" style="${baseStyle} display:inline-flex; align-items:center; gap:2px;${cursorStyle}">${stars}</div>`;
    }
}

export class SearchView extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const hint = this.resolver.resolveString(getAttr(attr, 'queryHint') || 'Search...');
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        const hasBg = Boolean(getAttr(attr, 'background'));
        const defaultSearchStyle = hasBg ? '' : 'border-radius:21px; background:#F3F4F6; border:1px solid #E5E7EB;';
        return `<div ${idAttr} class="android-view search-view" style="${baseStyle} display:flex; align-items:center; gap:8px; height:42px; padding:0 12px; ${defaultSearchStyle} font-size:14px; color:#6B7280; font-family:Roboto,sans-serif;">${renderSvgIcon('search', { size: 18, color: '#6B7280' })}<span>${escapeHtml(hint)}</span></div>`;
    }
}
