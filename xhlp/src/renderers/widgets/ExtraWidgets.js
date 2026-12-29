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

function _parseColSpec(raw) {
    const str = String(raw || '').trim();
    if (!str) return { all: false, set: new Set() };
    if (str === '*') return { all: true, set: new Set() };
    const set = new Set();
    str.split(',').forEach((s) => {
        const n = parseInt(s.trim(), 10);
        if (!isNaN(n) && n >= 0) set.add(n);
    });
    return { all: false, set };
}

function _isColInSpec(spec, colIdx) {
    return spec.all || spec.set.has(colIdx);
}

export class TableLayout extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const parseDim = (v) => {
            if (!v || v === 'match_parent' || v === 'wrap_content' || v === '0dp' || v === '0px' || v === '0') return 0;
            return parseFloat(this.converter.parse(v, this.resolver)) || 0;
        };
        const getM = (cAttr, names) => {
            for (const n of names) {
                const val = getAttr(cAttr, n);
                if (val !== undefined && val !== '') return parseFloat(this.converter.parse(val, this.resolver)) || 0;
            }
            return 0;
        };

        const ownW = parseDim(getAttr(attr, 'layout_width'));
        const resolvedW = ownW > 0 ? ownW : (width || 360);
        const pAll = parseFloat(this.converter.parse(getAttr(attr, 'padding') || '0', this.resolver)) || 0;
        const pH = parseFloat(this.converter.parse(getAttr(attr, 'paddingHorizontal') || '0', this.resolver)) || pAll;
        const pl = getM(attr, ['paddingLeft', 'paddingStart']) || pH;
        const pr = getM(attr, ['paddingRight', 'paddingEnd']) || pH;
        const availW = Math.max(0, resolvedW - pl - pr);

        const shrinkSpec = _parseColSpec(getAttr(attr, 'shrinkColumns'));
        const stretchSpec = _parseColSpec(getAttr(attr, 'stretchColumns'));
        const collapseSpec = _parseColSpec(getAttr(attr, 'collapseColumns'));
        const hasShrink = shrinkSpec.all || shrinkSpec.set.size > 0;
        const hasCollapse = collapseSpec.all || collapseSpec.set.size > 0;

        // Pass 1: Collect cell placements and preferred single-column widths across all TableRows.
        const colWidths = [];
        const spanConstraints = [];
        let hasExplicitColWidth = false;
        let hasColumnSkip = false;
        let hasSpan = false;
        const rowPlans = (node.children || []).map((rowNode) => {
            const simpleType = String(rowNode.type || '').split('.').pop();
            if (simpleType !== 'TableRow') return null;
            const placements = [];
            let col = 0;
            (rowNode.children || []).forEach((cell) => {
                const cAttr = cell.attributes || {};
                const explicitColRaw = getAttr(cAttr, 'layout_column');
                if (explicitColRaw !== undefined && explicitColRaw !== '') {
                    const parsedCol = parseInt(explicitColRaw, 10);
                    if (!isNaN(parsedCol) && parsedCol >= 0) {
                        if (parsedCol !== col) hasColumnSkip = true;
                        col = Math.max(col, parsedCol);
                    }
                }
                const span = Math.max(1, parseInt(getAttr(cAttr, 'layout_span') || '1', 10));
                if (span > 1) hasSpan = true;
                const vis = getAttr(cAttr, 'visibility');
                const isGone = vis === 'gone';
                const ml = getM(cAttr, ['layout_marginStart', 'layout_marginLeft', 'layout_marginHorizontal', 'layout_margin']);
                const mr = getM(cAttr, ['layout_marginEnd', 'layout_marginRight', 'layout_marginHorizontal', 'layout_margin']);
                const cellWAttr = getAttr(cAttr, 'layout_width');
                const fixedW = parseDim(cellWAttr);
                if (!isGone && fixedW > 0) hasExplicitColWidth = true;
                const reqW = isGone ? 0 : (fixedW > 0 ? fixedW + ml + mr : 0);

                while (colWidths.length < col + span) colWidths.push(0);
                if (!isGone && span === 1 && reqW > colWidths[col]) {
                    colWidths[col] = reqW;
                } else if (!isGone && span > 1 && reqW > 0) {
                    spanConstraints.push({ start: col, span, size: reqW });
                }

                placements.push({ col, span, ml, mr, isGone });
                col += span;
            });
            return placements;
        });

        const needsGridSolver = hasExplicitColWidth || hasColumnSkip || hasSpan || hasShrink || hasCollapse;
        const numCols = colWidths.length;
        // Ensure collapsed columns take 0 width
        for (let c = 0; c < numCols; c++) {
            if (_isColInSpec(collapseSpec, c)) colWidths[c] = 0;
        }
        // Apply multi-column span lower bounds
        spanConstraints.forEach(({ start, span, size }) => {
            const end = Math.min(numCols, start + span);
            const active = [];
            let sum = 0;
            for (let c = start; c < end; c++) {
                if (!_isColInSpec(collapseSpec, c)) {
                    active.push(c);
                    sum += colWidths[c];
                }
            }
            if (active.length > 0 && size > sum) {
                const extra = (size - sum) / active.length;
                active.forEach((c) => { colWidths[c] += extra; });
            }
        });

        // Apply Android shrinkColumns / stretchColumns against availW
        const totalW = colWidths.reduce((a, b) => a + b, 0);
        if (availW > 0 && numCols > 0) {
            if (totalW > availW) {
                const shrinkCols = [];
                let shrinkableSum = 0;
                for (let c = 0; c < numCols; c++) {
                    if (!_isColInSpec(collapseSpec, c) && _isColInSpec(shrinkSpec, c) && colWidths[c] > 0) {
                        shrinkCols.push(c);
                        shrinkableSum += colWidths[c];
                    }
                }
                if (shrinkCols.length > 0 && shrinkableSum > 0) {
                    const excess = totalW - availW;
                    let remainingExcess = excess;
                    shrinkCols.forEach((c, idx) => {
                        const share = idx === shrinkCols.length - 1
                            ? remainingExcess
                            : excess * (colWidths[c] / shrinkableSum);
                        const cut = Math.min(colWidths[c], Math.max(0, share));
                        colWidths[c] -= cut;
                        remainingExcess -= cut;
                    });
                }
            } else if (totalW < availW) {
                const stretchCols = [];
                for (let c = 0; c < numCols; c++) {
                    if (!_isColInSpec(collapseSpec, c) && _isColInSpec(stretchSpec, c)) {
                        stretchCols.push(c);
                    }
                }
                if (stretchCols.length > 0) {
                    const extra = (availW - totalW) / stretchCols.length;
                    stretchCols.forEach((c) => { colWidths[c] += extra; });
                }
            }
        }

        const roundedCols = colWidths.map((w) => Math.max(0, Math.round(w * 100) / 100));
        const hasSolvedCols = needsGridSolver && roundedCols.some((w) => w > 0);
        const collapsedList = [];
        for (let c = 0; c < numCols; c++) {
            if (_isColInSpec(collapseSpec, c)) collapsedList.push(c);
        }

        const children = await Promise.all((node.children || []).map(async (c, rIdx) => {
            const plan = rowPlans[rIdx];
            const nextChild = plan
                ? {
                    ...c,
                    attributes: {
                        ...c.attributes,
                        __tableColWidths__: hasSolvedCols ? roundedCols : null,
                        __tablePlacements__: plan,
                        __tableCollapsed__: collapsedList,
                        __stretchColumns__: getAttr(attr, 'stretchColumns') || '',
                    },
                }
                : c;
            return await renderChildCallback(nextChild, 'TableLayout', availW, height);
        }));
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-layout table-layout" style="${baseStyle} display:flex; flex-direction:column;">${children.join('')}</div>`;
    }
}

