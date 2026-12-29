// strings.xml parser with Android escape & inline span support
import { LogManager } from '../core/LogManager.js';
import { unescapeAndroidString } from '../utils/xmlValues.js';

export class StringParser {
    /**
     * Parse strings.xml content
     * @param {Document} xmlDoc - The DOM object of strings.xml
     * @returns {Map<string, string>} Map of string names to values
     */
    parse(xmlDoc) {
        const TAG = 'StringParser';
        const strings = new Map();

        if (!xmlDoc) {
            LogManager.w(TAG, 'XML Document is null. Returning empty map.');
            return strings;
        }

        const stringElements = xmlDoc.getElementsByTagName('string');
        for (let i = 0; i < stringElements.length; i++) {
            const el = stringElements[i];
            const name = el.getAttribute('name');
            if (!name) {
                LogManager.w(TAG, `Skipped string element at index ${i} (missing name attribute)`);
                continue;
            }
            const value = unescapeAndroidString(this._extractText(el));
            strings.set(name, value);
        }

        LogManager.i(TAG, `Finished parsing. Total strings: ${strings.size}`);
        return strings;
    }

    _extractText(el) {
        if (!el.childNodes || el.childNodes.length === 0) return el.textContent || '';
        let out = '';
        for (let i = 0; i < el.childNodes.length; i++) {
            const node = el.childNodes[i];
            if (node.nodeType === 3 || node.nodeType === 4) {
                out += node.nodeValue || '';
            } else if (node.nodeType === 1) {
                const tag = String(node.tagName || '').toLowerCase();
                if (['b', 'i', 'u', 'strong', 'em'].includes(tag)) {
                    out += `<${tag}>${this._extractText(node)}</${tag}>`;
                } else if (tag === 'br') {
                    out += '<br/>';
                } else {
                    out += this._extractText(node);
                }
            }
        }
        return out;
    }
}