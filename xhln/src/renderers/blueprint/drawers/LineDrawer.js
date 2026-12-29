/**
 * LineDrawer.js - V5.1
 * - Smart symmetric lane offsets:
 *     * 1 constraint / chain on a pair -> DEAD CENTER (offset = 0)
 *     * 2 bidirectional chains / parallel links -> symmetrically centered (±4.5px)
 *     * 3+ links -> evenly fanned around 0
 * - Perfectly centered Shadow-DOM-safe chain links (no off-center 24x24 symbol bug!)
 * - Flexible modern mind-map / Android Studio smooth Bézier curves for diagonal constraints
 * - Nested parent bounds measurement (anchors to actual ConstraintLayout parent)
 */

import { PathGenerator } from '../utils/PathGenerator.js';
import { GeometryHelper } from '../utils/GeometryHelper.js';
import { ColorHelper } from '../utils/ColorHelper.js';

const LANE_GAP_PX = 9;

export class LineDrawer {
    constructor(svgManager) {
        this.svgManager = svgManager;
        this.pathGen = new PathGenerator();
        this.geometry = new GeometryHelper();
        this.colors = new ColorHelper();

        this.config = {
            SPRING_MIN_LENGTH: 24,
            DETOUR_MIN_LENGTH: 28,
            DETOUR_OFFSET: 28,
            CHAIN_LINK_STEP: 14,
            LANE_GAP: LANE_GAP_PX,
        };

        this.constraintData = null;
        this._laneMap = new Map();
        this._liveBias = null;
    }

    setLiveBias(liveBias) {
        this._liveBias = liveBias && liveBias.id ? liveBias : null;
    }

    /**
     * Precompute symmetric perpendicular lane offsets per unordered physical edge pair.
     * Guarantees:
     *  - Single constraint/chain on an edge pair -> offset 0 (EXACT CENTER!)
     *  - Opposite edges of same widget (e.g. centered startToStart=parent + endToEnd=parent) -> BOTH 0!
     *  - Dual opposing chains sharing the same gap (A.endToStart=B & B.startToEnd=A) -> -4.5px / +4.5px symmetrically
     */
    prepareLanes(constraintData, selectedId = null) {
        this._laneMap.clear();
        if (!constraintData) return;

        const groups = new Map();
        const addEdge = (srcId, attr, axis, edgeKey, srcEdge, tgtEdge) => {
            if (!attr) return;
            const tgtId = this._extractId(attr);
            if (!tgtId) return;
            if (selectedId && srcId !== selectedId && tgtId !== selectedId) return;

            const p1 = `${srcId}:${srcEdge}`;
            // Scope virtual 'parent' to source node so unrelated siblings anchored to parent stay centered
            const p2 = tgtId === 'parent' ? `parent#${srcId}:${tgtEdge}` : `${tgtId}:${tgtEdge}`;
            const [a, b] = p1 < p2 ? [p1, p2] : [p2, p1];
            const groupKey = `${axis}|${a}|${b}`;
            const lineKey = `${axis}|${srcId}|${edgeKey}|${tgtId}`;

            if (!groups.has(groupKey)) groups.set(groupKey, []);
            const arr = groups.get(groupKey);
            if (!arr.includes(lineKey)) arr.push(lineKey);
        };

        constraintData.forEach((c) => {
            if (c.isGuideline || c.isBarrier) return;
            if ((c.isGone || c.isHelper) && c.id !== selectedId) return;
            addEdge(c.id, c.startToStart, 'h', 'startToStart', 'left', 'left');
            addEdge(c.id, c.startToEnd, 'h', 'startToEnd', 'left', 'right');
            addEdge(c.id, c.endToStart, 'h', 'endToStart', 'right', 'left');
            addEdge(c.id, c.endToEnd, 'h', 'endToEnd', 'right', 'right');
            addEdge(c.id, c.topToTop, 'v', 'topToTop', 'top', 'top');
            addEdge(c.id, c.topToBottom, 'v', 'topToBottom', 'top', 'bottom');
            addEdge(c.id, c.bottomToTop, 'v', 'bottomToTop', 'bottom', 'top');
            addEdge(c.id, c.bottomToBottom, 'v', 'bottomToBottom', 'bottom', 'bottom');
        });

        groups.forEach((keys) => {
            const count = keys.length;
            keys.forEach((k, idx) => {
                this._laneMap.set(k, PathGenerator.computeLaneOffset(idx, count, this.config.LANE_GAP));
            });
        });
    }

