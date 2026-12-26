import { BaseView } from './BaseView.js';
import { ViewGroup } from './ViewGroup.js';
import { cleanId, escapeAttr, escapeHtml, getAttr, patchRootElement } from '../../utils/htmlUtils.js';
import { renderSvgIcon } from '../../utils/icons.js';

/**
 * Compact modular renderers for common AndroidX/framework widgets & containers:
 * RadioGroup, ChipGroup, TableLayout, TableRow, ToggleButton, CheckedTextView, TextClock, Chronometer.
 */
export class RadioGroup extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const orient = getAttr(attr, 'orientation') || 'vertical';
        const checkedBtn = cleanId(getAttr(attr, 'checkedButton'));
        const children = await Promise.all((node.children || []).map(async (c) => {
            const childId = cleanId(getAttr(c.attributes, 'id'));
            const nextChild = checkedBtn && childId === checkedBtn
                ? { ...c, attributes: { ...c.attributes, 'android:checked': 'true' } }
                : c;
            return await renderChildCallback(nextChild, 'LinearLayout', width, height);
        }));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-layout radio-group" style="${baseStyle} display:flex; flex-direction:${orient === 'horizontal' ? 'row' : 'column'}; gap:4px;">${children.join('')}</div>`;
    }
}

export class ChipGroup extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const singleLine = getAttr(attr, 'singleLine') === 'true';
        const gapH = this.converter.parse(getAttr(attr, 'chipSpacingHorizontal') || getAttr(attr, 'chipSpacing') || '8dp', this.resolver);
        const gapV = this.converter.parse(getAttr(attr, 'chipSpacingVertical') || getAttr(attr, 'chipSpacing') || '8dp', this.resolver);
        const children = await Promise.all((node.children || []).map((c) => renderChildCallback(c, 'LinearLayout', width, height)));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-layout chip-group" style="${baseStyle} display:flex; flex-direction:row; flex-wrap:${singleLine ? 'nowrap' : 'wrap'}; gap:${gapV} ${gapH}; align-items:center;">${children.join('')}</div>`;
    }
}

export class TableLayout extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const stretchRaw = getAttr(attr, 'stretchColumns') || '';
        const children = await Promise.all((node.children || []).map(async (c) => {
            const nextChild = stretchRaw
                ? { ...c, attributes: { ...c.attributes, __stretchColumns__: stretchRaw } }
                : c;
            return await renderChildCallback(nextChild, 'TableLayout', width, height);
        }));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-layout table-layout" style="${baseStyle} display:flex; flex-direction:column;">${children.join('')}</div>`;
    }
}

export class TableRow extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'TableLayout');
        const stretch = String(attr.__stretchColumns__ || '');
        const stretchAll = stretch === '*';
        const stretchSet = new Set(stretch.split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s)));
        const children = await Promise.all((node.children || []).map(async (c, i) => {
            let html = await renderChildCallback(c, 'LinearLayout', width, height);
            if (stretchAll || stretchSet.has(String(i))) {
                html = patchRootElement(html, { appendStyle: 'flex:1 1 0; min-width:0;' });
            }
            return html;
        }));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-layout table-row" style="${baseStyle} display:flex; flex-direction:row; align-items:center; width:100%;">${children.join('')}</div>`;
    }
}

export class ToggleButton extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const checked = getAttr(attr, 'checked') === 'true';
        const label = this.resolver.resolveString(
            checked ? (getAttr(attr, 'textOn') || getAttr(attr, 'text') || 'ON') : (getAttr(attr, 'textOff') || getAttr(attr, 'text') || 'OFF')
        );
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const bg = checked ? primary : '#E5E7EB';
        const fg = checked ? '#FFFFFF' : '#1F2937';
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view toggle-button" data-checked="${checked}" style="${baseStyle} display:inline-flex; align-items:center; justify-content:center; min-width:64px; height:36px; padding:0 16px; border-radius:4px; background:${bg}; color:${fg}; font-size:13px; font-weight:500; text-transform:uppercase; font-family:Roboto,sans-serif;">${escapeHtml(label)}</div>`;
    }
}

export class CheckedTextView extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const text = this.resolver.resolveString(getAttr(attr, 'text') || '');
        const checked = getAttr(attr, 'checked') === 'true';
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const mark = checked ? renderSvgIcon('check', { size: 18, color: primary }) : `<span style="width:18px; display:inline-block;"></span>`;
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view checked-text-view" data-checked="${checked}" style="${baseStyle} display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:40px; padding:4px 12px; font-size:14px; font-family:Roboto,sans-serif;"><span>${escapeHtml(text)}</span>${mark}</div>`;
    }
}

export class TextClock extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const isChrono = String(node.type || '').includes('Chronometer');
        const fmt = getAttr(attr, 'format24Hour') || getAttr(attr, 'format12Hour') || (isChrono ? '00:00' : '12:00');
        const size = this.converter.parse(getAttr(attr, 'textSize') || '16sp', this.resolver);
        const color = this.resolver.resolveColor(getAttr(attr, 'textColor') || '?attr/colorOnSurface');
        const sample = isChrono ? '00:42' : (fmt.includes('ss') ? '12:30:00' : '12:30');
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view ${isChrono ? 'chronometer' : 'text-clock'}" style="${baseStyle} display:inline-flex; align-items:center; font-size:${size}; color:${color}; font-family:Roboto,sans-serif; font-variant-numeric:tabular-nums;">${escapeHtml(sample)}</div>`;
    }
}
