// c6
import { LogManager } from '../../core/LogManager.js'; // 🔥 Added Logger

export class HorizontalSolver {
    constructor(solver) {
        this.solver = solver;
        this.helper = solver.helper;
        this.TAG = 'HorizontalSolver';
    }

    solve(state, attr) {
        const id = state.id || 'unknown';
        
        if (state.node.type.includes('Barrier')) {
            this.solveBarrier(state, attr);
            return;
        }

        const startToStart = this.helper.getAttr(attr, 'layout_constraintStart_toStartOf');
        const startToEnd = this.helper.getAttr(attr, 'layout_constraintStart_toEndOf');
        const endToEnd = this.helper.getAttr(attr, 'layout_constraintEnd_toEndOf');
        const endToStart = this.helper.getAttr(attr, 'layout_constraintEnd_toStartOf');
        const leftToLeft = this.helper.getAttr(attr, 'layout_constraintLeft_toLeftOf');
        const leftToRight = this.helper.getAttr(attr, 'layout_constraintLeft_toRightOf');
        const rightToRight = this.helper.getAttr(attr, 'layout_constraintRight_toRightOf');
        const rightToLeft = this.helper.getAttr(attr, 'layout_constraintRight_toLeftOf');

        let anchorLeft = null, anchorRight = null;
        let targetLeftId = null, targetRightId = null;

        if (this.solver.isRTL) {
            const refRight = startToStart || startToEnd || rightToRight || rightToLeft;
            if (refRight) {
                // 🔥 FIX: Added .trim()
                targetRightId = refRight.replace(/@\+?id\//, '').trim();
                if (startToStart || rightToRight) anchorRight = this.solver.getPos(refRight, 'right');
                else if (startToEnd || rightToLeft) anchorRight = this.solver.getPos(refRight, 'left');
            }

            const refLeft = endToEnd || endToStart || leftToLeft || leftToRight;
            if (refLeft) {
                // 🔥 FIX: Added .trim()
                targetLeftId = refLeft.replace(/@\+?id\//, '').trim();
                if (endToEnd || leftToLeft) anchorLeft = this.solver.getPos(refLeft, 'left');
                else if (endToStart || leftToRight) anchorLeft = this.solver.getPos(refLeft, 'right');
            }
        } else {
            const refLeft = startToStart || startToEnd || leftToLeft || leftToRight;
            if (refLeft) {
                targetLeftId = refLeft.replace(/@\+?id\//, '').trim();
                if (startToStart || leftToLeft) anchorLeft = this.solver.getPos(refLeft, 'left');
                else if (startToEnd || leftToRight) anchorLeft = this.solver.getPos(refLeft, 'right');
            }

            const refRight = endToEnd || endToStart || rightToRight || rightToLeft;
            if (refRight) {
                targetRightId = refRight.replace(/@\+?id\//, '').trim();
                if (endToEnd || rightToRight) anchorRight = this.solver.getPos(refRight, 'right');
                else if (endToStart || rightToLeft) anchorRight = this.solver.getPos(refRight, 'left');
            }
        }

        // Margins (supports directional -> layout_marginHorizontal -> layout_margin, plus goneMargin)
        const readSideMargin = (isLeftSide, targetState) => {
            const dirPrimary = isLeftSide
                ? (this.solver.isRTL ? 'layout_marginEnd' : 'layout_marginStart')
                : (this.solver.isRTL ? 'layout_marginStart' : 'layout_marginEnd');
            const dirLegacy = isLeftSide ? 'layout_marginLeft' : 'layout_marginRight';
            if (targetState && targetState.isGone) {
                const goneAttr = isLeftSide
                    ? (this.solver.isRTL ? 'layout_goneMarginEnd' : 'layout_goneMarginStart')
                    : (this.solver.isRTL ? 'layout_goneMarginStart' : 'layout_goneMarginEnd');
                const goneLegacy = isLeftSide ? 'layout_goneMarginLeft' : 'layout_goneMarginRight';
                const gmVal = this.helper.getAttr(attr, goneAttr) ?? this.helper.getAttr(attr, goneLegacy);
                return gmVal !== null && gmVal !== undefined ? (this.helper.parsePx(gmVal) || 0) : 0;
            }
            const raw = this.helper.getAttr(attr, dirPrimary)
                ?? this.helper.getAttr(attr, dirLegacy)
                ?? this.helper.getAttr(attr, 'layout_marginHorizontal')
                ?? this.helper.getAttr(attr, 'layout_margin');
            return raw !== null && raw !== undefined ? (this.helper.parsePx(raw) || 0) : 0;
        };

        const leftState = this.solver.nodeMap.get(targetLeftId);
        const mL = readSideMargin(true, leftState);
        if (leftState && leftState.isGone) {
            LogManager.v(this.TAG, `[GoneMargin] ${id} applied left goneMargin=${mL} (Target: ${targetLeftId})`);
        }

        const rightState = this.solver.nodeMap.get(targetRightId);
        const mR = readSideMargin(false, rightState);
        if (rightState && rightState.isGone) {
            LogManager.v(this.TAG, `[GoneMargin] ${id} applied right goneMargin=${mR} (Target: ${targetRightId})`);
        }

        // Size
        const wAttr = this.helper.getAttr(attr, 'layout_width');
        const minW = Math.max(
            this.helper.parsePx(this.helper.getAttr(attr, 'minWidth')) || 0,
            this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintWidth_min')) || 0
        );
        const rawMaxW = this.helper.parsePx(this.helper.getAttr(attr, 'maxWidth'));
        const rawCMaxW = this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintWidth_max'));
        let maxW = Infinity;
        if (rawMaxW > 0) maxW = Math.min(maxW, rawMaxW);
        if (rawCMaxW > 0) maxW = Math.min(maxW, rawCMaxW);
        const widthPercent = this.helper.getAttr(attr, 'layout_constraintWidth_percent');

        if (widthPercent && (wAttr === '0dp' || wAttr === 'match_constraint')) {
            const availParentW = Math.max(0, this.solver.parentW - this.solver.padding.left - this.solver.padding.right);
            state.w = availParentW * parseFloat(widthPercent);
            LogManager.v(this.TAG, `[Percent] ${id} width set to ${state.w}px (${widthPercent * 100}%)`);
        } else if (wAttr === '0dp' || wAttr === 'match_constraint') {
            if (anchorLeft !== null && anchorRight !== null) {
                state.w = Math.abs(anchorRight - anchorLeft) - mL - mR;
                LogManager.v(this.TAG, `[MatchConstraint] ${id} width calculated: ${state.w}px`);
            }
        } else if (wAttr === 'match_parent') {
            state.w = this.solver.parentW - (this.solver.padding.left + this.solver.padding.right + mL + mR);
        }

        // Clamp
        if (state.w < minW) {
             state.w = minW;
             LogManager.v(this.TAG, `[Clamp] ${id} width clamped to minWidth ${minW}px`);
        }
        if (state.w > maxW) {
             state.w = maxW;
             LogManager.v(this.TAG, `[Clamp] ${id} width clamped to maxWidth ${maxW}px`);
        }
        
        state.boundW = state.w;

        // Position
        state.wrapCss = null;
        const simpleType = state.node?.type ? state.node.type.split('.').pop() : '';
        const isWrapText = simpleType === 'TextView' && (!wAttr || wAttr === 'wrap_content') && minW === 0 && !widthPercent;
        const leftIsParent = this.solver.isRTL
            ? (endToEnd === 'parent' || leftToLeft === 'parent')
            : (startToStart === 'parent' || leftToLeft === 'parent');
        const rightIsParent = this.solver.isRTL
            ? (startToStart === 'parent' || rightToRight === 'parent')
            : (endToEnd === 'parent' || rightToRight === 'parent');

        if (anchorLeft !== null && anchorRight !== null) {
            const bias = parseFloat(this.helper.getAttr(attr, 'layout_constraintHorizontal_bias') || '0.5');
            const availableSpace = (anchorRight - anchorLeft) - state.w - mL - mR;
            const effectiveBias = this.solver.isRTL ? (1 - bias) : bias;
            state.x = anchorLeft + mL + (availableSpace * effectiveBias);
            state.alignment = 'center';
            if (isWrapText && leftIsParent && rightIsParent && Math.abs(bias - 0.5) < 0.001 && !state.inHorizontalChain) {
                const maxAvailW = Math.min(maxW, Math.max(0, (anchorRight - anchorLeft) - mL - mR));
                state.wrapCss = {
                    mode: 'center',
                    left: anchorLeft + mL,
                    right: Math.max(0, this.solver.parentW - (anchorRight - mR)),
                    maxWidth: Math.ceil(maxAvailW)
                };
            }
            LogManager.v(this.TAG, `[Centered] ${id} horizontally centered. Bias=${bias}, X=${state.x}`);
        } else if (anchorLeft !== null) {
            state.x = anchorLeft + mL;
            state.alignment = 'start';
            if (isWrapText && leftIsParent && !state.inHorizontalChain) {
                const maxAvailW = Math.min(maxW, Math.max(0, this.solver.parentW - this.solver.padding.right - (anchorLeft + mL)));
                state.wrapCss = { mode: 'start', left: anchorLeft + mL, maxWidth: Math.ceil(maxAvailW) };
            }
        } else if (anchorRight !== null) {
            state.x = anchorRight - state.w - mR;
            state.alignment = 'end';
            if (isWrapText && rightIsParent && !state.inHorizontalChain) {
                const maxAvailW = Math.min(maxW, Math.max(0, (anchorRight - mR) - this.solver.padding.left));
                state.wrapCss = { mode: 'end', right: Math.max(0, this.solver.parentW - (anchorRight - mR)), maxWidth: Math.ceil(maxAvailW) };
            }
        } else {
            if (this.solver.isRTL) state.x = (this.solver.parentW - this.solver.padding.right) - state.w - mR;
            else state.x = this.solver.padding.left + mL;
            
            state.alignment = 'start';
            LogManager.w(this.TAG, `[Unconstrained] View ${id} has no horizontal constraints. Jumping to start.`);
        }
    }
    
    solveBarrier(state, attr) {
        const direction = this.helper.getAttr(attr, 'barrierDirection');
        const referencedIds = this.helper.getAttr(attr, 'constraint_referenced_ids');
        
        if (!referencedIds) {
            LogManager.e(this.TAG, `Barrier ${state.id} missing 'constraint_referenced_ids'`);
            return;
        }

        if (['start', 'end', 'left', 'right'].includes(direction)) {
            const ids = referencedIds.split(',').map(id => id.trim());
            const rawAllows = this.helper.getAttr(attr, 'barrierAllowsGoneWidgets');
            const allowsGone = rawAllows === undefined || rawAllows === null || rawAllows === '' ? true : String(rawAllows) !== 'false';
            const margin = this.helper.parsePx(this.helper.getAttr(attr, 'barrierMargin')) || 0;
            let maxVal = -Infinity;
            let minVal = Infinity;
            let hasTarget = false;
            
            ids.forEach(refId => {
                const refState = this.solver.nodeMap.get(refId);
                if (refState && (allowsGone || !refState.isGone)) {
                    hasTarget = true;
                    const rightEdge = refState.x + refState.w;
                    const leftEdge = refState.x;
                    
                    if (rightEdge > maxVal) maxVal = rightEdge;
                    if (leftEdge < minVal) minVal = leftEdge;
                } else if (!refState) {
                    LogManager.w(this.TAG, `Barrier reference ${refId} not found.`);
                }
            });
            
            if (hasTarget) {
                let isRightSide = false;
                if (direction === 'right') isRightSide = true;
                else if (direction === 'left') isRightSide = false;
                else if (direction === 'end') isRightSide = !this.solver.isRTL; 
                else if (direction === 'start') isRightSide = this.solver.isRTL;

                state.x = isRightSide ? (maxVal + margin) : (minVal - margin);
                state.w = 0;
                state.solvedX = true;
                LogManager.d(this.TAG, `[Barrier] ${state.id} (${direction}) resolved at X=${state.x} (margin=${margin}, allowsGone=${allowsGone})`);
            }
        }
    }
}