    _getLaneOffset(axis, srcId, edgeKey, tgtId) {
        const key = `${axis}|${srcId}|${edgeKey}|${tgtId}`;
        return this._laneMap.has(key) ? this._laneMap.get(key) : 0;
    }

    _getParentRect(element, root, scaleX, scaleY) {
        const p = element?.parentElement;
        if (p && p !== root && root.contains(p)) {
            return this.geometry.getRelativeRect(p, root, scaleX, scaleY);
        }
        return {
            left: 0,
            top: 0,
            right: root.offsetWidth,
            bottom: root.offsetHeight,
            width: root.offsetWidth,
            height: root.offsetHeight,
        };
    }

    _resolveTargetRect(attr, targetData, parentRect, root, scaleX, scaleY) {
        if (targetData && (targetData.isGone || targetData.isHelper)) {
            const x = parentRect.left + (Number(targetData.x) || 0);
            const y = parentRect.top + (Number(targetData.y) || 0);
            const w = Math.max(0, Number(targetData.w) || 0);
            const h = Math.max(0, Number(targetData.h) || 0);
            return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
        }
        const domRect = this.geometry.getTargetRect(attr, root, scaleX, scaleY);
        if (domRect) return domRect;
        if (targetData) {
            const x = parentRect.left + (Number(targetData.x) || 0);
            const y = parentRect.top + (Number(targetData.y) || 0);
            const w = Math.max(0, Number(targetData.w) || 0);
            const h = Math.max(0, Number(targetData.h) || 0);
            return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
        }
        return null;
    }

    draw(svg, constraint, rootElement, selectedId, scaleX = 1, scaleY = 1, elMap = null) {
        if (constraint.isGuideline || constraint.isBarrier) return;
        // Skip outgoing constraint arrows from hidden virtual helpers (Flow/Group) and GONE views unless explicitly selected
        if ((constraint.isGone || constraint.isHelper) && constraint.id !== selectedId) return;

        const element = elMap ? elMap.get(constraint.id) : rootElement.querySelector(`[id="${constraint.id}"]`);
        if (!element) return;
        if (typeof element.closest === 'function' && !element.closest('.constraint-layout') && rootElement.querySelector?.('.constraint-layout')) {
            return;
        }

        const parentRect = this._getParentRect(element, rootElement, scaleX, scaleY);
        const isHiddenEl = element.style?.display === 'none' || constraint.isGone || constraint.isHelper;
        const rect = isHiddenEl
            ? {
                left: parentRect.left + (Number(constraint.x) || 0),
                top: parentRect.top + (Number(constraint.y) || 0),
                right: parentRect.left + (Number(constraint.x) || 0) + Math.max(0, Number(constraint.w) || 0),
                bottom: parentRect.top + (Number(constraint.y) || 0) + Math.max(0, Number(constraint.h) || 0),
                width: Math.max(0, Number(constraint.w) || 0),
                height: Math.max(0, Number(constraint.h) || 0),
            }
            : this.geometry.getRelativeRect(element, rootElement, scaleX, scaleY);

        let opacity = 1.0;
        if (selectedId) {
            const circleTargetId = constraint.circleTo ? this._extractId(constraint.circleTo) : null;
            const touchesSelected = constraint.id === selectedId || circleTargetId === selectedId || this._referencesId(constraint, selectedId);
            opacity = touchesSelected ? 1.0 : 0.16;
        }

        if (constraint.circleTo) {
            this.drawCircular(svg, constraint, rect, parentRect, rootElement, selectedId, opacity, scaleX, scaleY);
        } else {
            this.drawHorizontal(svg, constraint, rect, parentRect, rootElement, selectedId, opacity, scaleX, scaleY);
            this.drawVertical(svg, constraint, rect, parentRect, rootElement, selectedId, opacity, scaleX, scaleY);
        }
    }

    _referencesId(c, id) {
        return [
            c.startToStart, c.startToEnd, c.endToStart, c.endToEnd,
            c.topToTop, c.topToBottom, c.bottomToTop, c.bottomToBottom,
            c.baselineToBaseline,
        ].some((val) => this._extractId(val) === id);
    }

