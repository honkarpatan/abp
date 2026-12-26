// c3
import { LogManager } from '../../core/LogManager.js'; // 🔥 Added Logger

export class FlowSolver {
    constructor(solver) {
        this.solver = solver;
        this.helper = solver.helper;
        this.TAG = 'FlowSolver';
    }

    solve(children) {
        children.forEach(node => {
            if (!node.type.includes('Flow')) return;

            const flowId = this.helper.getId(node) || 'unknown_flow';
            const flowState = this.solver.nodeMap.get(flowId);
            
            if (!flowState) {
                LogManager.w(this.TAG, `Flow state not found for ${flowId}. Skipping.`);
                return;
            }

            const attr = node.attributes;
            const refIdsRaw = this.helper.getAttr(attr, 'constraint_referenced_ids');
            
            if (!refIdsRaw) {
                LogManager.e(this.TAG, `Flow ${flowId} is missing 'constraint_referenced_ids'. No views to arrange.`);
                return;
            }

            const refIds = refIdsRaw.split(',').map(id => id.trim());
            const views = [];
            
            // Validate referenced views
            refIds.forEach(id => {
                const viewState = this.solver.nodeMap.get(id);
                if (viewState) {
                    views.push(viewState);
                } else {
                    LogManager.w(this.TAG, `[ReferenceMissing] View '@id/${id}' referenced in Flow ${flowId} was not found.`);
                }
            });

            if (views.length === 0) {
                LogManager.w(this.TAG, `Flow ${flowId} has empty or invalid references. Skipping layout.`);
                return;
            }

            const wrapMode = this.helper.getAttr(attr, 'flow_wrapMode') || 'none';
            const hGap = this.helper.parsePx(this.helper.getAttr(attr, 'flow_horizontalGap'));
            const vGap = this.helper.parsePx(this.helper.getAttr(attr, 'flow_verticalGap'));
            
            // 🔥 FIX: Read maxElementsWrap
            const maxElementsWrap = parseInt(this.helper.getAttr(attr, 'flow_maxElementsWrap')) || 0;
            
            LogManager.v(this.TAG, `Layout Flow ${flowId}: Mode=${wrapMode}, Gap=[${hGap}, ${vGap}], MaxElements=${maxElementsWrap}`);

            // 1. Calculate Start/End Anchors (Horizontal)
            let startX = 0, endX = this.solver.parentW;
            const startToStart = this.helper.getAttr(attr, 'layout_constraintStart_toStartOf');
            const startToEnd = this.helper.getAttr(attr, 'layout_constraintStart_toEndOf');
            const endToEnd = this.helper.getAttr(attr, 'layout_constraintEnd_toEndOf');
            const endToStart = this.helper.getAttr(attr, 'layout_constraintEnd_toStartOf');

            // RTL Safe Anchor Resolution
            if (this.solver.isRTL) {
                if (startToStart) startX = this.solver.getPos(startToStart, 'right');
                else if (startToEnd) startX = this.solver.getPos(startToEnd, 'left');
                else startX = this.solver.parentW - this.solver.padding.right;

                if (endToEnd) endX = this.solver.getPos(endToEnd, 'left');
                else if (endToStart) endX = this.solver.getPos(endToStart, 'right');
                else endX = this.solver.padding.left;
            } else {
                if (startToStart) startX = this.solver.getPos(startToStart, 'left');
                else if (startToEnd) startX = this.solver.getPos(startToEnd, 'right');
                else startX = this.solver.padding.left;

                if (endToEnd) endX = this.solver.getPos(endToEnd, 'right');
                else if (endToStart) endX = this.solver.getPos(endToStart, 'left');
                else endX = this.solver.parentW - this.solver.padding.right;
            }

            // 2. Calculate Top Anchor (Vertical)
            let startY = 0;
            const topToTop = this.helper.getAttr(attr, 'layout_constraintTop_toTopOf');
            const topToBottom = this.helper.getAttr(attr, 'layout_constraintTop_toBottomOf');
            
            if (topToTop) startY = this.solver.getPos(topToTop, 'top');
            else if (topToBottom) startY = this.solver.getPos(topToBottom, 'bottom');
            else startY = this.solver.padding.top;

            // Apply Margin Top
            const mt = this.helper.parsePx(this.helper.getAttr(attr, 'layout_marginTop'));
            startY += mt;

            // 3. Group visible items into rows, then distribute per flow_horizontalStyle + bias
            const availW = Math.max(0, Math.abs(endX - startX));
            const hStyleRaw = this.helper.getAttr(attr, 'flow_horizontalStyle');
            const hStyle = hStyleRaw || (wrapMode === 'chain' ? 'packed' : 'spread');
            const hBiasRaw = this.helper.getAttr(attr, 'flow_horizontalBias');
            const hBias = hBiasRaw !== undefined && hBiasRaw !== null && hBiasRaw !== '' ? parseFloat(hBiasRaw) : 0.5;
            const dir = this.solver.isRTL ? -1 : 1;

            const rows = [];
            let curRow = [];
            let curRowW = 0;
            let visibleIndex = 0;

            views.forEach((view) => {
                if (view.isGone) return;
                const nextW = curRow.length === 0 ? view.w : curRowW + hGap + view.w;
                let shouldWrap = false;
                if (wrapMode !== 'none' && curRow.length > 0 && nextW > availW) {
                    shouldWrap = true;
                    LogManager.v(this.TAG, `[Wrap] Overflow detected at view ${view.id}. New Row started.`);
                }
                if (maxElementsWrap > 0 && curRow.length >= maxElementsWrap) {
                    shouldWrap = true;
                    LogManager.v(this.TAG, `[Wrap] Max elements (${maxElementsWrap}) reached. New Row started.`);
                }
                if (shouldWrap) {
                    rows.push(curRow);
                    curRow = [];
                    curRowW = 0;
                }
                curRowW = curRow.length === 0 ? view.w : curRowW + hGap + view.w;
                curRow.push(view);
                visibleIndex++;
            });
            if (curRow.length > 0) rows.push(curRow);

            let currentY = startY;
            let flowMaxW = 0;
            const isConstrainedWidth = availW > 0;

            rows.forEach((row) => {
                const sumViewsW = row.reduce((acc, v) => acc + v.w, 0);
                const rowGapsW = hGap * Math.max(0, row.length - 1);
                const extra = Math.max(0, availW - sumViewsW - rowGapsW);
                let rowMaxH = 0;
                let cursorX = startX;
                let betweenGap = hGap;

                if (isConstrainedWidth) {
                    if (hStyle === 'spread') {
                        const slot = extra / (row.length + 1);
                        cursorX = startX + slot * dir;
                        betweenGap = hGap + slot;
                    } else if (hStyle === 'spread_inside') {
                        cursorX = startX;
                        betweenGap = row.length > 1 ? hGap + (extra / (row.length - 1)) : hGap;
                    } else {
                        // 'packed'
                        const effBias = this.solver.isRTL ? (1 - hBias) : hBias;
                        cursorX = startX + extra * effBias * dir;
                        betweenGap = hGap;
                    }
                }

                row.forEach((view, idx) => {
                    view.x = this.solver.isRTL ? cursorX - view.w : cursorX;
                    view.y = currentY;
                    view.solvedX = true;
                    view.solvedY = true;
                    cursorX += (view.w + (idx < row.length - 1 ? betweenGap : 0)) * dir;
                    rowMaxH = Math.max(rowMaxH, view.h);
                });

                flowMaxW = Math.max(flowMaxW, sumViewsW + rowGapsW);
                currentY += rowMaxH + vGap;
            });

            const totalH = Math.max(0, currentY - startY - (rows.length > 0 ? vGap : 0));
            flowState.w = flowMaxW;
            flowState.h = totalH;
            flowState.x = this.solver.isRTL ? startX - flowMaxW : startX;
            flowState.y = startY;

            LogManager.i(this.TAG, `Flow ${flowId} arranged ${visibleIndex} views in ${rows.length} rows (${hStyle}).`);
        });
    }
}