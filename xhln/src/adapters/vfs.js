/**
 * Pluggable Virtual FileSystem (VFS) interface for xhlp.
 *
 * Host environments (Browser, Android WebView, Acode, VS Code, Node.js, Electron,
 * IndexedDB, REST API, ZIP archive) implement this tiny contract so the engine
 * never couples itself to any single storage layer.
 *
 * Minimal adapter shape:
 * {
 *   exists(path): Promise<boolean>,
 *   readFile(path, encoding?): Promise<string | ArrayBuffer | Uint8Array>,
 *   listDir?(dirPath): Promise<Array<string | { name: string }>>,
 *   toDisplayUrl?(path, ext?): Promise<string | null>,
 *   normalizePath?(inputPath): string,
 *   joinPath?(...segments): string
 * }
 */

/**
 * Normalizes path separators and collapses duplicate slashes while preserving URL schemes.
 */
export function normalizePath(input) {
    if (!input || typeof input !== 'string') return '';
    let value = input.trim().replace(/\\/g, '/');

    const schemeMatch = value.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)(.*)$/);
    if (schemeMatch) {
        const scheme = schemeMatch[1];
        const rest = schemeMatch[2].replace(/\/+/g, '/');
        return scheme + rest.replace(/\/$/, '');
    }

    value = value.replace(/\/+/g, '/');
    if (value.length > 1) value = value.replace(/\/$/, '');
    return value;
}

/**
 * Joins path segments safely without duplicating slashes or corrupting URI schemes.
 */
export function joinPath(...segments) {
    const parts = segments.filter((s) => typeof s === 'string' && s.length > 0);
    if (parts.length === 0) return '';
    const raw = parts
        .map((part, idx) => {
            const p = part.replace(/\\/g, '/');
            if (idx === 0) return p.replace(/\/+$/, '');
            return p.replace(/^\/+|\/+$/g, '');
        })
        .filter((p, idx) => idx === 0 || p.length > 0)
        .join('/');
    return normalizePath(raw);
}

/**
 * Converts raw binary bytes (Uint8Array / ArrayBuffer / binary string) into a base64 data URL.
 * Safe in both browsers, Android WebView, and Node.js.
 */
export function bytesToDataUrl(data, mimeType = 'application/octet-stream') {
    if (!data) return null;
    if (typeof data === 'string' && data.startsWith('data:')) return data;

    let bytes;
    if (data instanceof Uint8Array) {
        bytes = data;
    } else if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) {
        bytes = new Uint8Array(data);
    } else if (typeof data === 'string') {
        bytes = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++) {
            bytes[i] = data.charCodeAt(i) & 0xff;
        }
    } else {
        return null;
    }

    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
        return `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`;
    }

    if (typeof btoa === 'function') {
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        return `data:${mimeType};base64,${btoa(binary)}`;
    }

    return null;
}

export function mimeTypeFromExt(ext) {
    const clean = String(ext || '').toLowerCase().replace(/^\./, '');
    switch (clean) {
        case 'png': return 'image/png';
        case 'jpg':
        case 'jpeg': return 'image/jpeg';
        case 'webp': return 'image/webp';
        case 'gif': return 'image/gif';
        case 'svg': return 'image/svg+xml';
        case 'ttf': return 'font/ttf';
        case 'otf': return 'font/otf';
        case 'woff': return 'font/woff';
        case 'woff2': return 'font/woff2';
        case 'xml': return 'application/xml';
        default: return 'application/octet-stream';
    }
}

/**
 * Empty no-op filesystem used when rendering pure XML strings with no project storage.
 */
export const nullFS = Object.freeze({
    name: 'null',
    async exists() { return false; },
    async readFile() { return null; },
    async listDir() { return []; },
    async toDisplayUrl() { return null; },
    normalizePath,
    joinPath
});

/**
 * Validates and wraps any user-provided filesystem adapter (or legacy fs-like function).
 */
export function normalizeFSAdapter(adapter) {
    if (!adapter) return nullFS;

    // Also allow passing an Acode-style fs(path) factory directly for zero-friction migration
    if (typeof adapter === 'function') {
        return {
            name: 'function-fs',
            normalizePath,
            joinPath,
            async exists(targetPath) {
                try {
                    return Boolean(await adapter(targetPath).exists());
                } catch {
                    return false;
                }
            },
            async readFile(targetPath, encoding = 'utf-8') {
                return await adapter(targetPath).readFile(encoding);
            },
            async listDir(dirPath) {
                const entry = adapter(dirPath);
                if (typeof entry.lsDir === 'function') {
                    const list = await entry.lsDir();
                    return (list || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).filter(Boolean);
                }
                return [];
            },
            async toDisplayUrl(targetPath, ext) {
                try {
                    const entry = adapter(targetPath);
                    const dataUrl = await entry.readFile('dataurl');
                    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) return dataUrl;
                } catch {
                    // Fallback to arraybuffer
                }
                try {
                    const buf = await adapter(targetPath).readFile('arraybuffer');
                    return bytesToDataUrl(buf, mimeTypeFromExt(ext));
                } catch {
                    return null;
                }
            }
        };
    }

    if (typeof adapter.exists !== 'function' || typeof adapter.readFile !== 'function') {
        throw new TypeError('xhlp FileSystemAdapter must implement async exists(path) and readFile(path, encoding).');
    }

    return {
        name: adapter.name || 'custom',
        normalizePath: typeof adapter.normalizePath === 'function' ? adapter.normalizePath.bind(adapter) : normalizePath,
        joinPath: typeof adapter.joinPath === 'function' ? adapter.joinPath.bind(adapter) : joinPath,
        exists: adapter.exists.bind(adapter),
        readFile: adapter.readFile.bind(adapter),
        listDir: typeof adapter.listDir === 'function' ? adapter.listDir.bind(adapter) : async () => [],
        toDisplayUrl: typeof adapter.toDisplayUrl === 'function' ? adapter.toDisplayUrl.bind(adapter) : async () => null
    };
}
