import { bytesToDataUrl, joinPath, mimeTypeFromExt, normalizePath } from './vfs.js';

/**
 * In-memory Virtual FileSystem adapter for xhlp.
 * Works identically in browsers, Android WebView, Node.js, and unit tests.
 *
 * Accepts a plain object `{ '/app/src/main/res/values/strings.xml': '<resources>...' }`
 * or a `Map<string, string | Uint8Array | ArrayBuffer>`.
 */
export function createMemoryFS(initialFiles = {}) {
    const files = new Map();

    const setFile = (filePath, content) => {
        const key = normalizePath(filePath);
        if (!key) return;
        files.set(key, content);
    };

    if (initialFiles instanceof Map) {
        for (const [k, v] of initialFiles.entries()) {
            setFile(k, v);
        }
    } else if (initialFiles && typeof initialFiles === 'object') {
        for (const [k, v] of Object.entries(initialFiles)) {
            setFile(k, v);
        }
    }

    const resolveKey = (targetPath) => {
        const clean = normalizePath(targetPath);
        if (files.has(clean)) return clean;
        const stripped = clean.replace(/^file:\/\//, '');
        if (files.has(stripped)) return stripped;
        const withScheme = `file://${stripped}`;
        if (files.has(withScheme)) return withScheme;
        return null;
    };

    const isDirPrefix = (dirPath) => {
        const clean = normalizePath(dirPath).replace(/^file:\/\//, '');
        const prefix = clean.endsWith('/') ? clean : `${clean}/`;
        for (const rawKey of files.keys()) {
            const key = rawKey.replace(/^file:\/\//, '');
            if (key.startsWith(prefix)) return true;
        }
        return false;
    };

    return {
        name: 'memory',
        normalizePath,
        joinPath,

        async exists(targetPath) {
            if (!targetPath) return false;
            return resolveKey(targetPath) !== null || isDirPrefix(targetPath);
        },

        async readFile(targetPath, encoding = 'utf-8') {
            const key = resolveKey(targetPath);
            if (!key) return null;
            const value = files.get(key);

            if (encoding === 'dataurl') {
                if (typeof value === 'string' && value.startsWith('data:')) return value;
                const ext = key.split('.').pop() || '';
                const mime = mimeTypeFromExt(ext);
                if (typeof value === 'string') {
                    const bytes = new TextEncoder().encode(value);
                    return bytesToDataUrl(bytes, mime);
                }
                return bytesToDataUrl(value, mime);
            }

            if (encoding === 'arraybuffer' || encoding === 'binary') {
                if (value instanceof ArrayBuffer) return value;
                if (value instanceof Uint8Array) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
                if (typeof value === 'string') return new TextEncoder().encode(value).buffer;
                return null;
            }

            if (typeof value === 'string') return value;
            if (value instanceof Uint8Array) return new TextDecoder('utf-8').decode(value);
            if (value instanceof ArrayBuffer) return new TextDecoder('utf-8').decode(new Uint8Array(value));
            return value == null ? null : String(value);
        },

        async listDir(dirPath) {
            const clean = normalizePath(dirPath).replace(/^file:\/\//, '');
            const prefix = clean.endsWith('/') ? clean : `${clean}/`;
            const entries = new Set();

            for (const rawKey of files.keys()) {
                const key = rawKey.replace(/^file:\/\//, '');
                if (!key.startsWith(prefix)) continue;
                const rest = key.slice(prefix.length);
                const firstSegment = rest.split('/')[0];
                if (firstSegment) entries.add(firstSegment);
            }
            return Array.from(entries);
        },

        async toDisplayUrl(targetPath, ext) {
            const key = resolveKey(targetPath);
            if (!key) return null;
            const value = files.get(key);
            if (typeof value === 'string' && (value.startsWith('data:') || value.startsWith('http://') || value.startsWith('https://') || value.startsWith('blob:'))) {
                return value;
            }
            const resolvedExt = ext || key.split('.').pop() || '';
            return bytesToDataUrl(value, mimeTypeFromExt(resolvedExt));
        },

        // Convenience mutators for interactive hosts, live editors, and tests
        set(filePath, content) {
            setFile(filePath, content);
            return this;
        },

        setMany(entries = {}) {
            if (entries instanceof Map) {
                for (const [k, v] of entries.entries()) setFile(k, v);
            } else {
                for (const [k, v] of Object.entries(entries)) setFile(k, v);
            }
            return this;
        },

        delete(filePath) {
            return files.delete(normalizePath(filePath));
        },

        clear() {
            files.clear();
        },

        listFiles() {
            return Array.from(files.keys());
        }
    };
}
