//c4
import { LogManager } from '../core/LogManager.js'; // 🔥 Use LogManager
import { AttributeHelper } from './utils/AttributeHelper.js';
import { GuidelineResolver } from './constraint/GuidelineResolver.js';
import { DimensionEstimator } from './constraint/DimensionEstimator.js';
import { ChainSolver } from './constraint/ChainSolver.js';
import { HorizontalSolver } from './constraint/HorizontalSolver.js';
import { VerticalSolver } from './constraint/VerticalSolver.js';
import { CircularSolver } from './constraint/CircularSolver.js'; 
import { FlowSolver } from './constraint/FlowSolver.js'; 

export class ConstraintSolver {
    constructor(resourceResolver) {
        this.resolver = resourceResolver;
        this.nodeMap = new Map();
        this.parentW = 360;
        this.parentH = 640;
        this.padding = { left: 0, top: 0, right: 0, bottom: 0 };
        this.isRTL = false;
        
        // Android Standard TAG
        this.TAG = 'ConstraintLayout';

        this.helper = new AttributeHelper(this);
        this.guidelineResolver = new GuidelineResolver(this);
        this.estimator = new DimensionEstimator(this);
        this.chainSolver = new ChainSolver(this);
        this.horizontalSolver = new HorizontalSolver(this);
        this.verticalSolver = new VerticalSolver(this);
        this.circularSolver = new CircularSolver(this); 
        this.flowSolver = new FlowSolver(this);
    }