export class TableRow extends ViewGroup {
    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType || 'TableLayout');
        const colWidths = Array.isArray(attr.__tableColWidths__) ? attr.__tableColWidths__ : null;
        const placements = Array.isArray(attr.__tablePlacements__) ? attr.__tablePlacements__ : null;
        const collapsedSet = new Set(Array.isArray(attr.__tableCollapsed__) ? attr.__tableCollapsed__ : []);

        if (colWidths && placements && colWidths.length > 0) {
            const templateCols = colWidths.map((w, idx) => (collapsedSet.has(idx) ? '0px' : (w > 0 ? `${w}px` : 'auto'))).join(' ');
            const children = await Promise.all((node.children || []).map(async (c, i) => {
                const pl = placements[i] || { col: i, span: 1, ml: 0, mr: 0, isGone: false };
                const spanW = colWidths.slice(pl.col, pl.col + pl.span).reduce((a, b) => a + (b || 0), 0);
                const cellW = Math.max(0, spanW - pl.ml - pl.mr);
                let html = await renderChildCallback(c, 'TableRow', cellW, height);
                let isAllCollapsed = true;
                for (let k = pl.col; k < pl.col + pl.span; k++) {
                    if (!collapsedSet.has(k)) { isAllCollapsed = false; break; }
                }
                if (isAllCollapsed || pl.isGone) {
                    return patchRootElement(html, { appendStyle: 'display:none !important;' });
                }
                const wRule = spanW > 0
                    ? `width:${cellW}px !important; min-width:0 !important; max-width:${cellW}px !important;`
                    : 'width:100% !important; min-width:0 !important;';
                const gridPos = `grid-column:${pl.col + 1} / span ${pl.span}; grid-row:1; ${wRule} box-sizing:border-box;`;
                return patchRootElement(html, { appendStyle: gridPos });
            }));
            const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
            return `<div ${idAttr} class="android-layout table-row" style="${baseStyle} display:grid; grid-template-columns:${templateCols}; align-items:stretch; width:100%;">${children.join('')}</div>`;
        }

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
        const hasBg = Boolean(getAttr(attr, 'background'));
        const defaultStyle = hasBg ? '' : `border-radius:4px; background:${bg};`;
        const idAttr = cleanId(getAttr(attr, 'id')) ? `id="${escapeAttr(cleanId(getAttr(attr, 'id')))}"` : '';
        return `<div ${idAttr} class="android-view toggle-button" data-checked="${checked}" style="${baseStyle} display:inline-flex; align-items:center; justify-content:center; min-width:64px; height:36px; padding:0 16px; ${defaultStyle} color:${fg}; font-size:13px; font-weight:500; text-transform:uppercase; font-family:Roboto,sans-serif;">${escapeHtml(label)}</div>`;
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
