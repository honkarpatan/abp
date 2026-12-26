import { bytesToDataUrl, joinPath, mimeTypeFromExt, normalizePath } from './vfs.js';

/**
 * Acode editor filesystem adapter for xhlp (exported via `xhlp/adapters/acode`).
 * Keeps Acode-specific storage APIs (fsOperation, content://primary:, toInternalUrl)
 * completely decoupled from the core xhlp engine.
 */
export function createAcodeFS(deps = {}) {
    const acodeRef = deps.acode || (typeof globalThis !== 'undefined' ? globalThis.acode : null);
    const fsFactory = deps.fs || (acodeRef ? acodeRef.require('fs') || acodeRef.require('fsOperation') : null);
    const toInternalUrl = deps.toInternalUrl || (acodeRef ? (() => {
        try { return acodeRef.require('toInternalUrl'); } catch { return null; }
    })() : null);

    const normalizeAcodePath = (uri) => {
        if (!uri) return '';
        let value = String(uri);
        if (value.includes('primary:') || /primary%3a/i.test(value)) {
            const decoded = decodeURIComponent(value);
            const parts = decoded.split('primary:');
            if (parts.length > 1) {
                const rel = parts.pop().replace(/^\/+/, '');
                value = `/storage/emulated/0/${rel}`;
            }
        }
        return normalizePath(value);
    };

    const ensureFileUri = (targetPath) => {
        const clean = normalizeAcodePath(targetPath);
        if (!clean) return '';
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)) return clean;
        return clean.startsWith('/') ? `file://${clean}` : clean;
    };

    return {
        name: 'acode',
        normalizePath: normalizeAcodePath,
        joinPath,

        async exists(targetPath) {
            if (!fsFactory || !targetPath) return false;
            try {
                return Boolean(await fsFactory(ensureFileUri(targetPath)).exists());
            } catch {
                return false;
            }
        },

        async readFile(targetPath, encoding = 'utf-8') {
            if (!fsFactory || !targetPath) return null;
            return await fsFactory(ensureFileUri(targetPath)).readFile(encoding);
        },

        async listDir(dirPath) {
            if (!fsFactory || !dirPath) return [];
            try {
                const dir = fsFactory(ensureFileUri(dirPath));
                if (typeof dir.lsDir !== 'function') return [];
                const entries = await dir.lsDir();
                return (entries || [])
                    .map((entry) => (typeof entry === 'string' ? entry : entry?.name || ''))
                    .filter(Boolean);
            } catch {
                return [];
            }
        },

        async toDisplayUrl(targetPath, ext) {
            if (!fsFactory || !targetPath) return null;
            const fileUri = ensureFileUri(targetPath);

            if (typeof toInternalUrl === 'function') {
                try {
                    const internal = await toInternalUrl(fileUri);
                    if (internal) return internal;
                } catch {
                    // Fallback below
                }
            }

            try {
                const dataUrl = await fsFactory(fileUri).readFile('dataurl');
                if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) return dataUrl;
            } catch {
                // Fallback below
            }

            try {
                const buffer = await fsFactory(fileUri).readFile('arraybuffer');
                return bytesToDataUrl(buffer, mimeTypeFromExt(ext || fileUri.split('.').pop()));
            } catch {
                return null;
            }
        }
    };
}