    drawHorizontal(svg, c, rect, parentRect, root, selectedId, opacity, scaleX, scaleY) {
        const centerY = rect.top + rect.height / 2;
        const hasStart = Boolean(c.startToStart || c.startToEnd);
        const hasEnd = Boolean(c.endToStart || c.endToEnd);

        let isAlignment = false;
        if (c.startToStart && c.endToEnd) {
            const t1 = this._extractId(c.startToStart);
            const t2 = this._extractId(c.endToEnd);
            if (t1 === t2 && t1 !== 'parent') isAlignment = true;
        }

        const isMatchConstraint = (c.widthMode === '0dp' || c.widthMode === 'match_constraint');
        const useSpring = hasStart && hasEnd && !isMatchConstraint && !c.inHorizontalChain && !isAlignment;
        const type = c.inHorizontalChain ? 'chain' : (useSpring ? 'spring' : 'straight');

        const processConstraint = (attr, edgeKey, sourceEdge, targetEdge) => {
            if (!attr) return;
            const targetId = this._extractId(attr);
            if (selectedId && c.id !== selectedId && targetId !== selectedId) return;

            const laneOffset = this._getLaneOffset('h', c.id, edgeKey, targetId);
            const y1 = centerY + laneOffset;
            let anchorX, targetY;

            if (targetId === 'parent') {
                anchorX = (targetEdge === 'right') ? parentRect.right : parentRect.left;
                targetY = y1;
            } else {
                const targetData = this._getConstraintData(targetId);
                if (targetData && (targetData.isGuideline || targetData.isBarrier)) {
                    const guideX = (targetData.isGuideline && targetData.guideX !== null) ? targetData.guideX : targetData.x;
                    anchorX = parentRect.left + guideX;
                    targetY = y1;
                } else {
                    const targetRect = this._resolveTargetRect(attr, targetData, parentRect, root, scaleX, scaleY);
                    if (!targetRect) return;
                    anchorX = (targetEdge === 'right') ? targetRect.right : targetRect.left;
                    targetY = (targetRect.top + targetRect.height / 2) + laneOffset;
                }
            }

            const startX = (sourceEdge === 'right') ? rect.right : rect.left;
            this._drawConstraintLine(svg, startX, y1, anchorX, targetY, type, c.id, targetId, opacity, 'horizontal', sourceEdge, selectedId);
        };

        if (c.startToStart) processConstraint(c.startToStart, 'startToStart', 'left', 'left');
        if (c.startToEnd) processConstraint(c.startToEnd, 'startToEnd', 'left', 'right');
        if (c.endToStart) processConstraint(c.endToStart, 'endToStart', 'right', 'left');
        if (c.endToEnd) processConstraint(c.endToEnd, 'endToEnd', 'right', 'right');

        const liveH = this._liveBias && this._liveBias.id === c.id && Number.isFinite(this._liveBias.hBias)
            ? this._liveBias.hBias : null;
        const hBias = liveH !== null ? liveH : c.horizontalBias;
        if (useSpring && (liveH !== null || (c.horizontalBias !== 0.5 && c.id === selectedId))) {
            const biasX = rect.left + rect.width * hBias;
            this._drawBiasText(svg, biasX, rect.top - 15, hBias);
        }
    }

