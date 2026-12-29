import { LogManager } from '../core/LogManager.js';
import { DensityConverter } from '../device/DensityConverter.js';
import { getAttr } from '../utils/htmlUtils.js';

export class ShapeDrawable {
    constructor(resolver = null) {
        this.resolver = resolver;
        this.converter = new DensityConverter(resolver);
    }

    _resolveColor(raw) {
        if (!raw) return null;
        if (this.resolver && (raw.startsWith('@color/') || raw.startsWith('@android:color/') || raw.startsWith('?'))) {
            return this.resolver.resolveColor(raw);
        }
        if (raw.startsWith('#')) {
            const hex = raw.slice(1);
            if (hex.length === 8) return `#${hex.slice(2)}${hex.slice(0, 2)}`;
            if (hex.length === 4) return `#${hex.slice(1)}${hex.slice(0, 1)}`;
        }
        return raw;
    }

    _dim(raw) {
        return this.converter.parse(raw, this.resolver);
    }

    getMetrics(shapeNode) {
        if (!shapeNode || shapeNode.type !== 'shape') {
            return { width: null, height: null, padding: null };
        }
        const children = shapeNode.children || [];
        const sizeNode = children.find((c) => c.type === 'size');
        const paddingNode = children.find((c) => c.type === 'padding');

        let width = null;
        let height = null;
        if (sizeNode) {
            const w = getAttr(sizeNode.attributes, 'width');
            const h = getAttr(sizeNode.attributes, 'height');
            if (w) width = parseFloat(this._dim(w)) || null;
            if (h) height = parseFloat(this._dim(h)) || null;
        }

        let padding = null;
        if (paddingNode) {
            const pAttr = paddingNode.attributes || {};
            const left = getAttr(pAttr, 'left');
            const top = getAttr(pAttr, 'top');
            const right = getAttr(pAttr, 'right');
            const bottom = getAttr(pAttr, 'bottom');
            padding = {
                left: left ? parseFloat(this._dim(left)) || 0 : 0,
                top: top ? parseFloat(this._dim(top)) || 0 : 0,
                right: right ? parseFloat(this._dim(right)) || 0 : 0,
                bottom: bottom ? parseFloat(this._dim(bottom)) || 0 : 0
            };
        }

        return { width, height, padding };
    }

