import { ViewGroup } from './ViewGroup.js';
import { LogManager } from '../../core/LogManager.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * PV2: Visible placeholder for unsupported XML tags.
 * Extends ViewGroup so child nodes inside unknown containers continue rendering
 * instead of being silently dropped.
 */
export class UnsupportedView extends ViewGroup {
  constructor(resolver, tagName = 'UnknownView') {
    super(resolver);
    this.tagName = tagName;
  }

  async render(node, renderChildCallback, parentType) {
    const attr = node.attributes || {};
    const tag = node.type || this.tagName || 'UnknownView';
    const shortTag = String(tag).includes('.') ? String(tag).split('.').pop() : String(tag);
    const viewId = attr.id || attr['android:id'] || '';
    const baseStyle = await this.getBaseStyles(attr, parentType || 'ViewGroup');

    LogManager.w('ViewFactory', `Rendering unsupported tag placeholder for <${tag}>`);

    let childrenHtml = '';
    if (Array.isArray(node.children) && node.children.length > 0 && typeof renderChildCallback === 'function') {
      const rendered = await Promise.all(
        node.children.map((child) => renderChildCallback(child, 'ViewGroup'))
      );
      childrenHtml = rendered.join('');
    }

    const idAttr = viewId ? `id="${escapeHtml(String(viewId).replace(/^@\+?id\//, ''))}"` : '';
    const safeLabel = escapeHtml(`Unsupported: ${shortTag}`);
    const safeTitle = escapeHtml(tag);

    return `
      <div class="android-view unsupported-view" data-xml-tag="${safeTitle}" title="${safeTitle}" ${idAttr} style="${baseStyle} border: 1.5px dashed #F59E0B; border-radius: 4px; background: rgba(245, 158, 11, 0.08); min-height: 28px; min-width: 64px; padding: 4px 6px; flex-direction: column; gap: 4px;">
        <span style="font-family: monospace; font-size: 10px; line-height: 1.2; color: #B45309; white-space: nowrap;">${safeLabel}</span>
        ${childrenHtml}
      </div>
    `;
  }
}
