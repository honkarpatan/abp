/**
 * Universal XML DOMParser helper for xhlp.
 * Uses native globalThis.DOMParser in browsers and Android WebView,
 * with a zero-dependency built-in fallback for Node.js / SSR / tests.
 */

function decodeEntities(str) {
    return String(str)
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}

function makeErrorDoc(message) {
    const errNode = { textContent: message };
    return {
        documentElement: null,
        querySelector: (sel) => (sel === 'parsererror' ? errNode : null),
        getElementsByTagName: (name) => (name === 'parsererror' ? [errNode] : [])
    };
}

function parseAttributes(rawAttrs) {
    const attrs = [];
    const attrRe = /([a-zA-Z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let match;
    while ((match = attrRe.exec(rawAttrs || '')) !== null) {
        const value = match[2] !== undefined ? match[2] : match[3];
        attrs.push({ name: match[1], value: decodeEntities(value) });
    }
    return attrs;
}

function makeElement(tagName, attrs) {
    return {
        nodeType: 1,
        tagName,
        nodeName: tagName,
        attributes: attrs,
        childNodes: [],
        children: [],
        getAttribute(name) {
            const found = attrs.find((a) => a.name === name);
            return found ? found.value : null;
        },
        hasAttribute(name) {
            return attrs.some((a) => a.name === name);
        },
        get textContent() {
            return this.childNodes
                .map((c) => (c.nodeType === 3 || c.nodeType === 4 ? c.nodeValue : c.textContent))
                .join('');
        },
        getElementsByTagName(name) {
            const out = [];
            const walk = (node) => {
                for (const child of node.children || []) {
                    if (name === '*' || child.tagName === name) out.push(child);
                    walk(child);
                }
            };
            walk(this);
            return out;
        },
        querySelector(sel) {
            if (!sel) return null;
            return this.getElementsByTagName(sel)[0] || null;
        }
    };
}

function fallbackParseXml(source) {
    if (!source || typeof source !== 'string') {
        return makeErrorDoc('Empty XML input');
    }

    const cleaned = source
        .replace(/^\uFEFF/, '')
        .replace(/<\?xml[\s\S]*?\?>/g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .trim();

    if (!cleaned || !cleaned.startsWith('<')) {
        return makeErrorDoc('XML must start with an element tag');
    }

    const rootContainer = { tagName: '#doc', childNodes: [], children: [] };
    const stack = [rootContainer];
    const tokenRe = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/)?([a-zA-Z_][\w.:-]*)([^>]*?)(\/?)>|([^<]+)/g;
    let match;

    while ((match = tokenRe.exec(cleaned)) !== null) {
        if (match[1] !== undefined) {
            stack[stack.length - 1].childNodes.push({ nodeType: 4, nodeValue: match[1] });
            continue;
        }
        if (match[6] !== undefined) {
            stack[stack.length - 1].childNodes.push({ nodeType: 3, nodeValue: decodeEntities(match[6]) });
            continue;
        }

        const closing = Boolean(match[2]);
        const tagName = match[3];
        const rawAttrs = match[4] || '';
        const selfClosing = match[5] === '/';

        if (closing) {
            if (stack.length <= 1) {
                return makeErrorDoc(`Unexpected closing tag </${tagName}>`);
            }
            const top = stack[stack.length - 1];
            if (top.tagName !== tagName) {
                return makeErrorDoc(`Mismatched closing tag </${tagName}> (expected </${top.tagName}>)`);
            }
            stack.pop();
            continue;
        }

        const el = makeElement(tagName, parseAttributes(rawAttrs));
        const parent = stack[stack.length - 1];
        parent.children.push(el);
        parent.childNodes.push(el);
        if (!selfClosing) {
            stack.push(el);
        }
    }

    if (stack.length !== 1) {
        const unclosed = stack[stack.length - 1];
        return makeErrorDoc(`Unclosed tag <${unclosed.tagName}>`);
    }

    const root = rootContainer.children[0] || null;
    if (!root) {
        return makeErrorDoc('Missing root XML element');
    }

    return {
        documentElement: root,
        querySelector: (sel) => (sel === 'parsererror' ? null : root.querySelector(sel)),
        getElementsByTagName: (name) => {
            if (name === 'parsererror') return [];
            const out = [];
            if (name === '*' || root.tagName === name) out.push(root);
            out.push(...root.getElementsByTagName(name));
            return out;
        }
    };
}

/**
 * Returns a DOMParser-compatible instance working in both browsers/WebView and Node.js.
 */
export function createDOMParser() {
    if (typeof globalThis.DOMParser === 'function') {
        return new globalThis.DOMParser();
    }
    return {
        parseFromString(str) {
            return fallbackParseXml(str);
        }
    };
}

export function parseXmlDocument(xmlString) {
    return createDOMParser().parseFromString(xmlString, 'text/xml');
}
