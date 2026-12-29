/**
 * SVGManager.js
 * Manages SVG overlay lifecycle cleanly:
 * - Reuses existing overlay node to avoid flicker on scroll / live motion frames.
 * - Matches full scrollWidth x scrollHeight so scrolled areas stay accurately drawn.
 */

export class SVGManager {
    constructor() {
        this.svgOverlay = null;
        this._ownerRoot = null;
    }

    /**
     * Create or reuse SVG overlay attached to rootElement
     */
    createSVG(rootElement) {
        if (!rootElement) return null;

        const bounds = rootElement.getBoundingClientRect();
        const unscaledWidth = Math.max(rootElement.offsetWidth || 0, rootElement.scrollWidth || 0);
        const unscaledHeight = Math.max(rootElement.offsetHeight || 0, rootElement.scrollHeight || 0);

        if (unscaledWidth === 0 || bounds.width === 0) return null;

        if (this.svgOverlay && this._ownerRoot === rootElement && this.svgOverlay.isConnected) {
            this.svgOverlay.setAttribute('width', unscaledWidth);
            this.svgOverlay.setAttribute('height', unscaledHeight);
            this.svgOverlay.setAttribute('viewBox', `0 0 ${unscaledWidth} ${unscaledHeight}`);
            this.svgOverlay.style.width = `${unscaledWidth}px`;
            this.svgOverlay.style.height = `${unscaledHeight}px`;
            this.svgOverlay.replaceChildren();
            return this.svgOverlay;
        }

        this.removeSVG();

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'blueprint-springs-overlay');
        svg.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            width: ${unscaledWidth}px;
            height: ${unscaledHeight}px;
            pointer-events: none;
            z-index: 9999;
            overflow: visible;
        `;
        svg.setAttribute('width', unscaledWidth);
        svg.setAttribute('height', unscaledHeight);
        svg.setAttribute('viewBox', `0 0 ${unscaledWidth} ${unscaledHeight}`);

        rootElement.appendChild(svg);
        this.svgOverlay = svg;
        this._ownerRoot = rootElement;

        return svg;
    }

    getScaleFactors(rootElement) {
        const bounds = rootElement.getBoundingClientRect();
        const unscaledWidth = rootElement.offsetWidth || 1;
        const unscaledHeight = rootElement.offsetHeight || 1;

        return {
            scaleX: (bounds.width / unscaledWidth) || 1,
            scaleY: (bounds.height / unscaledHeight) || 1,
        };
    }

    removeSVG() {
        if (this.svgOverlay) {
            this.svgOverlay.remove();
            this.svgOverlay = null;
        }
        this._ownerRoot = null;
    }

    createElement(type, attributes = {}) {
        const element = document.createElementNS('http://www.w3.org/2000/svg', type);
        Object.entries(attributes).forEach(([key, value]) => {
            element.setAttribute(key, value);
        });
        return element;
    }

    createPath(d, stroke, strokeWidth = '1.2', fill = 'none', opacity = 1.0) {
        return this.createElement('path', {
            d,
            stroke,
            'stroke-width': strokeWidth,
            fill,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            opacity: opacity.toString(),
        });
    }

    createCircle(cx, cy, r, fill, stroke = null, strokeWidth = null, opacity = 1.0) {
        const attrs = {
            cx: cx.toString(),
            cy: cy.toString(),
            r: r.toString(),
            fill,
            opacity: opacity.toString(),
        };
        if (stroke) attrs.stroke = stroke;
        if (strokeWidth) attrs['stroke-width'] = strokeWidth;
        return this.createElement('circle', attrs);
    }
}
