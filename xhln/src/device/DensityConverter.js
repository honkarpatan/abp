// dp/sp to px calculator with per-instance density, fontScale, @dimen/ and ?attr/ resolution support
import { DeviceConfig } from './DeviceConfig.js';
import { LogManager } from '../core/LogManager.js';

/**
 * Approximate Android 14 nonlinear SP font scaling curve.
 * Scales body text proportionally while gently compressing larger headings
 * so accessibility font scales remain legible without blowing out headers.
 */
function scaleSpNonlinear(sp, fontScale) {
    if (!Number.isFinite(fontScale) || fontScale <= 1.0) {
        return sp * (fontScale || 1);
    }
    const maxScale = fontScale;
    const t = Math.min(1, Math.max(0, (sp - 8) / 28));
    // Smooth compression from full fontScale at <=8sp toward a gentler slope at >=36sp
    const compressedRatio = 1 - (0.35 * t * (Math.min(fontScale, 2.0) - 1.0));
    const effectiveScale = 1 + (maxScale - 1) * Math.max(0.55, compressedRatio);
    return sp * effectiveScale;
}

function formatPx(num) {
    if (!Number.isFinite(num)) return '0px';
    const rounded = Number(num.toFixed(4));
    return `${rounded}px`;
}

export class DensityConverter {
    constructor(resolver = null) {
        this.resolver = resolver;
        this.TAG = 'DensityConverter';
    }

    _getMetrics(resolverOverride = null) {
        const resolver = resolverOverride || this.resolver;
        const cfg = (resolver && typeof resolver.getConfig === 'function')
            ? resolver.getConfig()
            : (resolver?.context && typeof resolver.context.getConfiguration === 'function'
                ? resolver.context.getConfiguration()
                : null);

        const rawDensity = (resolver && typeof resolver.getDensity === 'function')
            ? resolver.getDensity()
            : cfg?.density;
        const density = Number.isFinite(rawDensity) && rawDensity > 0
            ? rawDensity
            : (DeviceConfig.density || 1);

        const rawFontScale = (resolver && typeof resolver.getFontScale === 'function')
            ? resolver.getFontScale()
            : cfg?.fontScale;
        const fontScale = Number.isFinite(rawFontScale) && rawFontScale > 0
            ? rawFontScale
            : 1;

        const nonlinearFontScale = Boolean(cfg?.nonlinearFontScale);
        return { density, fontScale, nonlinearFontScale };
    }

    get density() {
        return this._getMetrics().density;
    }

    get fontScale() {
        return this._getMetrics().fontScale;
    }

    parse(value, resolverOverride = null) {
        if (value === null || value === undefined || value === '') return '0px';
        if (typeof value !== 'string') return `${value}px`;

        const resolver = resolverOverride || this.resolver;
        let resolved = value.trim();

        if (resolved.startsWith('@dimen/') && resolver && typeof resolver.resolveDimen === 'function') {
            resolved = resolver.resolveDimen(resolved);
        } else if (resolved.startsWith('?') && resolver && typeof resolver.resolveAnyAttr === 'function') {
            const attrVal = resolver.resolveAnyAttr(resolved);
            if (attrVal) resolved = attrVal;
        }

        if (resolved === 'match_parent' || resolved === 'fill_parent') return '100%';
        if (resolved === 'wrap_content') return 'max-content';
        if (resolved === 'auto') return 'auto';

        const match = resolved.match(/^([-\d.]+)(dp|dip|sp|px|pt|in|mm)?$/i);
        if (!match) {
            if (!resolved.endsWith('%')) {
                LogManager.w(this.TAG, `[Lint] Invalid dimension format: '${value}'.`);
            }
            return resolved;
        }

        const num = parseFloat(match[1]);
        const unit = (match[2] || 'px').toLowerCase();
        if (isNaN(num)) return '0px';

        const { density, fontScale, nonlinearFontScale } = this._getMetrics(resolver);

        switch (unit) {
            case 'dp':
            case 'dip':
                return formatPx(num * density);
            case 'sp': {
                const scaledSp = nonlinearFontScale ? scaleSpNonlinear(num, fontScale) : (num * fontScale);
                return formatPx(scaledSp * density);
            }
            case 'pt':
                return `${Math.round(num * 1.333 * density)}px`;
            case 'in':
                return `${Math.round(num * (density === 1 ? 96 : 160 * density))}px`;
            case 'mm':
                return `${Math.round(num * (density === 1 ? 3.78 : (160 / 25.4) * density))}px`;
            case 'px':
            default:
                return formatPx(num);
        }
    }

    toPx(value, resolverOverride = null) {
        const parsed = this.parse(value, resolverOverride);
        const num = parseFloat(parsed);
        return Number.isFinite(num) ? num : 0;
    }
}