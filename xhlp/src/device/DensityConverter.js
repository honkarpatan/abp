// dp/sp to px calculator with @dimen/ and ?attr/ resolution support
import { DeviceConfig } from './DeviceConfig.js';
import { LogManager } from '../core/LogManager.js';

export class DensityConverter {
    constructor(resolver = null) {
        this.density = DeviceConfig.density || 1;
        this.resolver = resolver;
        this.TAG = 'DensityConverter';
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

        switch (unit) {
            case 'dp':
            case 'dip':
            case 'sp':
                return `${num * this.density}px`;
            case 'pt':
                return `${Math.round(num * 1.333 * this.density)}px`;
            case 'in':
                return `${Math.round(num * 96)}px`;
            case 'mm':
                return `${Math.round(num * 3.78)}px`;
            case 'px':
            default:
                return `${num}px`;
        }
    }
}