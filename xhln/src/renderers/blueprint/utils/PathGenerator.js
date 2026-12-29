/**
 * PathGenerator.js
 * Generates SVG path strings for constraint lines:
 * - Straight lines
 * - Centered symmetric spring/zigzag lines (opposing wrap_content constraints)
 * - Smooth mind-map / Android Studio cubic Bézier curves (diagonal constraints)
 * - Legacy elbow helper kept for backwards compatibility
 */

export class PathGenerator {
    constructor() {
        this.config = {
            SPRING_SEGMENT_LENGTH: 6,
            SPRING_AMPLITUDE: 3.0,
            ELBOW_BREAK_PERCENTAGE: 0.7,
        };
    }

    generate(x1, y1, x2, y2, type, gap = 3, arrowBackOff = 5, orientation = 'horizontal') {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const startX = x1 + gap * Math.cos(angle);
        const startY = y1 + gap * Math.sin(angle);
        const endX = x2 - arrowBackOff * Math.cos(angle);
        const endY = y2 - arrowBackOff * Math.sin(angle);

        switch (type) {
            case 'spring':
                return this.spring(startX, startY, endX, endY);
            case 'curve':
                return this.smoothCurve(startX, startY, endX, endY, orientation);
            case 'elbow':
                return this.elbow(startX, startY, endX, endY);
            default:
                return this.straight(startX, startY, endX, endY);
        }
    }

    straight(x1, y1, x2, y2) {
        return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    /**
     * Symmetric centered spring/zigzag path (balanced peaks, ends cleanly on centerline)
     */
    spring(x1, y1, x2, y2) {
        const segmentLen = this.config.SPRING_SEGMENT_LENGTH;
        const amplitude = this.config.SPRING_AMPLITUDE;
        const dxAll = x2 - x1;
        const dyAll = y2 - y1;
        const totalDist = Math.hypot(dxAll, dyAll);

        if (totalDist < segmentLen * 2.5) {
            return this.straight(x1, y1, x2, y2);
        }

        // Ensure an odd number of half-waves so peaks alternate symmetrically around the centerline
        let segments = Math.max(4, Math.floor(totalDist / segmentLen));
        if (segments % 2 !== 0) segments += 1;

        const lead = Math.min(8, totalDist * 0.12);
        const innerDist = Math.max(1, totalDist - lead * 2);
        const step = innerDist / segments;
        const dx = dxAll / totalDist;
        const dy = dyAll / totalDist;
        const nx = -dy;
        const ny = dx;

        let d = `M ${x1} ${y1} L ${x1 + dx * lead} ${y1 + dy * lead}`;
        for (let i = 1; i < segments; i++) {
            const tx = x1 + dx * (lead + i * step);
            const ty = y1 + dy * (lead + i * step);
            const offset = i % 2 === 1 ? amplitude : -amplitude;
            d += ` L ${tx + nx * offset} ${ty + ny * offset}`;
        }
        d += ` L ${x2 - dx * lead} ${y2 - dy * lead} L ${x2} ${y2}`;
        return d;
    }

    /**
     * Smooth cubic Bézier curve (modern mind-map / Android Studio flexible routing)
     */
    smoothCurve(x1, y1, x2, y2, orientation = 'horizontal') {
        const dx = x2 - x1;
        const dy = y2 - y1;
        if (orientation === 'horizontal') {
            const pull = Math.max(18, Math.min(90, Math.abs(dx) * 0.5 + Math.abs(dy) * 0.15));
            const dir = dx >= 0 ? 1 : -1;
            const c1x = x1 + pull * dir;
            const c2x = x2 - pull * dir;
            return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
        }
        const pull = Math.max(18, Math.min(90, Math.abs(dy) * 0.5 + Math.abs(dx) * 0.15));
        const dir = dy >= 0 ? 1 : -1;
        const c1y = y1 + pull * dir;
        const c2y = y2 - pull * dir;
        return `M ${x1} ${y1} C ${x1} ${c1y}, ${x2} ${c2y}, ${x2} ${y2}`;
    }

    elbow(x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const isHorizontalDominant = Math.abs(dx) > Math.abs(dy);
        if (isHorizontalDominant) {
            const midX = x1 + dx * this.config.ELBOW_BREAK_PERCENTAGE;
            return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
        }
        const midY = y1 + dy * this.config.ELBOW_BREAK_PERCENTAGE;
        return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
    }

    /**
     * Symmetric lane offset:
     *  - count === 1 -> 0 (ALWAYS dead-center!)
     *  - count === 2 -> -gap/2, +gap/2
     *  - count >= 3  -> evenly distributed around 0
     */
    static computeLaneOffset(index, count, gap = 9) {
        if (count <= 1) return 0;
        return (index - (count - 1) / 2) * gap;
    }

    /**
     * Compute centered positions for chain links along a span of length `distance`.
     */
    static computeCenteredChainOffsets(distance, linkStep = 14) {
        if (distance < linkStep) return distance >= 8 ? [distance / 2] : [];
        const count = Math.max(1, Math.floor((distance - 4) / linkStep));
        const totalSpan = (count - 1) * linkStep;
        const start = (distance - totalSpan) / 2;
        const positions = [];
        for (let i = 0; i < count; i++) {
            positions.push(start + i * linkStep);
        }
        return positions;
    }

    generateArrowHead(tipX, tipY, tailX, tailY, size = 5) {
        const angle = Math.atan2(tipY - tailY, tipX - tailX);
        const x1 = tipX - size * Math.cos(angle - Math.PI / 6);
        const y1 = tipY - size * Math.sin(angle - Math.PI / 6);
        const x2 = tipX - size * Math.cos(angle + Math.PI / 6);
        const y2 = tipY - size * Math.sin(angle + Math.PI / 6);
        return `M ${x1} ${y1} L ${tipX} ${tipY} L ${x2} ${y2}`;
    }
}
