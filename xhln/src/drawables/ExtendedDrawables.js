import { DensityConverter } from '../device/DensityConverter.js';
import { getAttr } from '../utils/htmlUtils.js';

/**
 * Handles extended Android XML drawable types beyond basic shape/vector/selector:
 * <layer-list>, <ripple>, <inset>, <clip>, <rotate>, <scale>, <level-list>,
 * <adaptive-icon>, <animated-vector>, and <transition>.
 */
export class ExtendedDrawables {
    constructor(resolver, shapeDrawable, vectorDrawable) {
        this.resolver = resolver;
        this.shapeDrawable = shapeDrawable;
        this.vectorDrawable = vectorDrawable;
        this.converter = new DensityConverter(resolver);
    }

    async process(ast) {
        if (!ast) return null;
        switch (ast.type) {
            case 'layer-list':
                return this._processLayerList(ast);
            case 'ripple':
                return this._processRipple(ast);
            case 'inset':
                return this._processInset(ast);
            case 'clip':
                return this._processClip(ast);
            case 'rotate':
                return this._processRotate(ast);
            case 'scale':
                return this._processScale(ast);
            case 'level-list':
                return this._processLevelList(ast);
            case 'adaptive-icon':
                return this._processAdaptiveIcon(ast);
            case 'animated-vector':
                return this._processAnimatedVector(ast);
            case 'transition':
                return this._processTransition(ast);
            case 'bitmap':
            case 'nine-patch':
                return this._processBitmapOrNinePatch(ast);
            default:
                return null;
        }
    }

    async _resolveLayerDrawable(node) {
        const attr = node.attributes || {};
        const ref = getAttr(attr, 'drawable');
        if (ref && this.resolver) {
            if (ref.startsWith('#') || ref.startsWith('@color/') || ref.startsWith('@android:color/') || ref.startsWith('?')) {
                return { type: 'css', value: `background-color: ${this.resolver.resolveColor(ref)};` };
            }
            return await this.resolver.resolveDrawable(ref);
        }
        const shapeNode = (node.children || []).find((c) => c.type === 'shape');
        if (shapeNode) {
            return { type: 'css', value: this.shapeDrawable.createStyle(shapeNode) };
        }
        const vectorNode = (node.children || []).find((c) => c.type === 'vector');
        if (vectorNode) {
            return { type: 'svg', value: this.vectorDrawable.createSVG(vectorNode) };
        }
        return null;
    }

    async _processLayerList(ast) {
        const items = (ast.children || []).filter((c) => c.type === 'item');
        const bgImages = [];
        let combinedCss = '';
        for (const item of items) {
            const resolved = await this._resolveLayerDrawable(item);
            if (!resolved) continue;
            if (resolved.type === 'css') {
                combinedCss += `${resolved.value} `;
            } else if (resolved.type === 'svg') {
                bgImages.unshift(`url("data:image/svg+xml;utf8,${encodeURIComponent(resolved.value)}")`);
            } else if (resolved.type === 'bitmap') {
                bgImages.unshift(`url("${resolved.value}")`);
            }
        }
        if (bgImages.length > 0) {
            combinedCss += `background-image: ${bgImages.join(', ')}; background-size: contain; background-repeat: no-repeat; background-position: center; `;
        }
        return { type: 'css', value: combinedCss.trim() };
    }

    async _processRipple(ast) {
        const attr = ast.attributes || {};
        const rippleColor = this.resolver ? this.resolver.resolveColor(getAttr(attr, 'color') || '#33000000') : '#33000000';
        const items = (ast.children || []).filter((c) => c.type === 'item');
        const maskItem = items.find((i) => String(getAttr(i.attributes, 'id') || '').includes('mask'));
        const contentItem = items.find((i) => !String(getAttr(i.attributes, 'id') || '').includes('mask')) || items[0];
        let baseCss = '';
        if (contentItem) {
            const resolved = await this._resolveLayerDrawable(contentItem);
            if (resolved?.type === 'css') baseCss = resolved.value;
            else if (resolved?.type === 'svg') {
                baseCss = `background-image: url("data:image/svg+xml;utf8,${encodeURIComponent(resolved.value)}"); background-size: contain; background-repeat: no-repeat; background-position: center;`;
            }
        }
        if (maskItem) {
            const maskRes = await this._resolveLayerDrawable(maskItem);
            const rMatch = maskRes?.value?.match(/border-radius:\s*([^;]+)/i);
            if (rMatch && !baseCss.includes('border-radius')) baseCss += ` border-radius: ${rMatch[1].trim()};`;
        }
        baseCss += ` --ripple-color: ${rippleColor}; cursor: pointer;`;
        return { type: 'css', value: baseCss.trim() };
    }

    async _processInset(ast) {
        const attr = ast.attributes || {};
        const d = (k) => this.converter.parse(getAttr(attr, k) || '0dp', this.resolver);
        const all = getAttr(attr, 'inset');
        let paddingCss = all
            ? `padding: ${d('inset')};`
            : `padding: ${d('insetTop')} ${d('insetRight')} ${d('insetBottom')} ${d('insetLeft')};`;
        const inner = await this._resolveLayerDrawable(ast);
        return { type: 'css', value: `${inner?.value || ''} ${paddingCss}`.trim() };
    }

    async _processClip(ast) {
        const inner = await this._resolveLayerDrawable(ast);
        return inner || { type: 'css', value: 'overflow: hidden;' };
    }

