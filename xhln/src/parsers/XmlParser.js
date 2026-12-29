import { LogManager } from '../core/LogManager.js';
import { createDOMParser } from './domParser.js';

/**
 * Namespace-safe Android XML AST parser.
 * Preserves attribute VALUES (such as @android:drawable/*, @android:color/*)
 * and keeps tools:* attributes distinct from android:* / app:* attributes.
 */
export class XmlParser {
    parse(xmlString) {
        const TAG = 'XmlParser';

        if (!xmlString || xmlString.trim() === '') {
            LogManager.w(TAG, 'Empty or null XML string provided.');
            return null;
        }

        try {
            const cleanXml = xmlString
                .replace(/<\?xml[\s\S]*?\?>/g, '')
                .replace(/<!--[\s\S]*?-->/g, '')
                .trim();

            const parser = createDOMParser();
            const doc = parser.parseFromString(cleanXml, 'text/xml');

            const errorNode = doc.querySelector ? doc.querySelector('parsererror') : doc.getElementsByTagName('parsererror')[0];
            if (errorNode) {
                LogManager.e(TAG, `DOMParser Error: ${errorNode.textContent}`);
                throw new Error('Invalid XML Structure');
            }

            if (!doc.documentElement) {
                throw new Error('Missing root XML element');
            }

            return this._elementToNode(doc.documentElement);
        } catch (e) {
            LogManager.e(TAG, `Exception: ${e.message}`);
            return {
                type: 'TextView',
                attributes: {
                    'android:text': `XML Error: ${e.message}`,
                    'android:textColor': '#FF0000',
                    'android:gravity': 'center'
                },
                children: []
            };
        }
    }

    _elementToNode(element) {
        if (!element) return null;

        const node = {
            type: element.tagName,
            attributes: {},
            children: []
        };

        if (element.attributes) {
            for (let i = 0; i < element.attributes.length; i++) {
                const attr = element.attributes[i];
                const name = attr.name;
                // Skip xmlns declarations from runtime attributes
                if (name === 'xmlns' || name.startsWith('xmlns:')) continue;

                // Preserve full namespaced key (so tools:text never clobbers android:text
                // and @android:drawable/ values are NEVER corrupted).
                node.attributes[name] = attr.value;

                // Also mirror unprefixed alias for android:/app: only when not already set
                // so legacy renderers reading attr.foo continue to work cleanly.
                if (name.startsWith('android:') || name.startsWith('app:')) {
                    const bare = name.slice(name.indexOf(':') + 1);
                    if (node.attributes[bare] === undefined) {
                        node.attributes[bare] = attr.value;
                    }
                }
            }
        }

        const childList = element.children || element.childNodes;
        if (childList) {
            for (let i = 0; i < childList.length; i++) {
                const child = childList[i];
                if (child.nodeType !== undefined && child.nodeType !== 1) continue;
                const childNode = this._elementToNode(child);
                if (childNode) node.children.push(childNode);
            }
        }

        return node;
    }
}