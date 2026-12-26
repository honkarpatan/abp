/**
 * Shared HTML escaping, attribute lookup, and safe root element style/class merging helpers
 * for the XML-to-HTML preview engine.
 */

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function escapeAttr(value) {
    return escapeHtml(value);
}

/**
 * Safely retrieves an attribute preferring tools: (optional), android:, app:, then bare name.
 */
export function getAttr(attrs, name, includeTools = false) {
    if (!attrs) return undefined;
    if (includeTools && attrs[`tools:${name}`] !== undefined) {
        return attrs[`tools:${name}`];
    }
    if (attrs[`android:${name}`] !== undefined) return attrs[`android:${name}`];
    if (attrs[`app:${name}`] !== undefined) return attrs[`app:${name}`];
    return attrs[name];
}

export function cleanId(rawId) {
    if (!rawId) return '';
    return String(rawId).replace(/^@\+?id\//, '').replace(/^@android:id\//, '');
}

/**
 * Safely merges extra CSS declarations and/or class names onto the OPENING root tag
 * of a rendered HTML fragment (never mutating nested SVG or child attributes).
 */
export function patchRootElement(html, { addClasses = '', prependStyle = '', appendStyle = '', addAttrs = '' } = {}) {
    if (!html || typeof html !== 'string') return html || '';

    const match = html.match(/^(\s*<[a-zA-Z][\w-]*)([^>]*?)(\s*\/?>)/);
    if (!match) return html;

    const tagStart = match[1];
    let attrs = match[2];
    const tagEnd = match[3];
    const rest = html.slice(match[0].length);

    if (addClasses) {
        if (/\sclass="([^"]*)"/.test(attrs)) {
            attrs = attrs.replace(/\sclass="([^"]*)"/, (_, existing) => ` class="${existing} ${addClasses}"`);
        } else {
            attrs += ` class="${addClasses}"`;
        }
    }

    if (prependStyle || appendStyle) {
        if (/\sstyle="([^"]*)"/.test(attrs)) {
            attrs = attrs.replace(/\sstyle="([^"]*)"/, (_, existing) => {
                const parts = [prependStyle.trim(), existing.trim(), appendStyle.trim()].filter(Boolean);
                return ` style="${parts.join(' ')}"`;
            });
        } else {
            const parts = [prependStyle.trim(), appendStyle.trim()].filter(Boolean);
            attrs += ` style="${parts.join(' ')}"`;
        }
    }

    if (addAttrs) {
        attrs += ` ${addAttrs.trim()}`;
    }

    return `${tagStart}${attrs}${tagEnd}${rest}`;
}

export function mergeRootStyles(html, extraStyle, prepend = true) {
    return patchRootElement(html, prepend ? { prependStyle: extraStyle } : { appendStyle: extraStyle });
}
