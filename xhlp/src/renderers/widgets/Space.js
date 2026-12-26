// claude 

import { BaseView } from './BaseView.js';
import { cleanId, escapeAttr, getAttr } from '../../utils/htmlUtils.js';

/**
 * Space - Invisible layout spacer
 * Used in GridLayout to create empty cells
 */
export class Space extends BaseView {
    async render(node, parentType) {
        // Space is completely invisible but takes up layout space
        const attr = node.attributes;
        const baseStyle = await this.getBaseStyles(attr, parentType);
        
        // Make it invisible
        const spaceStyle = `${baseStyle} visibility: hidden !important; pointer-events: none !important;`;
        const viewId = cleanId(getAttr(attr, 'id'));
        const idAttr = viewId ? `id="${escapeAttr(viewId)}"` : '';
        
        return `<div ${idAttr} class="android-view space-view" style="${spaceStyle}"></div>`;
    }
}