    solve(children, parentWidth, parentHeight, padding = { left: 0, top: 0, right: 0, bottom: 0 }, isRTL = false, isWrapContentHeight = false) {
        this.parentW = parentWidth || 360;
        this.parentH = parentHeight || 640;
        this.padding = padding;
        this.isRTL = isRTL;
        this.nodeMap.clear();

        // 🟢 Standard Layout Pass Log
        LogManager.v(this.TAG, `START LAYOUT: parent=${this.parentW}x${this.parentH}, isRtl=${isRTL}, wrapHeight=${isWrapContentHeight}`);

        if (!children || children.length === 0) {
            LogManager.w(this.TAG, 'ConstraintLayout has no children. Skipping solve.');
            return new Map();
        }

        // 🛡️ Pre-check: Duplicate IDs (Common Android Error)
        const idSet = new Set();
        children.forEach((child, index) => {
            const id = this.helper.getId(child);
            if (id) {
                if (idSet.has(id)) {
                    LogManager.e(this.TAG, `Duplicate id @+id/${id}, tag null, or parent id used with View #${index}`);
                }
                idSet.add(id);
            }
        });

        // Phase 1: Guidelines
        this.guidelineResolver.resolve(children);

        // Phase 2: Estimates
        this.estimator.estimateAll(children);

        // Initialize Defaults
        this.nodeMap.forEach((state, id) => {
            state.x = (typeof state.x === 'number' && !isNaN(state.x)) ? state.x : 0;
            state.y = (typeof state.y === 'number' && !isNaN(state.y)) ? state.y : 0;
            state.w = (typeof state.w === 'number' && !isNaN(state.w)) ? state.w : 0;
            state.h = (typeof state.h === 'number' && !isNaN(state.h)) ? state.h : 0;
            
            const visibility = this.helper.getAttr(state.node.attributes, 'visibility');
            state.isGone = (visibility === 'gone');
            
            if (state.isGone) {
                LogManager.v(this.TAG, `View ${id} is GONE`);
            }

            state.solvedX = state.isGuideline || false;
            state.solvedY = state.isGuideline || false;
            state.boundW = state.w;
            state.boundH = state.h;
        });

        this.applyDimensionRatios(children);
        this._breakCircularConstraints(children);
        this.chainSolver.detectChains(children);

        if (isWrapContentHeight) {
            // Pass 1: measure content height without anchoring bottom_toBottomOf="parent" or match_parent to provisional viewport height
            this._measuringWrapHeight = true;
            this._runSolverLoop(children, true);

            let maxBottom = this.padding.top;
            this.nodeMap.forEach((state) => {
                if (state.isGuideline || state.isGone) return;
                const t = state.node.type.split('.').pop();
                if (t === 'Barrier' || t === 'Group' || t === 'Layer') return;
                const hMode = this.helper.getAttr(state.node.attributes, 'layout_height');
                if (hMode === 'match_parent') return;
                const mb = this.helper.parsePx(this.helper.getAttr(state.node.attributes, 'layout_marginBottom') || this.helper.getAttr(state.node.attributes, 'layout_marginVertical') || this.helper.getAttr(state.node.attributes, 'layout_margin')) || 0;
                const bottom = state.y + state.h + mb;
                if (bottom > maxBottom) maxBottom = bottom;
            });
            const measuredParentH = Math.max(this.padding.top + this.padding.bottom, Math.ceil(maxBottom + this.padding.bottom));
            this.parentH = measuredParentH;
            this._measuringWrapHeight = false;

            // Pass 2: re-solve parent-relative vertical constraints (bottom_toBottomOf=parent, match_parent, height_percent, 0dp dual-anchored) against true measured height
            this.nodeMap.forEach((state) => {
                if (state.isGuideline || state.isGone) return;
                const a = state.node.attributes || {};
                const hMode = this.helper.getAttr(a, 'layout_height');
                const botRef = this.helper.getAttr(a, 'layout_constraintBottom_toBottomOf');
                const topRef = this.helper.getAttr(a, 'layout_constraintTop_toTopOf') || this.helper.getAttr(a, 'layout_constraintTop_toBottomOf');
                const hasHPct = Boolean(this.helper.getAttr(a, 'layout_constraintHeight_percent'));
                const dependsOnParentH =
                    botRef === 'parent'
                    || hMode === 'match_parent'
                    || hasHPct
                    || ((hMode === '0dp' || hMode === 'match_constraint') && Boolean(topRef && botRef));
                if (dependsOnParentH) {
                    state.solvedY = false;
                    state._ratioBaseY = undefined;
                }
            });
            this._runSolverLoop(children, false);
        } else {
            this._measuringWrapHeight = false;
            this._runSolverLoop(children, false);
        }

        // Sanitize & Error Logging for NaN
        this.nodeMap.forEach((state, id) => {
            if (isNaN(state.x) || isNaN(state.y) || isNaN(state.w) || isNaN(state.h)) {
                LogManager.e(this.TAG, `View ${id} has invalid dimensions (NaN). Resetting to 0.`);
                state.x = isNaN(state.x) ? 0 : state.x;
                state.y = isNaN(state.y) ? 0 : state.y;
                state.w = Math.max(0, isNaN(state.w) ? 0 : state.w);
                state.h = Math.max(0, isNaN(state.h) ? 0 : state.h);
            }
        });

        // Final safety: never clip non-match_parent visible children if Pass 2 expanded anything
        if (isWrapContentHeight) {
            let maxBottom = this.padding.top;
            this.nodeMap.forEach((state) => {
                if (state.isGuideline || state.isGone) return;
                const t = state.node.type.split('.').pop();
                if (t === 'Barrier' || t === 'Group' || t === 'Layer') return;
                const hMode = this.helper.getAttr(state.node.attributes, 'layout_height');
                if (hMode === 'match_parent') return;
                const mb = this.helper.parsePx(this.helper.getAttr(state.node.attributes, 'layout_marginBottom') || this.helper.getAttr(state.node.attributes, 'layout_marginVertical') || this.helper.getAttr(state.node.attributes, 'layout_margin')) || 0;
                const bottom = state.y + state.h + mb;
                if (bottom > maxBottom) maxBottom = bottom;
            });
            this.parentH = Math.max(this.parentH, Math.ceil(maxBottom + this.padding.bottom));
        }

        // Phase 5: Generate Results
        const resultStyles = new Map();
        this.nodeMap.forEach((state, id) => {
            const isGuide = state.isGuideline;
            const isGone = state.isGone;
            const finalW = Math.ceil(state.w);
            const finalH = Math.ceil(state.h);
            const hasCircle = Boolean(this.helper.getAttr(state.node?.attributes || {}, 'layout_constraintCircle'));
            const wc = (!isGuide && !isGone && !state.inHorizontalChain && !hasCircle) ? state.wrapCss : null;

            let horizCss = `
                left: ${state.x}px !important;
                width: ${isGuide ? 0 : finalW}px !important;
                margin: 0 !important;`;
            if (wc && wc.mode === 'center') {
                horizCss = `
                left: ${wc.left}px !important;
                right: ${wc.right}px !important;
                width: fit-content !important;
                max-width: ${wc.maxWidth}px !important;
                margin: 0 auto !important;`;
            } else if (wc && wc.mode === 'start') {
                horizCss = `
                left: ${wc.left}px !important;
                width: fit-content !important;
                max-width: ${wc.maxWidth}px !important;
                margin: 0 !important;`;
            } else if (wc && wc.mode === 'end') {
                horizCss = `
                left: auto !important;
                right: ${wc.right}px !important;
                width: fit-content !important;
                max-width: ${wc.maxWidth}px !important;
                margin: 0 !important;`;
            }

            const css = `
                position: absolute !important;${horizCss}
                top: ${state.y}px !important;
                height: ${isGuide ? 0 : finalH}px !important;
                display: ${(isGuide || isGone) ? 'none !important' : 'flex'};
            `;
            resultStyles.set(id, { css, width: finalW, height: finalH, x: state.x, y: state.y, isGuideline: isGuide });
        });

        LogManager.v(this.TAG, `Layout pass completed. Solved ${resultStyles.size} views.`);
        return resultStyles;
    }