    drawVertical(svg, c, rect, parentRect, root, selectedId, opacity, scaleX, scaleY) {
        const centerX = rect.left + rect.width / 2;
        const hasTop = Boolean(c.topToTop || c.topToBottom);
        const hasBottom = Boolean(c.bottomToTop || c.bottomToBottom);

        let isAlignment = false;
        if (c.topToTop && c.bottomToBottom) {
            const t1 = this._extractId(c.topToTop);
            const t2 = this._extractId(c.bottomToBottom);
            if (t1 === t2 && t1 !== 'parent') isAlignment = true;
        }

        const isMatchConstraint = (c.heightMode === '0dp' || c.heightMode === 'match_constraint');
        const useSpring = hasTop && hasBottom && !isMatchConstraint && !c.inVerticalChain && !isAlignment;
        const type = c.inVerticalChain ? 'chain' : (useSpring ? 'spring' : 'straight');

        const processConstraint = (attr, edgeKey, sourceEdge, targetEdge) => {
            if (!attr) return;
            const targetId = this._extractId(attr);
            if (selectedId && c.id !== selectedId && targetId !== selectedId) return;

            const laneOffset = this._getLaneOffset('v', c.id, edgeKey, targetId);
            const x1 = centerX + laneOffset;
            let anchorY, targetX;

            if (targetId === 'parent') {
                anchorY = (targetEdge === 'bottom') ? parentRect.bottom : parentRect.top;
                targetX = x1;
            } else {
                const targetData = this._getConstraintData(targetId);
                if (targetData && (targetData.isGuideline || targetData.isBarrier)) {
                    const guideY = (targetData.isGuideline && targetData.guideY !== null) ? targetData.guideY : targetData.y;
                    anchorY = parentRect.top + guideY;
                    targetX = x1;
                } else {
                    const targetRect = this._resolveTargetRect(attr, targetData, parentRect, root, scaleX, scaleY);
                    if (!targetRect) return;
                    anchorY = (targetEdge === 'bottom') ? targetRect.bottom : targetRect.top;
                    targetX = (targetRect.left + targetRect.width / 2) + laneOffset;
                }
            }

            const startY = (sourceEdge === 'bottom') ? rect.bottom : rect.top;
            this._drawConstraintLine(svg, x1, startY, targetX, anchorY, type, c.id, targetId, opacity, 'vertical', sourceEdge, selectedId);
        };

        if (c.topToTop) processConstraint(c.topToTop, 'topToTop', 'top', 'top');
        if (c.topToBottom) processConstraint(c.topToBottom, 'topToBottom', 'top', 'bottom');
        if (c.bottomToTop) processConstraint(c.bottomToTop, 'bottomToTop', 'bottom', 'top');
        if (c.bottomToBottom) processConstraint(c.bottomToBottom, 'bottomToBottom', 'bottom', 'bottom');

        if (c.baselineToBaseline) {
            const targetId = this._extractId(c.baselineToBaseline);
            const targetData = this._getConstraintData(targetId);
            const targetRect = this._resolveTargetRect(c.baselineToBaseline, targetData, parentRect, root, scaleX, scaleY);
            if (targetData && targetRect) {
                const sourceBaseY = rect.top + (c.baseline || 0);
                const targetBaseY = targetRect.top + (targetData.baseline || 0);
                const color = this.colors.getBaselineColor(c.id === selectedId);
                svg.appendChild(this.svgManager.createPath(
                    `M ${rect.left} ${sourceBaseY} L ${targetRect.left} ${targetBaseY}`,
                    color, '1.5', 'none', opacity
                ));
            }
        }

        const liveV = this._liveBias && this._liveBias.id === c.id && Number.isFinite(this._liveBias.vBias)
            ? this._liveBias.vBias : null;
        const vBias = liveV !== null ? liveV : c.verticalBias;
        if (useSpring && (liveV !== null || (c.verticalBias !== 0.5 && c.id === selectedId))) {
            const biasY = rect.top + rect.height * vBias;
            this._drawBiasText(svg, rect.right + 25, biasY, vBias);
        }
    }

    drawCircular(svg, c, rect, parentRect, root, selectedId, opacity, scaleX, scaleY) {
        const targetId = this._extractId(c.circleTo);
        const targetData = this._getConstraintData(targetId);
        const targetRect = targetId === 'parent'
            ? parentRect
            : this._resolveTargetRect(c.circleTo, targetData, parentRect, root, scaleX, scaleY);
        if (!targetRect) return;

        const sourceCx = rect.left + rect.width / 2;
        const sourceCy = rect.top + rect.height / 2;
        const targetCx = targetRect.left + targetRect.width / 2;
        const targetCy = targetRect.top + targetRect.height / 2;
        const color = this.colors.getCircularColor(c.id === selectedId);

        svg.appendChild(this.svgManager.createPath(
            `M ${targetCx} ${targetCy} L ${sourceCx} ${sourceCy}`,
            color, '1.5', 'none', opacity
        ));
        svg.appendChild(this.svgManager.createCircle(targetCx, targetCy, 3, color, null, null, opacity));
        this._drawArrow(svg, sourceCx, sourceCy, targetCx, targetCy, color, opacity);
    }

