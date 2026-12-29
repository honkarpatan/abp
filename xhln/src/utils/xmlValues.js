/**
 * Helpers for unescaping Android XML string resources and parsing auxiliary
 * res/values/*.xml entries (integers, bools, arrays, plurals).
 */

export function unescapeAndroidString(raw) {
    if (raw === null || raw === undefined) return '';
    return String(raw)
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"')
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\\\/g, '\\')
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extracts integer, bool, string-array, integer-array, and plurals maps
 * from a parsed DOM XML Document of a values/*.xml file.
 */
export function parseExtraValues(xmlDoc, target = {}) {
    if (!xmlDoc) return target;
    target.integers = target.integers || new Map();
    target.bools = target.bools || new Map();
    target.arrays = target.arrays || new Map();
    target.plurals = target.plurals || new Map();

    const intNodes = xmlDoc.getElementsByTagName('integer');
    for (let i = 0; i < intNodes.length; i++) {
        const name = intNodes[i].getAttribute('name');
        if (name) target.integers.set(name, intNodes[i].textContent?.trim() || '0');
    }

    const boolNodes = xmlDoc.getElementsByTagName('bool');
    for (let i = 0; i < boolNodes.length; i++) {
        const name = boolNodes[i].getAttribute('name');
        if (name) target.bools.set(name, (boolNodes[i].textContent?.trim() || 'false') === 'true');
    }

    for (const tag of ['string-array', 'integer-array', 'array']) {
        const arrNodes = xmlDoc.getElementsByTagName(tag);
        for (let i = 0; i < arrNodes.length; i++) {
            const name = arrNodes[i].getAttribute('name');
            if (!name) continue;
            const items = [];
            const itemEls = arrNodes[i].getElementsByTagName('item');
            for (let j = 0; j < itemEls.length; j++) {
                items.push(unescapeAndroidString(itemEls[j].textContent?.trim() || ''));
            }
            target.arrays.set(name, items);
        }
    }

    const pluralNodes = xmlDoc.getElementsByTagName('plurals');
    for (let i = 0; i < pluralNodes.length; i++) {
        const name = pluralNodes[i].getAttribute('name');
        if (!name) continue;
        const map = {};
        const itemEls = pluralNodes[i].getElementsByTagName('item');
        for (let j = 0; j < itemEls.length; j++) {
            const qty = itemEls[j].getAttribute('quantity') || 'other';
            map[qty] = unescapeAndroidString(itemEls[j].textContent?.trim() || '');
        }
        target.plurals.set(name, map);
    }

    return target;
}

/**
 * Strips only safe formatting HTML tags or preserves basic <b>/<i>/<u>/<span>/<br> tags.
 */
export function sanitizeInlineFormatting(escapedText) {
    return escapedText
        .replace(/&lt;(\/?)(b|i|u|strong|em)&gt;/gi, '<$1$2>')
        .replace(/&lt;br\s*\/?&gt;/gi, '<br/>');
}
