import { BaseView } from '../widgets/BaseView.js';
import { LogManager } from '../../core/LogManager.js';
import { cleanId, escapeAttr, patchRootElement } from '../../utils/htmlUtils.js';
import { solveGridTracks } from '../../solvers/GridTrackSolver.js';

export class GridLayout extends BaseView {
    constructor(resolver) {
        super(resolver);
    }

    render(node, renderChildCallback, parentType) {
        return this.renderWithBounds(node, null, null, renderChildCallback, parentType);
    }

    async renderWithBounds(node, width, height, renderChildCallback, parentType) {
        const TAG = 'GridLayout';
        const attr = node.attributes;
        
        LogManager.d(TAG, 'Rendering GridLayout structure...');

        const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');
        const get = (name) => attr[name] || attr[`android:${name}`] || attr[`app:${name}`];

        // 1. Grid Configuration
        const rawColCount = get('columnCount');
        const hasExplicitCols = rawColCount !== undefined && rawColCount !== null && rawColCount !== '';
        let columnCount = Math.max(1, parseInt(rawColCount || '1', 10));
        const rowCount = Math.max(0, parseInt(get('rowCount') || '0', 10));
        const orientation = get('orientation') || 'horizontal';
        const useDefaultMargins = get('useDefaultMargins') === 'true';
        const gapPx = useDefaultMargins ? 8 : 0;
        const allowDynamicCols = orientation === 'vertical' && !hasExplicitCols;

        // Padding & Own Bounds
        const p = get('padding');
        const pH = get('paddingHorizontal');
        const pV = get('paddingVertical');
        const pl = this._parseVal(get('paddingLeft') || get('paddingStart') || pH || p);
        const pr = this._parseVal(get('paddingRight') || get('paddingEnd') || pH || p);
        const pt = this._parseVal(get('paddingTop') || pV || p);
        const pb = this._parseVal(get('paddingBottom') || pV || p);

        const ownWAttr = get('layout_width');
        const ownHAttr = get('layout_height');
        let resolvedW = width || 360;
        let resolvedH = height || 640;
        if (ownWAttr && ownWAttr !== 'match_parent' && ownWAttr !== 'wrap_content' && ownWAttr !== '0dp') {
            const pw = this._parseVal(ownWAttr);
            if (pw > 0) resolvedW = pw;
        }
        if (ownHAttr && ownHAttr !== 'match_parent' && ownHAttr !== 'wrap_content' && ownHAttr !== '0dp') {
            const ph = this._parseVal(ownHAttr);
            if (ph > 0) resolvedH = ph;
        }
        const hasBoundedW = Boolean(
            (ownWAttr && ownWAttr !== 'wrap_content' && ownWAttr !== '0dp') ||
            (width !== null && width !== undefined && (ownWAttr === 'match_parent' || (ownWAttr === '0dp' && parentType === 'ConstraintLayout' && width > 0)))
        );
        const hasBoundedH = Boolean(
            (ownHAttr && ownHAttr !== 'wrap_content' && ownHAttr !== '0dp') ||
            (height !== null && height !== undefined && (ownHAttr === 'match_parent' || (ownHAttr === '0dp' && parentType === 'ConstraintLayout' && height > 0)))
        );

        LogManager.i(TAG, `Configuration: Columns=${columnCount}, Rows=${rowCount}, Orientation=${orientation}`);

        // 2. Occupancy-aware cell placement + column/row weights
        const occupied = new Set();
        const placements = [];
        const colWeightsMap = new Map();
        const rowWeightsMap = new Map();
        let cursorR = 0;
        let cursorC = 0;
        let maxRowUsed = rowCount;
        let maxColUsed = hasExplicitCols ? columnCount : 0;

        const isCellFree = (r, c, rs, cs) => {
            for (let rr = r; rr < r + rs; rr++) {
                for (let cc = c; cc < c + cs; cc++) {
                    if (occupied.has(`${rr}:${cc}`)) return false;
                }
            }
            return true;
        };
        const markCell = (r, c, rs, cs) => {
            for (let rr = r; rr < r + rs; rr++) {
                for (let cc = c; cc < c + cs; cc++) {
                    occupied.add(`${rr}:${cc}`);
                }
            }
        };

        node.children.forEach((child) => {
            const cAttr = child.attributes || {};
            const cGet = (n) => cAttr[n] || cAttr[`android:${n}`] || cAttr[`app:${n}`];
            const rowStr = cGet('layout_row');
            const colStr = cGet('layout_column');
            const rowSpan = Math.max(1, parseInt(cGet('layout_rowSpan') || '1', 10));
            const rawColSpan = Math.max(1, parseInt(cGet('layout_columnSpan') || '1', 10));
            const colSpan = allowDynamicCols ? rawColSpan : Math.min(columnCount, rawColSpan);
            const colWeight = parseFloat(cGet('layout_columnWeight') || '0') || 0;
            const rowWeight = parseFloat(cGet('layout_rowWeight') || '0') || 0;

            let r = rowStr !== undefined && rowStr !== null && rowStr !== '' ? Math.max(0, parseInt(rowStr, 10)) : null;
            let c = colStr !== undefined && colStr !== null && colStr !== '' ? Math.max(0, parseInt(colStr, 10)) : null;

            if (r === null && c === null) {
                let guard = 0;
                while (
                    guard < 10000 &&
                    (!isCellFree(cursorR, cursorC, rowSpan, colSpan) || (!allowDynamicCols && cursorC + colSpan > columnCount))
                ) {
                    guard++;
                    if (orientation === 'vertical' && rowCount > 0) {
                        cursorR++;
                        if (cursorR + rowSpan > rowCount && cursorR > 0) {
                            cursorR = 0;
                            cursorC++;
                        }
                    } else if (allowDynamicCols) {
                        cursorC++;
                    } else {
                        cursorC++;
                        if (cursorC + colSpan > columnCount) {
                            cursorC = 0;
                            cursorR++;
                        }
                    }
                }
                r = cursorR;
                c = cursorC;
                if (orientation === 'vertical' && rowCount > 0) {
                    cursorR += rowSpan;
                    if (cursorR >= rowCount) { cursorR = 0; cursorC++; }
                } else if (allowDynamicCols) {
                    cursorR += rowSpan;
                } else {
                    cursorC += colSpan;
                    if (cursorC >= columnCount) { cursorC = 0; cursorR++; }
                }
            } else {
                r = r ?? cursorR;
                c = c ?? 0;
            }

            markCell(r, c, rowSpan, colSpan);
            maxRowUsed = Math.max(maxRowUsed, r + rowSpan);
            maxColUsed = Math.max(maxColUsed, c + colSpan);
            if (allowDynamicCols) {
                columnCount = Math.max(columnCount, maxColUsed);
            }

            const gravity = cGet('layout_gravity') || '';
            const cWAttr = cGet('layout_width');
            const cHAttr = cGet('layout_height');
            const isZeroCW = cWAttr === '0dp' || cWAttr === '0px' || cWAttr === '0';
            const isZeroCH = cHAttr === '0dp' || cHAttr === '0px' || cHAttr === '0';
            const fillH = /\bfill\b/.test(gravity) || gravity.includes('fill_horizontal');
            const fillV = /\bfill\b/.test(gravity) || gravity.includes('fill_vertical');
            const isFillH = isZeroCW && fillH;
            const isFillV = isZeroCH && fillV;
            const effColWeight = colWeight > 0 ? colWeight : (hasBoundedW && isFillH ? 1 : 0);
            const effRowWeight = rowWeight > 0 ? rowWeight : (hasBoundedH && isFillV ? 1 : 0);

            if (effColWeight > 0) {
                const perCol = effColWeight / colSpan;
                const upperC = allowDynamicCols ? c + colSpan : Math.min(columnCount, c + colSpan);
                for (let cc = c; cc < upperC; cc++) {
                    colWeightsMap.set(cc, Math.max(colWeightsMap.get(cc) || 0, perCol));
                }
            }
            if (effRowWeight > 0) {
                const perRow = effRowWeight / rowSpan;
                for (let rr = r; rr < r + rowSpan; rr++) {
                    rowWeightsMap.set(rr, Math.max(rowWeightsMap.get(rr) || 0, perRow));
                }
            }

            placements.push({
                r, c, rowSpan, colSpan,
                colWeight: effColWeight, rowWeight: effRowWeight,
                isFillH, isFillV,
                hasExplicitRow: rowStr !== undefined && rowStr !== '',
                hasExplicitCol: colStr !== undefined && colStr !== '',
            });
        });

        const finalColCount = Math.max(columnCount, maxColUsed, 1);
        const colWeights = [];
        for (let cc = 0; cc < finalColCount; cc++) colWeights.push(colWeightsMap.get(cc) || 0);
        const availW = Math.max(0, resolvedW - pl - pr - gapPx * Math.max(0, finalColCount - 1));
        const availH = Math.max(0, resolvedH - pt - pb);

        const totalColWeight = colWeights.reduce((a, b) => a + b, 0);
        // Build explicit column width constraints from non-GONE fixed-width children for cross-row span solving
        const colConstraints = [];
        let hasMultiColSpan = false;
        placements.forEach((plInfo, idx) => {
            const cAttr = node.children[idx]?.attributes || {};
            const cGet = (n) => cAttr[n] || cAttr[`android:${n}`] || cAttr[`app:${n}`];
            if (cGet('visibility') === 'gone') return;
            const cWAttr = cGet('layout_width');
            const isZeroCW = cWAttr === '0dp' || cWAttr === '0px' || cWAttr === '0';
            if (!cWAttr || cWAttr === 'wrap_content' || cWAttr === 'match_parent' || isZeroCW) return;
            const fixedW = this._parseVal(cWAttr);
            if (!(fixedW > 0)) return;
            const mAll = this._parseVal(cGet('layout_margin'));
            const mH = this._parseVal(cGet('layout_marginHorizontal'));
            const ml = this._parseVal(cGet('layout_marginStart') || cGet('layout_marginLeft')) || mH || mAll;
            const mr = this._parseVal(cGet('layout_marginEnd') || cGet('layout_marginRight')) || mH || mAll;
            if (plInfo.colSpan > 1) hasMultiColSpan = true;
            colConstraints.push({ start: plInfo.c, span: plInfo.colSpan, size: fixedW + ml + mr });
        });

        const colTrackRes = solveGridTracks({
            count: finalColCount,
            availSize: availW,
            gap: gapPx,
            weights: colWeights,
            constraints: colConstraints,
            hasBounded: hasBoundedW,
        });
        const solvedColSum = colTrackRes.solved ? colTrackRes.tracks.reduce((a, b) => a + b, 0) : 0;
        const useSolvedCols = colTrackRes.solved && (
            hasMultiColSpan ||
            totalColWeight === 0 ||
            (hasBoundedW && Math.abs(solvedColSum - availW) <= 1)
        );
        const solvedCols = useSolvedCols ? colTrackRes.tracks : null;

        const colTrackMin = hasBoundedW ? '0' : 'auto';
        const colTemplates = useSolvedCols
            ? solvedCols.map((px) => `${px}px`)
            : colWeights.map(w => (w > 0 ? `minmax(${colTrackMin}, ${w}fr)` : 'auto'));
        const gridTemplateColumns = colTemplates.join(' ');
        LogManager.v(TAG, `Final Grid Template Columns: [${gridTemplateColumns}]`);

        const matchParentRows = new Set();
        placements.forEach((plInfo, idx) => {
            const cAttr = node.children[idx]?.attributes || {};
            const cH = cAttr.layout_height || cAttr['android:layout_height'] || '';
            if (cH === 'match_parent') {
                for (let rr = plInfo.r; rr < plInfo.r + plInfo.rowSpan; rr++) matchParentRows.add(rr);
            }
        });

        let gridTemplateRows = '';
        let stretchRows = false;
        const effectiveRowCount = Math.max(rowCount, maxRowUsed);
        const rowTrackMin = hasBoundedH ? '0' : 'auto';
        if (rowWeightsMap.size > 0 && maxRowUsed > 0) {
            const rowTracks = [];
            for (let rr = 0; rr < maxRowUsed; rr++) {
                const rw = rowWeightsMap.get(rr) || 0;
                rowTracks.push(rw > 0 ? `minmax(${rowTrackMin}, ${rw}fr)` : (hasBoundedH && matchParentRows.has(rr) ? 'minmax(0, 1fr)' : 'auto'));
            }
            gridTemplateRows = `grid-template-rows: ${rowTracks.join(' ')};`;
            stretchRows = hasBoundedH;
        } else if (hasBoundedH && matchParentRows.size > 0 && effectiveRowCount > 0) {
            const rowTracks = [];
            for (let rr = 0; rr < effectiveRowCount; rr++) {
                rowTracks.push(matchParentRows.has(rr) ? 'minmax(0, 1fr)' : 'auto');
            }
            gridTemplateRows = `grid-template-rows: ${rowTracks.join(' ')};`;
            stretchRows = true;
        } else if (rowCount > 0) {
            gridTemplateRows = `grid-template-rows: repeat(${effectiveRowCount}, auto);`;
        }

        const totalRowWeight = Array.from(rowWeightsMap.values()).reduce((a, b) => a + b, 0);
        const gridStyle = `
            display: grid;
            grid-template-columns: ${gridTemplateColumns};
            ${gridTemplateRows}
            grid-auto-flow: ${orientation === 'vertical' ? 'column' : 'row'};
            justify-content: ${totalColWeight > 0 ? 'stretch' : 'start'};
            align-content: ${(totalRowWeight > 0 || stretchRows) ? 'stretch' : 'start'};
            ${useDefaultMargins ? 'gap: 8px;' : ''}
        `;

        // 3. Render Children with accurate cell width/height bounds
        const childrenHtmlArray = await Promise.all(node.children.map(async (child, idx) => {
            const plInfo = placements[idx];
            const cAttr = child.attributes || {};
            const cGet = (n) => cAttr[n] || cAttr[`android:${n}`] || cAttr[`app:${n}`];

            // Compute estimated cell width & height so nested ConstraintLayout/RelativeLayout solve accurately
            let cellW;
            if (useSolvedCols) {
                let sumW = 0;
                for (let cc = plInfo.c; cc < Math.min(finalColCount, plInfo.c + plInfo.colSpan); cc++) {
                    sumW += solvedCols[cc] || 0;
                }
                cellW = sumW;
            } else if (totalColWeight > 0) {
                cellW = Math.floor(availW * (colWeights.slice(plInfo.c, plInfo.c + plInfo.colSpan).reduce((a, b) => a + (b || 0), 0) / totalColWeight));
            } else {
                cellW = Math.floor((availW / finalColCount) * plInfo.colSpan);
            }
            cellW = Math.max(0, cellW + gapPx * Math.max(0, plInfo.colSpan - 1));

            let cellH = availH;
            if (totalRowWeight > 0 && plInfo.rowWeight > 0) {
                let sumSpanRowW = 0;
                for (let rr = plInfo.r; rr < plInfo.r + plInfo.rowSpan; rr++) sumSpanRowW += (rowWeightsMap.get(rr) || 0);
                cellH = Math.max(0, Math.floor(availH * (sumSpanRowW / totalRowWeight)));
            } else if (stretchRows && matchParentRows.size > 0 && effectiveRowCount > 0) {
                cellH = Math.max(0, Math.floor((availH / effectiveRowCount) * plInfo.rowSpan));
            }

            let html = await renderChildCallback(child, 'GridLayout', cellW, cellH);

            // --- Gravity Logic (Alignment) ---
            const gravity = cGet('layout_gravity') || '';
            const isExactCenter = /\bcenter\b/.test(gravity);
            const hasFill = /\bfill\b/.test(gravity);
            let justify = 'stretch';
            let align = 'stretch';

            if (gravity.includes('left') || gravity.includes('start')) justify = 'start';
            else if (gravity.includes('right') || gravity.includes('end')) justify = 'end';
            else if (gravity.includes('center_horizontal') || isExactCenter) justify = 'center';
            else if (gravity.includes('fill_horizontal') || hasFill) justify = 'stretch';

            if (gravity.includes('baseline')) align = 'baseline';
            else if (gravity.includes('top')) align = 'start';
            else if (gravity.includes('bottom')) align = 'end';
            else if (gravity.includes('center_vertical') || isExactCenter) align = 'center';
            else if (gravity.includes('fill_vertical') || hasFill) align = 'stretch';

            const mAll = this._parseVal(cGet('layout_margin'));
            const mH = this._parseVal(cGet('layout_marginHorizontal'));
            const mV = this._parseVal(cGet('layout_marginVertical'));
            const ml = this._parseVal(cGet('layout_marginStart') || cGet('layout_marginLeft')) || mH || mAll;
            const mr = this._parseVal(cGet('layout_marginEnd') || cGet('layout_marginRight')) || mH || mAll;
            const mt = this._parseVal(cGet('layout_marginTop')) || mV || mAll;
            const mb = this._parseVal(cGet('layout_marginBottom')) || mV || mAll;

            let sizeOverride = '';
            if ((plInfo.colWeight > 0 || plInfo.isFillH) && justify === 'stretch') {
                const wCalc = (ml + mr) > 0 ? `calc(100% - ${ml + mr}px)` : '100%';
                sizeOverride += `width: ${wCalc} !important; min-width: 0 !important;`;
            }
            if ((plInfo.rowWeight > 0 || plInfo.isFillV) && align === 'stretch') {
                const hCalc = (mt + mb) > 0 ? `calc(100% - ${mt + mb}px)` : '100%';
                sizeOverride += `height: ${hCalc} !important; min-height: 0 !important;`;
            }

            const childStyle = `
                grid-row-start: ${plInfo.r + 1};
                grid-column-start: ${plInfo.c + 1};
                grid-row-end: span ${plInfo.rowSpan};
                grid-column-end: span ${plInfo.colSpan};
                justify-self: ${justify} !important;
                align-self: ${align} !important;
                max-width: 100%;
                min-width: 0;
                ${sizeOverride}
            `;

            return patchRootElement(html, { appendStyle: childStyle });
        }));

        const viewId = cleanId(get('id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        return `
            <div ${idAttr} class="android-layout grid-layout" style="${baseStyle} ${gridStyle}">
                ${childrenHtmlArray.join('')}
            </div>
        `;
    }

    _parseVal(val) {
        if (!val) return 0;
        return parseFloat(this.converter.parse(val, this.resolver)) || 0;
    }
}