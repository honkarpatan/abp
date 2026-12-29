import { LogManager } from '../core/LogManager.js';
import { joinPath, normalizeFSAdapter } from '../adapters/vfs.js';
import { createDOMParser } from './domParser.js';

/**
 * Parses Android styles.xml / themes.xml including values-night qualifiers,
 * through any pluggable FileSystemAdapter and universal DOMParser.
 */
export class StyleParser {
    constructor(fsAdapter = null) {
        this.styles = new Map();
        this.fs = normalizeFSAdapter(fsAdapter);
        this.TAG = 'StyleParser';
    }

    setFS(fsAdapter) {
        this.fs = normalizeFSAdapter(fsAdapter);
    }

    async parse(resPath, options = {}) {
        if (!resPath) return;
        const fs = options.fs ? normalizeFSAdapter(options.fs) : this.fs;
        const folders = Array.isArray(options.folders) && options.folders.length > 0
            ? options.folders
            : (options.isDark ? ['values', 'values-night'] : ['values']);
        const defaultFiles = ['styles.xml', 'themes.xml'];

        for (const folder of folders) {
            let files = defaultFiles;
            if (typeof options.listValuesFiles === 'function') {
                const discovered = await options.listValuesFiles(folder);
                if (discovered && discovered.length > 0) files = discovered;
            }

            for (const file of files) {
                const filePath = joinPath(resPath, folder, file);
                try {
                    const exists = await fs.exists(filePath).catch(() => false);
                    if (exists || fs.name === 'acode') {
                        const content = await fs.readFile(filePath, 'utf-8');
                        if (content) this._parseContent(content);
                    }
                } catch (e) {
                    LogManager.e(this.TAG, `Error reading ${folder}/${file}: ${e.message}`);
                }
            }
        }

        LogManager.i(this.TAG, `Parsing complete. Total styles loaded: ${this.styles.size}`);
    }

    _parseContent(xmlString) {
        if (!xmlString) return;
        const cleanXml = String(xmlString)
            .replace(/<\?xml[\s\S]*?\?>/g, '')
            .replace(/<!--[\s\S]*?-->/g, '');

        const parser = createDOMParser();
        const doc = parser.parseFromString(cleanXml, 'text/xml');
        const errorNode = doc.querySelector ? doc.querySelector('parsererror') : doc.getElementsByTagName('parsererror')[0];
        if (errorNode) {
            LogManager.e(this.TAG, `XML Parse Error: ${errorNode.textContent}`);
            return;
        }

        const styleTags = doc.getElementsByTagName('style');
        for (let i = 0; i < styleTags.length; i++) {
            const styleEl = styleTags[i];
            const name = styleEl.getAttribute('name');
            if (!name) continue;

            let parent = styleEl.getAttribute('parent');
            if (!parent && name.includes('.')) {
                parent = name.substring(0, name.lastIndexOf('.'));
            }

            const existing = this.styles.get(name);
            const items = existing ? { ...existing.items } : {};
            const itemTags = styleEl.getElementsByTagName('item');

            for (let j = 0; j < itemTags.length; j++) {
                const itemEl = itemTags[j];
                const rawName = itemEl.getAttribute('name');
                if (!rawName) continue;
                const attrName = rawName.replace(/^android:/, '');
                items[attrName] = itemEl.textContent?.trim() || '';
            }

            this.styles.set(name, { parent: parent || existing?.parent || null, items });
        }
    }

    getStyle(name) {
        if (!name) return null;
        const cleanName = name.replace(/^@style\//, '').replace(/^@android:style\//, '');
        return this.styles.get(cleanName) || null;
    }

    getStyleNames() {
        return Array.from(this.styles.keys());
    }
}