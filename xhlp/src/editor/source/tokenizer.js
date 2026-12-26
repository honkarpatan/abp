/**
 * Lightweight, offset-preserving XML tokenizer.
 * Handles <?xml?>, <!--comments-->, <![CDATA[...]]>, <!DOCTYPE>, self-closing tags,
 * single/double-quoted multi-line attributes, and CRLF line endings.
 */

export function tokenizeXml(xml) {
    const src = String(xml || '');
    const tokens = [];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[\s\S]*?>|<\/([a-zA-Z_][\w:.-]*)\s*>|<([a-zA-Z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;

    let match;
    while ((match = re.exec(src)) !== null) {
        const raw = match[0];
        const start = match.index;
        const end = start + raw.length;

        if (raw.startsWith('<!--')) {
            tokens.push({ type: 'comment', raw, start, end });
        } else if (raw.startsWith('<?')) {
            tokens.push({ type: 'pi', raw, start, end });
        } else if (raw.startsWith('<![CDATA[')) {
            tokens.push({ type: 'cdata', raw, start, end });
        } else if (raw.startsWith('<!')) {
            tokens.push({ type: 'doctype', raw, start, end });
        } else if (match[1]) {
            tokens.push({ type: 'close', tag: match[1], raw, start, end });
        } else {
            const tag = match[2];
            const rawAttrs = match[3] || '';
            const selfClosing = match[4] === '/';
            const rawAttrsStart = start + 1 + tag.length;
            const rawAttrsEnd = rawAttrsStart + rawAttrs.length;
            tokens.push({
                type: 'open',
                tag,
                raw,
                rawAttrs,
                rawAttrsStart,
                rawAttrsEnd,
                selfClosing,
                start,
                end,
            });
        }
    }

    return tokens;
}

export function parseAttrOffsets(rawAttrs, baseOffset = 0) {
    const attrs = {};
    const ranges = {};
    const re = /(\s+)([a-zA-Z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(rawAttrs)) !== null) {
        const ws = m[1];
        const name = m[2];
        const val = m[4] !== undefined ? m[4] : m[5];
        attrs[name] = val;
        ranges[name] = {
            fullStart: baseOffset + m.index,
            fullEnd: baseOffset + m.index + m[0].length,
            wsStart: baseOffset + m.index,
            nameStart: baseOffset + m.index + ws.length,
            valStart: baseOffset + m.index + m[0].indexOf(m[3]) + 1,
            valEnd: baseOffset + m.index + m[0].length - 1,
            quote: m[3][0],
        };
    }
    return { attrs, ranges };
}
