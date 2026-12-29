import { LogManager } from '../../core/LogManager.js'; // 🔥 Added Logger

export class ChainSolver {
    constructor(solver) {
        this.solver = solver;
        this.helper = solver.helper;
        this.TAG = 'ChainSolver';
    }

    detectChains(children) {
        const processedH = new Set();
        const processedV = new Set();
        let chainCount = 0;

        children.forEach(node => {
            const id = this.helper.getId(node);
            if (!id) return;

            if (!processedH.has(id)) {
                if (this.detectChain(id, children, 'horizontal', processedH)) chainCount++;
            }
            if (!processedV.has(id)) {
                if (this.detectChain(id, children, 'vertical', processedV)) chainCount++;
            }
        });

        if (chainCount > 0) {
            LogManager.d(this.TAG, `Detected ${chainCount} chains in layout.`);
        }
    }

    detectChain(headId, children, orientation, processedSet) {
        const members = this.collectChainMembers(headId, children, orientation);
        if (members.length < 2) return false;

        const headNode = members[0].node;
        const tailNode = members[members.length - 1].node;
        const headAttr = headNode.attributes;
        const tailAttr = tailNode.attributes;

        let headHasAnchor, tailHasAnchor;

        if (orientation === 'horizontal') {
            headHasAnchor =
                this.helper.getAttr(headAttr, 'layout_constraintStart_toStartOf') ||
                this.helper.getAttr(headAttr, 'layout_constraintStart_toEndOf') ||
                this.helper.getAttr(headAttr, 'layout_constraintLeft_toLeftOf');

            tailHasAnchor =
                this.helper.getAttr(tailAttr, 'layout_constraintEnd_toEndOf') ||
                this.helper.getAttr(tailAttr, 'layout_constraintEnd_toStartOf') ||
                this.helper.getAttr(tailAttr, 'layout_constraintRight_toRightOf');
        } else {
            headHasAnchor =
                this.helper.getAttr(headAttr, 'layout_constraintTop_toTopOf') ||
                this.helper.getAttr(headAttr, 'layout_constraintTop_toBottomOf');

            tailHasAnchor =
                this.helper.getAttr(tailAttr, 'layout_constraintBottom_toBottomOf') ||
                this.helper.getAttr(tailAttr, 'layout_constraintBottom_toTopOf');
        }

        if (headHasAnchor && tailHasAnchor) {
            const styleAttr = orientation === 'horizontal' ? 'layout_constraintHorizontal_chainStyle' : 'layout_constraintVertical_chainStyle';
            const biasAttr = orientation === 'horizontal' ? 'layout_constraintHorizontal_bias' : 'layout_constraintVertical_bias';

            const style = this.helper.getAttr(headAttr, styleAttr) || 'spread';
            const bias = parseFloat(this.helper.getAttr(headAttr, biasAttr) || '0.5');

            LogManager.i(this.TAG, `[${orientation.toUpperCase()} CHAIN] Head: ${headId}, Members: ${members.length}, Style: ${style}, Bias: ${bias}`);

            members.forEach(m => {
                const state = this.solver.nodeMap.get(m.id);
                if (orientation === 'horizontal') state.inHorizontalChain = true;
                else state.inVerticalChain = true;
                processedSet.add(m.id);
            });

            const headState = this.solver.nodeMap.get(members[0].id);
            if (orientation === 'horizontal') {
                headState.horizontalChain = { members, style, bias };
            } else {
                headState.verticalChain = { members, style, bias };
            }
            return true;
        } else {
            LogManager.w(this.TAG, `Broken ${orientation} chain detected starting at ${headId}. Missing anchors on Head or Tail.`);
            return false;
        }
    }