    _breakCircularConstraints(children) {
        const cleanRef = (val) => (val && val !== 'parent' ? String(val).replace(/@\+?id\//, '').trim() : null);
        const isChainPair = (aAttr, bId, bAttr, aId) => {
            const aToB = cleanRef(this.helper.getAttr(aAttr, 'layout_constraintEnd_toStartOf')) === bId
                || cleanRef(this.helper.getAttr(aAttr, 'layout_constraintRight_toLeftOf')) === bId;
            const bToA = cleanRef(this.helper.getAttr(bAttr, 'layout_constraintStart_toEndOf')) === aId
                || cleanRef(this.helper.getAttr(bAttr, 'layout_constraintLeft_toRightOf')) === aId;
            const aToB2 = cleanRef(this.helper.getAttr(aAttr, 'layout_constraintStart_toEndOf')) === bId
                || cleanRef(this.helper.getAttr(aAttr, 'layout_constraintLeft_toRightOf')) === bId;
            const bToA2 = cleanRef(this.helper.getAttr(bAttr, 'layout_constraintEnd_toStartOf')) === aId
                || cleanRef(this.helper.getAttr(bAttr, 'layout_constraintRight_toLeftOf')) === aId;
            return (aToB && bToA) || (aToB2 && bToA2);
        };
        const isVChainPair = (aAttr, bId, bAttr, aId) => {
            const aToB = cleanRef(this.helper.getAttr(aAttr, 'layout_constraintBottom_toTopOf')) === bId;
            const bToA = cleanRef(this.helper.getAttr(bAttr, 'layout_constraintTop_toBottomOf')) === aId;
            const aToB2 = cleanRef(this.helper.getAttr(aAttr, 'layout_constraintTop_toBottomOf')) === bId;
            const bToA2 = cleanRef(this.helper.getAttr(bAttr, 'layout_constraintBottom_toTopOf')) === aId;
            return (aToB && bToA) || (aToB2 && bToA2);
        };

        const hEdges = new Map();
        const vEdges = new Map();
        children.forEach((node) => {
            const id = this.helper.getId(node);
            if (!id) return;
            const attr = node.attributes || {};
            const hs = ['layout_constraintStart_toStartOf', 'layout_constraintStart_toEndOf', 'layout_constraintEnd_toStartOf', 'layout_constraintEnd_toEndOf', 'layout_constraintLeft_toLeftOf', 'layout_constraintLeft_toRightOf', 'layout_constraintRight_toLeftOf', 'layout_constraintRight_toRightOf']
                .map((k) => cleanRef(this.helper.getAttr(attr, k)))
                .filter(Boolean);
            const vs = [
                'layout_constraintTop_toTopOf',
                'layout_constraintTop_toBottomOf',
                'layout_constraintBottom_toTopOf',
                'layout_constraintBottom_toBottomOf',
                'layout_constraintBaseline_toBaselineOf',
                'layout_constraintBaseline_toTopOf',
                'layout_constraintBaseline_toBottomOf'
            ]
                .map((k) => cleanRef(this.helper.getAttr(attr, k)))
                .filter(Boolean);
            hEdges.set(id, hs);
            vEdges.set(id, vs);
        });

        const flagCycle = (edgesMap, axis, pairCheck) => {
            const visiting = new Set();
            const visited = new Set();
            const cyclic = new Set();
            const dfs = (u, prev) => {
                if (visiting.has(u)) { cyclic.add(u); return true; }
                if (visited.has(u)) return false;
                visiting.add(u);
                const uState = this.nodeMap.get(u);
                for (const v of edgesMap.get(u) || []) {
                    if (v === u) { cyclic.add(u); continue; }
                    const vState = this.nodeMap.get(v);
                    if (!vState) continue;
                    if (uState && pairCheck(uState.node.attributes, v, vState.node.attributes, u)) continue;
                    if (dfs(v, u)) { cyclic.add(u); }
                }
                visiting.delete(u);
                visited.add(u);
                return false;
            };
            for (const id of edgesMap.keys()) {
                if (!visited.has(id)) dfs(id, null);
            }
            cyclic.forEach((id) => {
                const st = this.nodeMap.get(id);
                if (!st) return;
                LogManager.w(this.TAG, `[Lint] Circular ${axis} constraint detected on @+id/${id}. Anchoring to parent.`);
                if (axis === 'horizontal') {
                    st.x = this.padding.left;
                    st.solvedX = true;
                } else {
                    st.y = this.padding.top;
                    st.solvedY = true;
                }
            });
        };

        flagCycle(hEdges, 'horizontal', isChainPair);
        flagCycle(vEdges, 'vertical', isVChainPair);
    }

    _runSolverLoop(children, isMeasuring) {
        if (!isMeasuring) {
            this.nodeMap.forEach(state => {
                if (!state.isGuideline && !state.node.type.includes('Barrier')) {
                    state.solvedY = state.solvedY || false;
                    state.solvedX = state.solvedX || false;
                }
            });
        }

        const passes = 12;
        this.lastPassCount = 0;
        this.converged = false;

        for (let pass = 0; pass < passes; pass++) {
            this.lastPassCount = pass + 1;
            const snapshot = new Map();
            this.nodeMap.forEach((st, id) => {
                snapshot.set(id, `${st.x}|${st.y}|${st.w}|${st.h}|${st.solvedX ? 1 : 0}|${st.solvedY ? 1 : 0}`);
            });

            // 🔥 FIX: Move FlowSolver INSIDE the loop
            // This ensures Flow updates its position after its anchors (e.g. value view) are solved
            this.flowSolver.solve(children);

            // Pass 1: Barriers
            children.forEach(node => {
                const id = this.helper.getId(node);
                if (!id) return;
                const state = this.nodeMap.get(id);
                if (state.isGone || !node.type.includes('Barrier')) return;
                
                this.horizontalSolver.solve(state, node.attributes);
                this.verticalSolver.solve(state, node.attributes, isMeasuring);
            });
            
            // Pass 2: Views
            children.forEach(node => {
                const id = this.helper.getId(node);
                if (!id) return;
                const state = this.nodeMap.get(id);
                if (node.type.includes('Barrier')) return;
                
                // Allow GONE views to be solved for position
                if (state.isGone) {
                    state.w = 0;
                    state.h = 0;
                }

                if (state.solvedX && state.solvedY && !state.isGone) return;

                const hasCircle = this.helper.getAttr(node.attributes, 'layout_constraintCircle');
                
                if (hasCircle) {
                    this.circularSolver.solve(state, node.attributes);
                } else {
                    if (!state.inHorizontalChain) {
                        this.horizontalSolver.solve(state, node.attributes);
                    } else if (pass >= 0 && state.horizontalChain) {
                        this.chainSolver.solveChainHorizontal(state);
                    }
                    
                    if (!state.inVerticalChain) {
                        this.verticalSolver.solve(state, node.attributes, isMeasuring);
                    } else if (pass >= 0 && state.verticalChain) {
                        this.chainSolver.solveChainVertical(state);
                    }
                }

                const simpleType = node.type.split('.').pop();
                if (state.w > 0 && !state.isGone && (
                    simpleType.includes('TextView') ||
                    simpleType.includes('Button') ||
                    ['LinearLayout', 'ConstraintLayout', 'GridLayout', 'RelativeLayout', 'FrameLayout', 'CardView', 'MaterialCardView'].includes(simpleType)
                )) {
                    const hAttr = this.helper.getAttr(node.attributes, 'layout_height');
                    if (hAttr === 'wrap_content') {
                        state.h = this.estimator.estimateHeight(node, state.w);
                    }
                }
                this.applySingleRatio(state, node.attributes);
                
                state.w = Math.max(0, isNaN(state.w) ? 0 : state.w);
                state.h = Math.max(0, isNaN(state.h) ? 0 : state.h);
            });

            // Early-exit once the constraint system stabilizes
            let changed = false;
            this.nodeMap.forEach((st, id) => {
                const next = `${st.x}|${st.y}|${st.w}|${st.h}|${st.solvedX ? 1 : 0}|${st.solvedY ? 1 : 0}`;
                if (snapshot.get(id) !== next) changed = true;
            });
            if (!changed) {
                this.converged = true;
                LogManager.v(this.TAG, `Constraint solver converged in ${this.lastPassCount} pass(es).`);
                break;
            }
        }
    }

    getPos(ref, edge) {
        if (!ref || ref === 'parent') {
            if (edge === 'left' || edge === 'start') return this.padding.left;
            if (edge === 'right' || edge === 'end') return this.parentW - this.padding.right;
            if (edge === 'top') return this.padding.top;
            if (edge === 'bottom') return this.parentH - this.padding.bottom;
            return 0;
        }

        const id = ref.replace(/@\+?id\//, '').trim();
        const state = this.nodeMap.get(id);

        if (!state) {
            // ⚠️ Android Studio "Missing Constraint" Warning Style
            LogManager.w(this.TAG, `MISSING ANCHOR: Target '@+id/${id}' not found. Check layout for typos or missing IDs.`);
            return 0; 
        }

        if (state.isGuideline) {
            return (state.guideX !== null) ? state.guideX : (state.guideY !== null ? state.guideY : 0);
        }

        switch (edge) {
            case 'left': case 'start': return state.x;
            case 'right': case 'end': return state.x + state.w;
            case 'top': return state.y;
            case 'bottom': return state.y + state.h;
            default: return 0;
        }
    }

    applyDimensionRatios(children) {
        children.forEach(node => {
            const id = this.helper.getId(node);
            const state = this.nodeMap.get(id);
            if (state) this.applySingleRatio(state, node.attributes);
        });
    }

    applySingleRatio(state, attr) {
        const ratioStr = this.helper.getAttr(attr, 'layout_constraintDimensionRatio');
        if (!ratioStr) return;

        const parts = String(ratioStr).split(',');
        let side = null;
        let ratioVal = parts[0].trim();
        if (parts.length > 1) {
            side = parts[0].trim().toUpperCase();
            ratioVal = parts[1].trim();
        }

        let ratio = NaN;
        if (ratioVal.includes(':')) {
            const dims = ratioVal.split(':');
            if (dims.length !== 2) {
                LogManager.w(this.TAG, `Invalid dimension ratio format: '${ratioStr}'. Expected 'W,w:h' or 'w:h'.`);
                return;
            }
            const num = parseFloat(dims[0]);
            const den = parseFloat(dims[1]);
            if (den > 0) ratio = num / den;
        } else {
            ratio = parseFloat(ratioVal);
        }

        if (!Number.isFinite(ratio) || ratio <= 0) {
            LogManager.w(this.TAG, `Ignored invalid ratio value: '${ratioStr}'`);
            return;
        }

        const wMode = this.helper.getAttr(attr, 'layout_width');
        const hMode = this.helper.getAttr(attr, 'layout_height');
        const isW0 = wMode === '0dp' || wMode === 'match_constraint';
        const isH0 = hMode === '0dp' || hMode === 'match_constraint';
        const hasWPercent = Boolean(this.helper.getAttr(attr, 'layout_constraintWidth_percent'));
        const hasHPercent = Boolean(this.helper.getAttr(attr, 'layout_constraintHeight_percent'));

        const clampW = (val) => {
            const minW = Math.max(
                this.helper.parsePx(this.helper.getAttr(attr, 'minWidth')) || 0,
                this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintWidth_min')) || 0
            );
            const maxA = this.helper.parsePx(this.helper.getAttr(attr, 'maxWidth'));
            const maxC = this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintWidth_max'));
            let out = val;
            if (out < minW) out = minW;
            if (maxA > 0 && out > maxA) out = maxA;
            if (maxC > 0 && out > maxC) out = maxC;
            return out;
        };
        const clampH = (val) => {
            const minH = Math.max(
                this.helper.parsePx(this.helper.getAttr(attr, 'minHeight')) || 0,
                this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintHeight_min')) || 0
            );
            const maxA = this.helper.parsePx(this.helper.getAttr(attr, 'maxHeight'));
            const maxC = this.helper.parsePx(this.helper.getAttr(attr, 'layout_constraintHeight_max'));
            let out = val;
            if (out < minH) out = minH;
            if (maxA > 0 && out > maxA) out = maxA;
            if (maxC > 0 && out > maxC) out = maxC;
            return out;
        };

        if (isW0 && isH0) {
            if (state.inHorizontalChain && state.w > 0) {
                state.h = clampH(state.w / ratio);
                return;
            }
            if (state.inVerticalChain && state.h > 0) {
                state.w = clampW(state.h * ratio);
                return;
            }
            if (hasWPercent && !hasHPercent && state.w > 0) {
                state.h = clampH(state.w / ratio);
                return;
            }
            if (hasHPercent && !hasWPercent && state.h > 0) {
                state.w = clampW(state.h * ratio);
                return;
            }
            const hasVConstraints = (this.helper.getAttr(attr, 'layout_constraintTop_toTopOf') || this.helper.getAttr(attr, 'layout_constraintTop_toBottomOf')) &&
                                    (this.helper.getAttr(attr, 'layout_constraintBottom_toBottomOf') || this.helper.getAttr(attr, 'layout_constraintBottom_toTopOf'));

            if (side === 'H') {
                state.w = clampW(state.boundW);
                state.h = clampH(state.w / ratio);
            } else if (side === 'W') {
                state.h = clampH(state.boundH);
                state.w = clampW(state.h * ratio);
            } else {
                const availableW = state.boundW || 0;
                const availableH = state.boundH || 0;

                if (availableW > 0 && (!hasVConstraints || availableH <= 0)) {
                    state.w = clampW(availableW);
                    state.h = clampH(state.w / ratio);
                } else if (availableH > 0) {
                    if (availableW / availableH > ratio) {
                        state.h = clampH(availableH);
                        state.w = clampW(state.h * ratio);
                    } else {
                        state.w = clampW(availableW);
                        state.h = clampH(state.w / ratio);
                    }
                    const hBias = parseFloat(this.helper.getAttr(attr, 'layout_constraintHorizontal_bias') || '0.5');
                    const vBias = parseFloat(this.helper.getAttr(attr, 'layout_constraintVertical_bias') || '0.5');
                    if (state._ratioBaseX === undefined) state._ratioBaseX = state.x;
                    if (state._ratioBaseY === undefined) state._ratioBaseY = state.y;
                    state.x = state._ratioBaseX + (availableW - state.w) * (this.isRTL ? (1 - hBias) : hBias);
                    state.y = state._ratioBaseY + (availableH - state.h) * vBias;
                }
            }
        } else if (isW0 && state.h > 0) {
            state.w = clampW(state.h * ratio);
        } else if (isH0 && state.w > 0) {
            state.h = clampH(state.w / ratio);
        }
    }
}