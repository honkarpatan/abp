import { BaseView } from './BaseView.js';
import { cleanId, escapeAttr, getAttr } from '../../utils/htmlUtils.js';

export class SeekBar extends BaseView {
    async render(node, parentType) {
        const attr = node.attributes || {};
        const baseStyle = await this.getBaseStyles(attr, parentType);
        const get = (name) => getAttr(attr, name);

        const min = parseInt(get('min') || '0', 10) || 0;
        const max = Math.max(min + 1, parseInt(get('max') || '100', 10) || 100);
        const progress = Math.min(max, Math.max(min, parseInt(get('progress') || get('value') || String(min), 10) || min));
        const secondary = parseInt(get('secondaryProgress') || '0', 10) || 0;

        const thumbTint = this.resolver.resolveColor(get('thumbTint'));
        const progressTint = this.resolver.resolveColor(get('progressTint'));
        const primary = this.resolver.resolveColor('?attr/colorPrimary') || '#6200EE';
        const mainColor = (thumbTint && thumbTint !== 'transparent') ? thumbTint
            : (progressTint && progressTint !== 'transparent') ? progressTint : primary;

        const viewId = cleanId(get('id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        const css = `display:flex; align-items:center; justify-content:center; ${baseStyle}`;
        const inputStyle = `width:100%; margin:0; accent-color:${mainColor}; background:transparent; pointer-events:none;`;

        return `
            <div ${idAttr} class="android-view seek-bar" data-min="${min}" data-max="${max}" data-progress="${progress}" data-secondary-progress="${secondary}" style="${css}">
                <input type="range" min="${min}" max="${max}" value="${progress}" tabindex="-1" style="${inputStyle}" />
            </div>
        `;
    }
}