    _drawConstraintLine(svg, x1, y1, x2, y2, type, sourceId, targetId, opacity, orientation, sourceEdge, selectedId) {
        const isSelected = (sourceId === selectedId || targetId === selectedId);
        const finalOpacity = isSelected ? 1.0 : opacity;
        const color = this.colors.getConstraintColor(sourceId === selectedId);

        const length = this.geometry.getDistance(x1, y1, x2, y2);
        if (length < 2) return;

        if (type === 'chain') {
            this._drawChainConnection(svg, x1, y1, x2, y2, color, finalOpacity);
            return;
        }

        const dx = Math.abs(x2 - x1);
        const dy = Math.abs(y2 - y1);
        const isSameAxis = (orientation === 'vertical' && dy < 10) ||
                           (orientation === 'horizontal' && dx < 10);
        const shouldUseDetour = isSameAxis && length > this.config.DETOUR_MIN_LENGTH;
        const shouldUseCurve = (type === 'straight' && !shouldUseDetour && dx > 6 && dy > 6);

        const arrowAngle = this._calculateArrowAngle(x1, y1, x2, y2, sourceEdge, orientation, shouldUseDetour, shouldUseCurve);
        this._drawArrowWithAngle(svg, x2, y2, arrowAngle, color, finalOpacity);

        const arrowBackOff = 5;
        const endX = x2 - arrowBackOff * Math.cos(arrowAngle);
        const endY = y2 - arrowBackOff * Math.sin(arrowAngle);

        let d = '';
        if (type === 'spring' && length >= this.config.SPRING_MIN_LENGTH) {
            d = this.pathGen.spring(x1, y1, endX, endY);
        } else if (shouldUseDetour) {
            d = this._generateDetourPath(x1, y1, endX, endY, sourceEdge);
        } else if (shouldUseCurve) {
            d = this.pathGen.smoothCurve(x1, y1, endX, endY, orientation);
        } else {
            const gap = 2;
            const startX = x1 + gap * Math.cos(arrowAngle);
            const startY = y1 + gap * Math.sin(arrowAngle);
            d = `M ${startX} ${startY} L ${endX} ${endY}`;
        }

        svg.appendChild(this.svgManager.createPath(d, color, sourceId === selectedId ? '1.8' : '1.25', 'none', finalOpacity));
    }

    /**
     * Perfectly centered, Shadow-DOM-safe chain link connector.
     * Every link sits symmetrically on y=0 along the segment centerline (never shifted aside).
     */
    _drawChainConnection(svg, x1, y1, x2, y2, color, opacity) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const distance = Math.hypot(dx, dy);
        if (distance < 4) return;
        const angleDeg = Math.atan2(dy, dx) * 180 / Math.PI;

        const group = this.svgManager.createElement('g', {
            transform: `translate(${x1}, ${y1}) rotate(${angleDeg})`,
            opacity: opacity.toString(),
        });

        // Subtle centerline stem tying widget edges together seamlessly
        group.appendChild(this.svgManager.createElement('line', {
            x1: '0', y1: '0', x2: distance.toString(), y2: '0',
            stroke: color, 'stroke-width': '1', 'stroke-opacity': '0.5',
        }));

        const positions = PathGenerator.computeCenteredChainOffsets(distance, this.config.CHAIN_LINK_STEP);
        const linkW = 9;
        const linkH = 4.8;
        positions.forEach((cx) => {
            group.appendChild(this.svgManager.createElement('rect', {
                x: (cx - linkW / 2).toFixed(2),
                y: (-linkH / 2).toFixed(2),
                width: linkW.toString(),
                height: linkH.toString(),
                rx: (linkH / 2).toString(),
                fill: 'rgba(15, 23, 42, 0.55)',
                stroke: color,
                'stroke-width': '1.25',
            }));
        });

        // Anchor dots at both ends (dead-center on each edge!)
        group.appendChild(this.svgManager.createCircle(0, 0, 2, color, null, null, 1));
        group.appendChild(this.svgManager.createCircle(distance, 0, 2, color, null, null, 1));

