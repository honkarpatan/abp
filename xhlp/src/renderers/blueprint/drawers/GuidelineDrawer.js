/**
 * GuidelineDrawer.js
 * Draws guideline visuals (dashed lines with markers)
 */

import { LogManager } from '../../../core/LogManager.js'; // 🔥 LogManager
import { ColorHelper } from '../utils/ColorHelper.js';

export class GuidelineDrawer {
    constructor(svgManager) {
        this.svgManager = svgManager;
        this.colors = new ColorHelper();
    }

    /**
     * Draw guideline
     */
    draw(svg, constraint, rootElement, parentRect = null) {
        if (!constraint.isGuideline) return;

        const baseX = parentRect ? parentRect.left : 0;
        const baseY = parentRect ? parentRect.top : 0;
        const parentW = parentRect ? parentRect.width : rootElement.offsetWidth;
        const parentH = parentRect ? parentRect.height : rootElement.offsetHeight;

        let x1, y1, x2, y2;
        const isVertical = (constraint.guideX !== null && constraint.guideX !== undefined);

        if (isVertical) {
            x1 = baseX + constraint.guideX;
            y1 = baseY;
            x2 = baseX + constraint.guideX;
            y2 = baseY + parentH;
        } else {
            x1 = baseX;
            y1 = baseY + constraint.guideY;
            x2 = baseX + parentW;
            y2 = baseY + constraint.guideY;
        }

        const color = this.colors.getGuidelineColor();

        const line = this.svgManager.createElement('path', {
            d: `M ${x1} ${y1} L ${x2} ${y2}`,
            stroke: color,
            'stroke-width': '1',
            'stroke-dasharray': '5, 3',
            opacity: '0.8'
        });
        svg.appendChild(line);

        const markerCx = isVertical ? x1 : baseX + 12;
        const markerCy = isVertical ? baseY + 12 : y1;
        const marker = this.svgManager.createCircle(markerCx, markerCy, 4, color);
        svg.appendChild(marker);
    }
}