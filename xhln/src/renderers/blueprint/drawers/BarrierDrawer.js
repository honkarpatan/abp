/**
 * BarrierDrawer.js
 * Draws barrier visuals (dashed lines with directional markers)
 */

import { LogManager } from '../../../core/LogManager.js'; // 🔥 LogManager
import { ColorHelper } from '../utils/ColorHelper.js';

export class BarrierDrawer {
    constructor(svgManager) {
        this.svgManager = svgManager;
        this.colors = new ColorHelper();
    }

    /**
     * Draw barrier
     */
    draw(svg, constraint, rootElement, parentRect = null) {
        if (!constraint.isBarrier) return;

        const baseX = parentRect ? parentRect.left : 0;
        const baseY = parentRect ? parentRect.top : 0;
        const parentW = parentRect ? parentRect.width : rootElement.offsetWidth;
        const parentH = parentRect ? parentRect.height : rootElement.offsetHeight;

        let x1, y1, x2, y2;
        const isVertical = ['start', 'end', 'left', 'right'].includes(constraint.barrierDir);

        if (isVertical) {
            x1 = baseX + constraint.x;
            y1 = baseY;
            x2 = baseX + constraint.x;
            y2 = baseY + parentH;
        } else {
            x1 = baseX;
            y1 = baseY + constraint.y;
            x2 = baseX + parentW;
            y2 = baseY + constraint.y;
        }

        const color = this.colors.getBarrierColor();

        const line = this.svgManager.createElement('path', {
            d: `M ${x1} ${y1} L ${x2} ${y2}`,
            stroke: color,
            'stroke-width': '2',
            'stroke-dasharray': '8, 4',
            opacity: '0.8'
        });
        svg.appendChild(line);

        let markerPath;
        if (isVertical) {
            markerPath = `M ${x1 - 4} ${baseY + 10} L ${x1 + 4} ${baseY + 10} L ${x1} ${baseY + 18} Z`;
        } else {
            markerPath = `M ${baseX + 10} ${y1 - 4} L ${baseX + 10} ${y1 + 4} L ${baseX + 18} ${y1} Z`;
        }

        const marker = this.svgManager.createElement('path', {
            d: markerPath,
            fill: color
        });
        svg.appendChild(marker);
    }
}