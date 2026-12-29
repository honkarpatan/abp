import { LogManager } from '../core/LogManager.js';
import { DensityConverter } from '../device/DensityConverter.js';
import { escapeAttr, getAttr } from '../utils/htmlUtils.js';

export class VectorDrawable {
    constructor(resolver = null) {
        this.resolver = resolver;
        this.converter = new DensityConverter(resolver);
    }

    _resolveColor(val) {
        if (!val) return null;
        if (this.resolver && (val.startsWith('@color/') || val.startsWith('@android:color/') || val.startsWith('?'))) {
            return this.resolver.resolveColor(val);
        }
        if (val.startsWith('#') && val.length === 9) {
            return `#${val.slice(3)}${val.slice(1, 3)}`;
        }
        return val;
    }

    getMetrics(vectorNode) {
        if (!vectorNode || vectorNode.type !== 'vector') {
            return { width: null, height: null, viewportWidth: 24, viewportHeight: 24 };
        }
        const attr = vectorNode.attributes || {};
        const rawW = getAttr(attr, 'width');
        const rawH = getAttr(attr, 'height');
        const viewportWidth = parseFloat(getAttr(attr, 'viewportWidth') || '24') || 24;
        const viewportHeight = parseFloat(getAttr(attr, 'viewportHeight') || '24') || 24;
        const width = rawW ? (parseFloat(this.converter.parse(rawW, this.resolver)) || null) : null;
        const height = rawH ? (parseFloat(this.converter.parse(rawH, this.resolver)) || null) : null;
        return { width, height, viewportWidth, viewportHeight };
    }

    createSVG(vectorNode) {
        if (!vectorNode || vectorNode.type !== 'vector') return '';

        const attr = vectorNode.attributes || {};
        const viewportW = getAttr(attr, 'viewportWidth') || '24';
        const viewportH = getAttr(attr, 'viewportHeight') || '24';
        const metrics = this.getMetrics(vectorNode);
        const tint = this._resolveColor(getAttr(attr, 'tint'));
        const alpha = getAttr(attr, 'alpha');

        const defs = [];
        const body = this._processChildren(vectorNode.children, tint, defs, { clipCounter: 0 });
        const defsXml = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
        const opacityAttr = alpha ? ` opacity="${escapeAttr(alpha)}"` : '';
        const intrinsicAttrs = (metrics.width || metrics.height)
            ? `${metrics.width ? ` data-intrinsic-width="${metrics.width}"` : ''}${metrics.height ? ` data-intrinsic-height="${metrics.height}"` : ''}`
            : '';

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${escapeAttr(viewportW)} ${escapeAttr(viewportH)}" width="100%" height="100%"${intrinsicAttrs} style="display:block;"${opacityAttr}>${defsXml}${body}</svg>`;
    }

    _processChildren(children, globalTint, defs, state) {
        if (!children || children.length === 0) return '';
        let content = '';
        let activeClipId = null;

        for (const child of children) {
            if (child.type === 'clip-path') {
                const d = getAttr(child.attributes, 'pathData');
                if (d) {
                    state.clipCounter += 1;
                    activeClipId = `vd_clip_${state.clipCounter}`;
                    defs.push(`<clipPath id="${activeClipId}"><path d="${escapeAttr(d)}"/></clipPath>`);
                }
            } else if (child.type === 'path') {
                const pathXml = this._createPath(child.attributes, globalTint);
                content += activeClipId ? `<g clip-path="url(#${activeClipId})">${pathXml}</g>` : pathXml;
            } else if (child.type === 'group') {
                const transform = this._buildGroupTransform(child.attributes);
                const gAttrs = [
                    transform ? `transform="${transform}"` : '',
                    activeClipId ? `clip-path="url(#${activeClipId})"` : ''
                ].filter(Boolean).join(' ');
                content += `<g${gAttrs ? ' ' + gAttrs : ''}>${this._processChildren(child.children, globalTint, defs, state)}</g>`;
            }
        }
        return content;
    }

    _buildGroupTransform(attr = {}) {
        const parts = [];
        const tx = parseFloat(getAttr(attr, 'translateX') || '0');
        const ty = parseFloat(getAttr(attr, 'translateY') || '0');
        const rot = parseFloat(getAttr(attr, 'rotation') || '0');
        const px = parseFloat(getAttr(attr, 'pivotX') || '0');
        const py = parseFloat(getAttr(attr, 'pivotY') || '0');
        const sx = parseFloat(getAttr(attr, 'scaleX') || '1');
        const sy = parseFloat(getAttr(attr, 'scaleY') || '1');

        if (tx !== 0 || ty !== 0) parts.push(`translate(${tx} ${ty})`);
        if (rot !== 0) parts.push(`rotate(${rot} ${px} ${py})`);
        if (sx !== 1 || sy !== 1) {
            if (px !== 0 || py !== 0) parts.push(`translate(${px} ${py}) scale(${sx} ${sy}) translate(${-px} ${-py})`);
            else parts.push(`scale(${sx} ${sy})`);
        }
        return parts.join(' ');
    }

    _createPath(attr = {}, globalTint) {
        const pathData = getAttr(attr, 'pathData');
        if (!pathData) {
            LogManager.w('VectorDrawable', 'Path skipped: No pathData found');
            return '';
        }

        let fillColor = this._resolveColor(getAttr(attr, 'fillColor'));
        const strokeColor = this._resolveColor(getAttr(attr, 'strokeColor'));
        const strokeWidth = getAttr(attr, 'strokeWidth') || '0';
        const fillAlpha = getAttr(attr, 'fillAlpha');
        const strokeAlpha = getAttr(attr, 'strokeAlpha');
        const fillType = getAttr(attr, 'fillType');
        const strokeLineCap = getAttr(attr, 'strokeLineCap');
        const strokeLineJoin = getAttr(attr, 'strokeLineJoin');

        if (globalTint && fillColor && fillColor !== 'none') fillColor = globalTint;

        const attrs = [
            `d="${escapeAttr(pathData)}"`,
            `fill="${escapeAttr(fillColor || 'none')}"`,
            `stroke="${escapeAttr(strokeColor || 'none')}"`,
            `stroke-width="${escapeAttr(strokeWidth)}"`,
            fillAlpha ? `fill-opacity="${escapeAttr(fillAlpha)}"` : '',
            strokeAlpha ? `stroke-opacity="${escapeAttr(strokeAlpha)}"` : '',
            fillType === 'evenOdd' ? 'fill-rule="evenodd"' : '',
            strokeLineCap ? `stroke-linecap="${escapeAttr(strokeLineCap)}"` : '',
            strokeLineJoin ? `stroke-linejoin="${escapeAttr(strokeLineJoin)}"` : ''
        ].filter(Boolean).join(' ');

        return `<path ${attrs}/>`;
    }
}