    async _processRotate(ast) {
        const deg = parseFloat(getAttr(ast.attributes, 'fromDegrees') || '0');
        const inner = await this._resolveLayerDrawable(ast);
        if (inner?.type === 'svg') {
            return { type: 'svg', value: inner.value.replace('<svg', `<svg style="transform:rotate(${deg}deg)"`) };
        }
        return { type: 'css', value: `${inner?.value || ''} transform: rotate(${deg}deg);`.trim() };
    }

    async _processScale(ast) {
        const sx = getAttr(ast.attributes, 'scaleWidth') ? parseFloat(getAttr(ast.attributes, 'scaleWidth')) / 100 || 1 : 1;
        const sy = getAttr(ast.attributes, 'scaleHeight') ? parseFloat(getAttr(ast.attributes, 'scaleHeight')) / 100 || 1 : 1;
        const inner = await this._resolveLayerDrawable(ast);
        return { type: 'css', value: `${inner?.value || ''} transform: scale(${sx}, ${sy});`.trim() };
    }

    async _processLevelList(ast) {
        const firstItem = (ast.children || []).find((c) => c.type === 'item');
        return firstItem ? await this._resolveLayerDrawable(firstItem) : null;
    }

    async _processTransition(ast) {
        const firstItem = (ast.children || []).find((c) => c.type === 'item');
        return firstItem ? await this._resolveLayerDrawable(firstItem) : null;
    }

    async _processAdaptiveIcon(ast) {
        const bgNode = (ast.children || []).find((c) => c.type === 'background');
        const fgNode = (ast.children || []).find((c) => c.type === 'foreground')
            || (ast.children || []).find((c) => c.type === 'monochrome');

        const bg = bgNode ? await this._resolveLayerDrawable(bgNode) : null;
        const fg = fgNode ? await this._resolveLayerDrawable(fgNode) : null;

        let bgContent = '';
        if (bg?.type === 'svg') {
            const vbMatch = bg.value.match(/viewBox\s*=\s*"([^"]+)"/i);
            const inner = bg.value.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
            bgContent = `<svg x="0" y="0" width="108" height="108" viewBox="${vbMatch ? vbMatch[1] : '0 0 108 108'}">${inner}</svg>`;
        } else if (bg?.type === 'bitmap') {
            bgContent = `<image href="${bg.value}" x="0" y="0" width="108" height="108" preserveAspectRatio="xMidYMid slice"/>`;
        } else {
            const bgFill = bg?.type === 'css'
                ? (bg.value.match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1]?.trim() || '#3DDC84')
                : '#3DDC84';
            bgContent = `<rect width="108" height="108" rx="22" fill="${bgFill}"/>`;
        }

        let fgContent = '';
        if (fg?.type === 'svg') {
            const vbMatch = fg.value.match(/viewBox\s*=\s*"([^"]+)"/i);
            const vb = vbMatch ? vbMatch[1] : '0 0 24 24';
            const inner = fg.value.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
            const fills = inner.match(/fill="([^"]+)"/gi) || [];
            const isMonochromeDark = fills.length > 0 && fills.every((f) => /#000|#111|#212121|#333|black/i.test(f));
            const finalInner = isMonochromeDark ? inner.replace(/fill="[^"]*"/g, 'fill="#FFFFFF"') : inner;
            fgContent = `<svg x="22" y="22" width="64" height="64" viewBox="${vb}">${finalInner}</svg>`;
        } else if (fg?.type === 'bitmap') {
            fgContent = `<image href="${fg.value}" x="0" y="0" width="108" height="108" preserveAspectRatio="xMidYMid slice"/>`;
        } else {
            fgContent = `<path fill="#FFFFFF" d="M38 44l-4-7a1.5 1.5 0 0 1 2.6-1.5l4.2 7.2a25 25 0 0 1 26.4 0l4.2-7.2A1.5 1.5 0 0 1 74 37l-4 7a23 23 0 0 1 11 19H27a23 23 0 0 1 11-19zm5 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm22 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>`;
        }

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="100%" height="100%"><defs><clipPath id="ai_clip"><rect width="108" height="108" rx="22"/></clipPath></defs><g clip-path="url(#ai_clip)">${bgContent}${fgContent}</g></svg>`;
        return { type: 'svg', value: svg };
    }

    async _processBitmapOrNinePatch(ast) {
        const attr = ast.attributes || {};
        const src = getAttr(attr, 'src');
        if (!src || !this.resolver) return null;
        const inner = await this.resolver.resolveDrawable(src);
        if (!inner) return null;
        const tint = getAttr(attr, 'tint');
        if (inner.type === 'bitmap') {
            const tile = getAttr(attr, 'tileMode');
            const repeat = tile === 'repeat' ? 'repeat' : 'no-repeat';
            const css = `background-image: url("${inner.value}"); background-repeat: ${repeat}; background-size: ${repeat === 'repeat' ? 'auto' : '100% 100%'}; background-position: center;`;
            return { type: 'css', value: tint ? `${css} background-color: ${this.resolver.resolveColor(tint)}; background-blend-mode: multiply;` : css };
        }
        return inner;
    }

    async _processAnimatedVector(ast) {
        const ref = getAttr(ast.attributes, 'drawable');
        if (ref && this.resolver) {
            return await this.resolver.resolveDrawable(ref);
        }
        return null;
    }
}