    createStyle(shapeNode) {
        if (!shapeNode || shapeNode.type !== 'shape') return '';

        let style = '';
        const attr = shapeNode.attributes || {};
        const children = shapeNode.children || [];
        const shapeType = getAttr(attr, 'shape') || 'rectangle';
        LogManager.v('ShapeDrawable', `Compiling shape type: ${shapeType}`);

        if (shapeType === 'ring') {
            const innerR = parseFloat(this._dim(getAttr(attr, 'innerRadius') || '')) || (getAttr(attr, 'innerRadiusRatio') ? 100 / parseFloat(getAttr(attr, 'innerRadiusRatio')) : 30);
            const thick = parseFloat(this._dim(getAttr(attr, 'thickness') || '')) || (getAttr(attr, 'thicknessRatio') ? 100 / parseFloat(getAttr(attr, 'thicknessRatio')) : 10);
            const totalSize = (innerR + thick) * 2;
            style += `width: ${totalSize}px; height: ${totalSize}px; border-radius: 50%; box-sizing: border-box; `;
        } else if (shapeType === 'oval') {
            style += `border-radius: 50%; `;
        } else if (shapeType === 'line') {
            style += `height: 1px; width: 100%; `;
        }

        const solid = children.find((c) => c.type === 'solid');
        if (solid) {
            const color = this._resolveColor(getAttr(solid.attributes, 'color'));
            if (color) style += shapeType === 'ring' ? `background-color: transparent; ` : `background-color: ${color}; `;
        }

        const corners = children.find((c) => c.type === 'corners');
        if (corners && shapeType !== 'oval' && shapeType !== 'ring') {
            const cAttr = corners.attributes || {};
            const radius = getAttr(cAttr, 'radius');
            if (radius) {
                style += `border-radius: ${this._dim(radius)}; `;
            } else {
                const tl = getAttr(cAttr, 'topLeftRadius');
                const tr = getAttr(cAttr, 'topRightRadius');
                const bl = getAttr(cAttr, 'bottomLeftRadius');
                const br = getAttr(cAttr, 'bottomRightRadius');
                if (tl) style += `border-top-left-radius: ${this._dim(tl)}; `;
                if (tr) style += `border-top-right-radius: ${this._dim(tr)}; `;
                if (bl) style += `border-bottom-left-radius: ${this._dim(bl)}; `;
                if (br) style += `border-bottom-right-radius: ${this._dim(br)}; `;
            }
        }

        const stroke = children.find((c) => c.type === 'stroke');
        if (stroke) {
            const sAttr = stroke.attributes || {};
            const width = this._dim(getAttr(sAttr, 'width') || '1dp');
            const color = this._resolveColor(getAttr(sAttr, 'color') || '#000000');
            const dashWidth = getAttr(sAttr, 'dashWidth');
            const dashGap = getAttr(sAttr, 'dashGap');
            if (dashWidth && dashGap) {
                style += `border: ${width} dashed ${color}; box-sizing: border-box; `;
            } else {
                style += `border: ${width} solid ${color}; box-sizing: border-box; `;
            }
        }

        const gradient = children.find((c) => c.type === 'gradient');
        if (gradient) style += this._parseGradient(gradient.attributes);

        const size = children.find((c) => c.type === 'size');
        if (size) {
            const w = getAttr(size.attributes, 'width');
            const h = getAttr(size.attributes, 'height');
            if (w) style += `width: ${this._dim(w)}; `;
            if (h) style += `height: ${this._dim(h)}; `;
        }

        const padding = children.find((c) => c.type === 'padding');
        if (padding) {
            const pAttr = padding.attributes || {};
            if (getAttr(pAttr, 'left')) style += `padding-left: ${this._dim(getAttr(pAttr, 'left'))}; `;
            if (getAttr(pAttr, 'top')) style += `padding-top: ${this._dim(getAttr(pAttr, 'top'))}; `;
            if (getAttr(pAttr, 'right')) style += `padding-right: ${this._dim(getAttr(pAttr, 'right'))}; `;
            if (getAttr(pAttr, 'bottom')) style += `padding-bottom: ${this._dim(getAttr(pAttr, 'bottom'))}; `;
        }

        return style;
    }

    _parseGradient(attr) {
        if (!attr) return '';
        const startColor = this._resolveColor(getAttr(attr, 'startColor'));
        const endColor = this._resolveColor(getAttr(attr, 'endColor'));
        const centerColor = this._resolveColor(getAttr(attr, 'centerColor'));
        if (!startColor || !endColor) return '';

        const type = getAttr(attr, 'type') || 'linear';
        const colors = centerColor ? `${startColor}, ${centerColor}, ${endColor}` : `${startColor}, ${endColor}`;

        if (type === 'radial') {
            const cx = parseFloat(getAttr(attr, 'centerX') || '0.5') * 100;
            const cy = parseFloat(getAttr(attr, 'centerY') || '0.5') * 100;
            const radius = getAttr(attr, 'gradientRadius');
            if (!radius) return '';
            const sizeKeyword = radius.endsWith('%p') ? 'closest-side' : this._dim(radius);
            return `background: radial-gradient(circle ${sizeKeyword} at ${cx}% ${cy}%, ${colors}); `;
        }

        if (type === 'sweep') {
            const cx = parseFloat(getAttr(attr, 'centerX') || '0.5') * 100;
            const cy = parseFloat(getAttr(attr, 'centerY') || '0.5') * 100;
            return `background: conic-gradient(from 90deg at ${cx}% ${cy}%, ${colors}); `;
        }

        const angle = parseInt(getAttr(attr, 'angle') || '0', 10);
        return `background: linear-gradient(${90 - angle}deg, ${colors}); `;
    }
}