    collectChainMembers(headId, children, orientation) {
        const members = [];
        let currentId = headId;
        const visited = new Set();
        const isHorizontal = orientation === 'horizontal';

        while (currentId && !visited.has(currentId)) {
            visited.add(currentId);
            const node = children.find(c => this.helper.getId(c) === currentId);
            if (!node) break;

            const state = this.solver.nodeMap.get(currentId);
            members.push({ id: currentId, node, state });

            let next = null;
            let nextIdAttr;

            if (isHorizontal) {
                nextIdAttr = this.helper.getAttr(node.attributes, 'layout_constraintEnd_toStartOf') ||
                             this.helper.getAttr(node.attributes, 'layout_constraintRight_toLeftOf');
            } else {
                nextIdAttr = this.helper.getAttr(node.attributes, 'layout_constraintBottom_toTopOf');
            }

            if (nextIdAttr) {
                const potentialNextId = nextIdAttr.replace(/@\+?id\//, '');
                const nextNode = children.find(c => this.helper.getId(c) === potentialNextId);

                if (nextNode) {
                    let prevIdAttr;
                    if (isHorizontal) {
                        prevIdAttr = this.helper.getAttr(nextNode.attributes, 'layout_constraintStart_toEndOf') ||
                                     this.helper.getAttr(nextNode.attributes, 'layout_constraintLeft_toRightOf');
                    } else {
                        prevIdAttr = this.helper.getAttr(nextNode.attributes, 'layout_constraintTop_toBottomOf');
                    }

                    if (prevIdAttr && prevIdAttr.includes(currentId)) {
                        next = potentialNextId;
                    } else {
                         LogManager.w(this.TAG, `Chain Broken: ${currentId} points to ${potentialNextId}, but ${potentialNextId} does not point back.`);
                    }
                }
            }
            currentId = next;
        }
        return members;
    }

    solveChainHorizontal(headState) {
        if (!headState.horizontalChain) return;
        const { members, style, bias } = headState.horizontalChain;
        this.distributeChain(members, style, bias, 'horizontal');
    }

    solveChainVertical(headState) {
        if (!headState.verticalChain) return;
        const { members, style, bias } = headState.verticalChain;
        this.distributeChain(members, style, bias, 'vertical');
    }

    distributeChain(members, style, bias, orientation) {
        const isHorizontal = orientation === 'horizontal';
        const orderedMembers = (isHorizontal && this.solver.isRTL) ? [...members].reverse() : members;
        const indexedVisible = [];
        orderedMembers.forEach((m, origIdx) => {
            if (this.helper.getAttr(m.node.attributes, 'visibility') !== 'gone') {
                indexedVisible.push({ ...m, origIdx });
            }
        });

        if (indexedVisible.length === 0) {
             LogManager.v(this.TAG, `Skipping ${orientation} chain (all members GONE).`);
             return;
        }

        const visibleMembers = indexedVisible;
        if (isHorizontal && this.solver.isRTL) {
            bias = 1.0 - bias;
            LogManager.v(this.TAG, `RTL Mode active: Reversed horizontal chain order.`);
        }

        const headNode = members[0].node;
        const tailNode = members[members.length - 1].node;

        // 1. Anchor Calculation
        let startAnchor = 0;
        let endAnchor = isHorizontal ? this.solver.parentW : this.solver.parentH;

        if (isHorizontal) {
            const startToStart = this.helper.getAttr(headNode.attributes, 'layout_constraintStart_toStartOf') || this.helper.getAttr(headNode.attributes, 'layout_constraintLeft_toLeftOf');
            const startToEnd = this.helper.getAttr(headNode.attributes, 'layout_constraintStart_toEndOf') || this.helper.getAttr(headNode.attributes, 'layout_constraintLeft_toRightOf');
            
            if (startToStart) {
                const t = startToStart.replace(/@\+?id\//, '').trim();
                startAnchor = (t === 'parent') ? this.solver.padding.left : this.solver.getPos(t, 'left');
            } else if (startToEnd) {
                const t = startToEnd.replace(/@\+?id\//, '').trim();
                startAnchor = this.solver.getPos(t, 'right');
            }

            const endToEnd = this.helper.getAttr(tailNode.attributes, 'layout_constraintEnd_toEndOf') || this.helper.getAttr(tailNode.attributes, 'layout_constraintRight_toRightOf');
            const endToStart = this.helper.getAttr(tailNode.attributes, 'layout_constraintEnd_toStartOf') || this.helper.getAttr(tailNode.attributes, 'layout_constraintRight_toLeftOf');
            
            if (endToEnd) {
                const t = endToEnd.replace(/@\+?id\//, '').trim();
                endAnchor = (t === 'parent') ? (this.solver.parentW - this.solver.padding.right) : this.solver.getPos(t, 'right');
            } else if (endToStart) {
                const t = endToStart.replace(/@\+?id\//, '').trim();
                endAnchor = this.solver.getPos(t, 'left');
            }
        } else {
            const topToTop = this.helper.getAttr(headNode.attributes, 'layout_constraintTop_toTopOf');
            const topToBottom = this.helper.getAttr(headNode.attributes, 'layout_constraintTop_toBottomOf');
            
            if (topToTop) {
                const t = topToTop.replace(/@\+?id\//, '');
                startAnchor = (t === 'parent') ? this.solver.padding.top : this.solver.getPos(t, 'top');
            } else if (topToBottom) {
                const t = topToBottom.replace(/@\+?id\//, '');
                startAnchor = this.solver.getPos(t, 'bottom');
            }

            const bottomToBottom = this.helper.getAttr(tailNode.attributes, 'layout_constraintBottom_toBottomOf');
            const bottomToTop = this.helper.getAttr(tailNode.attributes, 'layout_constraintBottom_toTopOf');
            
            if (bottomToBottom) {
                const t = bottomToBottom.replace(/@\+?id\//, '');
                endAnchor = (t === 'parent') ? (this.solver.parentH - this.solver.padding.bottom) : this.solver.getPos(t, 'bottom');
            } else if (bottomToTop) {
                const t = bottomToTop.replace(/@\+?id\//, '');
                endAnchor = this.solver.getPos(t, 'top');
            }
        }

        const startSide = isHorizontal ? 'layout_marginStart' : 'layout_marginTop';
        const endSide = isHorizontal ? 'layout_marginEnd' : 'layout_marginBottom';
        const goneStartSide = isHorizontal ? 'layout_goneMarginStart' : 'layout_goneMarginTop';
        const goneEndSide = isHorizontal ? 'layout_goneMarginEnd' : 'layout_goneMarginBottom';

        const getEdgeMargin = (nodeAttr, side) => {
            const mAll = this.helper.getAttr(nodeAttr, 'layout_margin');
            const mAxis = this.helper.getAttr(nodeAttr, isHorizontal ? 'layout_marginHorizontal' : 'layout_marginVertical');
            const primary = this.helper.getAttr(nodeAttr, side);
            const fallback = isHorizontal
                ? this.helper.getAttr(nodeAttr, side === 'layout_marginStart' ? 'layout_marginLeft' : 'layout_marginRight')
                : null;
            return this.helper.parsePx(primary || fallback || mAxis || mAll) || 0;
        };

        const getGoneEdgeMargin = (nodeAttr, side) => {
            const primary = this.helper.getAttr(nodeAttr, side);
            const fallback = isHorizontal
                ? this.helper.getAttr(nodeAttr, side === 'layout_goneMarginStart' ? 'layout_goneMarginLeft' : 'layout_goneMarginRight')
                : null;
            const raw = primary ?? fallback;
            return raw !== undefined && raw !== null ? (this.helper.parsePx(raw) || 0) : 0;
        };

        // Check if visible member i has GONE sibling(s) directly before or after it
        const getLeadingGap = (i) => {
            const m = visibleMembers[i];
            const prevOrig = i > 0 ? visibleMembers[i - 1].origIdx : -1;
            const separatedByGone = (m.origIdx - prevOrig) > 1;
            if (i === 0) return separatedByGone ? getGoneEdgeMargin(m.node.attributes, goneStartSide) : 0;
            return separatedByGone
                ? getGoneEdgeMargin(m.node.attributes, goneStartSide)
                : getEdgeMargin(m.node.attributes, startSide);
        };
        const getTrailingGap = (i) => {
            const m = visibleMembers[i];
            const nextOrig = i < visibleMembers.length - 1 ? visibleMembers[i + 1].origIdx : orderedMembers.length;
            const separatedByGone = (nextOrig - m.origIdx) > 1;
            if (i === visibleMembers.length - 1) return separatedByGone ? getGoneEdgeMargin(m.node.attributes, goneEndSide) : 0;
            return separatedByGone
                ? getGoneEdgeMargin(m.node.attributes, goneEndSide)
                : getEdgeMargin(m.node.attributes, endSide);
        };

        // Apply Head/Tail Margins only for visible head/tail (gone sibling uses goneMargin via getLeadingGap/getTrailingGap)
        const firstVisible = visibleMembers[0];
        const lastVisible = visibleMembers[visibleMembers.length - 1];
        const headMargin = firstVisible.node === headNode ? getEdgeMargin(headNode.attributes, startSide) : 0;
        const tailMargin = lastVisible.node === tailNode ? getEdgeMargin(tailNode.attributes, endSide) : 0;
        
        startAnchor += headMargin;
        endAnchor -= tailMargin;

        LogManager.v(this.TAG, `Chain Bounds: Start=${startAnchor}, End=${endAnchor}, Available=${endAnchor - startAnchor}`);

        const readMinMax = (nodeAttr) => {
            const minA = this.helper.parsePx(this.helper.getAttr(nodeAttr, isHorizontal ? 'minWidth' : 'minHeight')) || 0;
            const minC = this.helper.parsePx(this.helper.getAttr(nodeAttr, isHorizontal ? 'layout_constraintWidth_min' : 'layout_constraintHeight_min')) || 0;
            const maxA = this.helper.parsePx(this.helper.getAttr(nodeAttr, isHorizontal ? 'maxWidth' : 'maxHeight'));
            const maxC = this.helper.parsePx(this.helper.getAttr(nodeAttr, isHorizontal ? 'layout_constraintWidth_max' : 'layout_constraintHeight_max'));
            let maxVal = Infinity;
            if (maxA > 0) maxVal = Math.min(maxVal, maxA);
            if (maxC > 0) maxVal = Math.min(maxVal, maxC);
            const minVal = Math.max(0, minA, minC);
            return { min: minVal, max: Math.max(minVal, maxVal) };
        };

        let totalFixedSize = 0;
        let weightedMembers = [];
        let totalWeight = 0;
        let useWeights = false;

        // 2. Size Calculation Loop
        visibleMembers.forEach((m, i) => {
            const m1 = getLeadingGap(i);
            const m2 = getTrailingGap(i);

            const sizeAttr = this.helper.getAttr(m.node.attributes, isHorizontal ? 'layout_width' : 'layout_height');
            
            // Check for match_constraint (0dp)
            if (sizeAttr === '0dp' || sizeAttr === 'match_constraint') {
                const { min, max } = readMinMax(m.node.attributes);
                m._chainMin = min;
                m._chainMax = max;
                weightedMembers.push(m);
                totalFixedSize += m1 + m2;

                // 🔥 Check for weight attribute
                const weightAttr = isHorizontal ? 'layout_constraintHorizontal_weight' : 'layout_constraintVertical_weight';
                const weight = parseFloat(this.helper.getAttr(m.node.attributes, weightAttr) || '0');
                
                m.weight = weight > 0 ? weight : 0;
                if (m.weight > 0) {
                    totalWeight += m.weight;
                    useWeights = true;
                }
            } else {
                const currentSize = isHorizontal ? m.state.w : m.state.h;
                totalFixedSize += currentSize + m1 + m2;
            }
        });

        const availableSpace = endAnchor - startAnchor;
        const remainingSpace = availableSpace - totalFixedSize;

        if (remainingSpace < 0) {
            LogManager.w(this.TAG, `[Overflow] Chain exceeds available space by ${Math.abs(remainingSpace)}px. Clipping may occur.`);
        }

        // 3. Apply Sizes with Android water-filling min/max redistribution
        let leftoverSpace = Math.max(0, remainingSpace);
        if (weightedMembers.length > 0) {
            const spaceToDistribute = Math.max(0, remainingSpace);
            const useWeightedMode = useWeights && totalWeight > 0;
            const locked = new Set();
            let freeSpace = spaceToDistribute;

            // Assign base weight for equal-spread 0dp chains (or keep 0 for unweighted members in a weighted chain)
            const effWeight = (m) => (useWeightedMode ? m.weight : 1);
            const sumEffWeight = weightedMembers.reduce((sum, m) => sum + effWeight(m), 0);

            // AndroidX Simplex priority: when a min constraint forces unit u_min > space/sumWeight
            // and another sibling has a finite max cap, keep unconstrained siblings at their exact
            // weight ratio (u_min * weight) and let max-capped siblings absorb the deficit down toward min.
            let simplexSolved = false;
            if (useWeightedMode && sumEffWeight > 0) {
                const baseUnit = spaceToDistribute / sumEffWeight;
                let maxRequiredUnit = 0;
                weightedMembers.forEach((m) => {
                    if (m.weight > 0 && m._chainMin > 0) {
                        const req = m._chainMin / m.weight;
                        if (req > maxRequiredUnit) maxRequiredUnit = req;
                    }
                });

                const hasMaxCapped = weightedMembers.some(
                    (m) => m.weight > 0 && Number.isFinite(m._chainMax) && m._chainMax < maxRequiredUnit * m.weight - 0.001
                );

                if (maxRequiredUnit > baseUnit + 0.001 && hasMaxCapped) {
                    const tentative = new Map();
                    const capped = [];
                    let totalTentative = 0;
                    weightedMembers.forEach((m) => {
                        const ideal = maxRequiredUnit * m.weight;
                        if (Number.isFinite(m._chainMax) && ideal > m._chainMax) {
                            tentative.set(m, m._chainMax);
                            capped.push(m);
                            totalTentative += m._chainMax;
                        } else {
                            const val = Math.max(m._chainMin, ideal);
                            tentative.set(m, val);
                            totalTentative += val;
                        }
                    });
                    const deficit = totalTentative - spaceToDistribute;
                    const maxAbsorb = capped.reduce((s, m) => s + Math.max(0, (tentative.get(m) || 0) - m._chainMin), 0);
                    if (deficit > 0 && maxAbsorb >= deficit - 0.001) {
                        let remainingDeficit = deficit;
                        capped.forEach((m, idx) => {
                            const cur = tentative.get(m) || 0;
                            const room = Math.max(0, cur - m._chainMin);
                            const cut = (idx === capped.length - 1)
                                ? Math.min(room, remainingDeficit)
                                : Math.min(room, maxAbsorb > 0 ? deficit * (room / maxAbsorb) : 0);
                            tentative.set(m, cur - cut);
                            remainingDeficit -= cut;
                        });
                        weightedMembers.forEach((m) => {
                            m._chainSize = Math.max(0, tentative.get(m) ?? 0);
                        });
                        simplexSolved = true;
                    }
                }
            }

            if (!simplexSolved) {
                for (let iter = 0; iter < weightedMembers.length + 1; iter++) {
                    const unlocked = weightedMembers.filter((m) => !locked.has(m));
                    if (unlocked.length === 0) break;

                    const freeWeight = unlocked.reduce((sum, m) => sum + effWeight(m), 0);
                    if (freeWeight <= 0) {
                        unlocked.forEach((m) => {
                            const sz = Math.min(m._chainMax, Math.max(m._chainMin, 0));
                            m._chainSize = sz;
                            locked.add(m);
                            freeSpace -= sz;
                        });
                        break;
                    }

                    const minViolators = [];
                    const maxViolators = [];
                    const clampedTentative = new Map();

                    unlocked.forEach((m) => {
                        const share = Math.max(0, freeSpace) * (effWeight(m) / freeWeight);
                        if (share < m._chainMin - 0.001) {
                            minViolators.push(m);
                        } else if (share > m._chainMax + 0.001) {
                            maxViolators.push(m);
                        } else {
                            clampedTentative.set(m, share);
                        }
                    });

                    if (minViolators.length === 0 && maxViolators.length === 0) {
                        unlocked.forEach((m) => {
                            const sz = clampedTentative.get(m) ?? 0;
                            m._chainSize = sz;
                            locked.add(m);
                            freeSpace -= sz;
                        });
                        break;
                    }

                    minViolators.forEach((m) => {
                        m._chainSize = m._chainMin;
                        locked.add(m);
                        freeSpace -= m._chainMin;
                    });
                    maxViolators.forEach((m) => {
                        m._chainSize = m._chainMax;
                        locked.add(m);
                        freeSpace -= m._chainMax;
                    });
                }
            }

            let allocatedTotal = 0;
            weightedMembers.forEach((m) => {
                const finalSz = Math.max(0, m._chainSize ?? 0);
                if (isHorizontal) m.state.w = finalSz;
                else m.state.h = finalSz;
                allocatedTotal += finalSz;
            });
            leftoverSpace = Math.max(0, spaceToDistribute - allocatedTotal);
        }

        // 4. Positioning Logic (also distributes leftover gap if all 0dp members clamped at maxWidth/maxHeight)
        let currentPos = startAnchor;
        let gap = 0;
        const shouldDistributeGaps = weightedMembers.length === 0 || leftoverSpace > 0.5;

        if (shouldDistributeGaps) {
            const spaceForGaps = Math.max(0, weightedMembers.length === 0 ? remainingSpace : leftoverSpace);
            if (style === 'spread') {
                gap = spaceForGaps / (visibleMembers.length + 1);
                currentPos += gap;
            } else if (style === 'spread_inside') {
                if (visibleMembers.length > 1) {
                    gap = spaceForGaps / (visibleMembers.length - 1);
                } else {
                    gap = 0;
                    currentPos += spaceForGaps * bias;
                }
            } else if (style === 'packed') {
                gap = 0;
                currentPos += spaceForGaps * bias;
            }
        }

        // 5. Apply Final Positions with flush edge rounding
        visibleMembers.forEach((m, i) => {
            currentPos += getLeadingGap(i);

            const size = isHorizontal ? m.state.w : m.state.h;
            const snappedStart = Math.round(currentPos);
            const snappedEnd = Math.round(currentPos + size);
            const snappedSize = Math.max(0, snappedEnd - snappedStart);

            if (isHorizontal) {
                m.state.x = snappedStart;
                if (weightedMembers.includes(m)) m.state.w = snappedSize;
                m.state.alignment = 'start';
                m.state.solvedX = true;
            } else {
                m.state.y = snappedStart;
                if (weightedMembers.includes(m)) m.state.h = snappedSize;
                m.state.solvedY = true;
            }

            currentPos += size;
            currentPos += getTrailingGap(i);

            if (shouldDistributeGaps) {
                if (style === 'spread') currentPos += gap;
                else if (style === 'spread_inside' && i < visibleMembers.length - 1) currentPos += gap;
            }
        });
    }
}