        svg.appendChild(group);
    }

    _drawBiasText(svg, x, y, bias) {
        const percent = Math.round(bias * 100) + '%';
        const group = this.svgManager.createElement('g', { opacity: '0.92' });
        group.appendChild(this.svgManager.createElement('rect', {
            x: x - 14, y: y - 8,
            width: 28, height: 16,
            fill: '#000000',
            rx: 4,
            stroke: '#555',
            'stroke-width': '1',
        }));
        const text = this.svgManager.createElement('text', {
            x, y,
            fill: '#FFFFFF',
            'font-size': '10',
            'font-family': 'monospace',
            'text-anchor': 'middle',
            'alignment-baseline': 'middle',
            dy: '1',
        });
        text.textContent = percent;
        group.appendChild(text);
        svg.appendChild(group);
    }

    _calculateArrowAngle(x1, y1, x2, y2, sourceEdge, orientation, isDetour, isCurve) {
        if (isDetour) {
            if (sourceEdge === 'top') return Math.PI / 2;
            if (sourceEdge === 'bottom') return -Math.PI / 2;
            if (sourceEdge === 'left') return 0;
            if (sourceEdge === 'right') return Math.PI;
            return orientation === 'horizontal'
                ? (x2 > x1 ? 0 : Math.PI)
                : (y2 > y1 ? Math.PI / 2 : -Math.PI / 2);
        }
        // Smooth Bézier exits & arrives strictly along the primary axis
        if (isCurve) {
            return orientation === 'horizontal'
                ? (x2 >= x1 ? 0 : Math.PI)
                : (y2 >= y1 ? Math.PI / 2 : -Math.PI / 2);
        }
        return Math.atan2(y2 - y1, x2 - x1);
    }

    _generateDetourPath(x1, y1, x2, y2, edge) {
        const offset = this.config.DETOUR_OFFSET;
        const r = 6;
        if (edge === 'top') {
            const midY = Math.min(y1, y2) - offset;
            return `M ${x1} ${y1} L ${x1} ${midY + r} Q ${x1} ${midY} ${x1 + (x2 >= x1 ? r : -r)} ${midY} L ${x2 - (x2 >= x1 ? r : -r)} ${midY} Q ${x2} ${midY} ${x2} ${midY + r} L ${x2} ${y2}`;
        }
        if (edge === 'bottom') {
            const midY = Math.max(y1, y2) + offset;
            return `M ${x1} ${y1} L ${x1} ${midY - r} Q ${x1} ${midY} ${x1 + (x2 >= x1 ? r : -r)} ${midY} L ${x2 - (x2 >= x1 ? r : -r)} ${midY} Q ${x2} ${midY} ${x2} ${midY - r} L ${x2} ${y2}`;
        }
        if (edge === 'left') {
            const midX = Math.min(x1, x2) - offset;
            return `M ${x1} ${y1} L ${midX + r} ${y1} Q ${midX} ${y1} ${midX} ${y1 + (y2 >= y1 ? r : -r)} L ${midX} ${y2 - (y2 >= y1 ? r : -r)} Q ${midX} ${y2} ${midX + r} ${y2} L ${x2} ${y2}`;
        }
        if (edge === 'right') {
            const midX = Math.max(x1, x2) + offset;
            return `M ${x1} ${y1} L ${midX - r} ${y1} Q ${midX} ${y1} ${midX} ${y1 + (y2 >= y1 ? r : -r)} L ${midX} ${y2 - (y2 >= y1 ? r : -r)} Q ${midX} ${y2} ${midX - r} ${y2} L ${x2} ${y2}`;
        }
        return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    _drawArrow(svg, tipX, tipY, tailX, tailY, color, opacity) {
        const arrowPath = this.pathGen.generateArrowHead(tipX, tipY, tailX, tailY);
        svg.appendChild(this.svgManager.createElement('path', {
            d: arrowPath,
            stroke: color,
            'stroke-width': '1.5',
            fill: 'none',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            opacity: opacity.toString(),
        }));
    }

    _drawArrowWithAngle(svg, tipX, tipY, angle, color, opacity) {
        const size = 5;
        const x1 = tipX - size * Math.cos(angle - Math.PI / 6);
        const y1 = tipY - size * Math.sin(angle - Math.PI / 6);
        const x2 = tipX - size * Math.cos(angle + Math.PI / 6);
        const y2 = tipY - size * Math.sin(angle + Math.PI / 6);
        svg.appendChild(this.svgManager.createElement('path', {
            d: `M ${x1} ${y1} L ${tipX} ${tipY} L ${x2} ${y2}`,
            stroke: color,
            'stroke-width': '1.5',
            fill: 'none',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            opacity: opacity.toString(),
        }));
    }

    setConstraintData(constraintData) {
        this.constraintData = constraintData;
    }

    _extractId(attr) {
        return attr ? attr.replace(/@\+?id\//, '') : null;
    }

    _getConstraintData(id) {
        return this.constraintData ? this.constraintData.get(id) : null;
    }
}