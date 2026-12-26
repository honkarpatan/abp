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
 * Finds the start index of the first real opening element tag, skipping leading
 * whitespace, HTML comments, <style>...</style>, and <script>...</script> blocks.
 * Prevents EditText/ProgressBar <style> blocks from receiving display:flex or data-xhlp-path.
 */
export function findOpeningRootOffset(html) {
    if (!html || typeof html !== 'string') return 0;
    let i = 0;
    const len = html.length;
    while (i < len) {
        const ws = html.slice(i).match(/^\s+/);
        if (ws) { i += ws[0].length; continue; }
        if (html.startsWith('<!--', i)) {
            const end = html.indexOf('-->', i + 4);
            if (end === -1) break;
            i = end + 3;
            continue;
        }
        const styleOrScript = html.slice(i).match(/^<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/i);
        if (styleOrScript) {
            i += styleOrScript[0].length;
            continue;
        }
        break;
    }
    return i;
}

/**
 * Safely merges extra CSS declarations and/or class names onto the OPENING root tag
 * of a rendered HTML fragment (never mutating leading <style>/<script>, nested SVG, or child attributes).
 */
export function patchRootElement(html, { addClasses = '', prependStyle = '', appendStyle = '', addAttrs = '' } = {}) {
    if (!html || typeof html !== 'string') return html || '';

    const offset = findOpeningRootOffset(html);
    const prefix = html.slice(0, offset);
    const tail = html.slice(offset);
    const match = tail.match(/^(<[a-zA-Z][\w:-]*)([^>]*?)(\s*\/?>)/);
    if (!match) return html;

    const tagStart = match[1];
    let attrs = match[2];
    const tagEnd = match[3];
    const rest = tail.slice(match[0].length);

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

    return `${prefix}${tagStart}${attrs}${tagEnd}${rest}`;
}

export function mergeRootStyles(html, extraStyle, prepend = true) {
    return patchRootElement(html, prepend ? { prependStyle: extraStyle } : { appendStyle: extraStyle });
}
