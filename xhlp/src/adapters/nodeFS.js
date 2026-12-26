import fs from 'node:fs/promises';
import path from 'node:path';
import { bytesToDataUrl, joinPath, mimeTypeFromExt, normalizePath } from './vfs.js';

/**
 * Node.js filesystem adapter for xhlp (exported separately via `xhlp/node`).
 * Keeps Node built-ins completely out of the browser / Android WebView main bundle.
 */
export function createNodeFS(options = {}) {
    const baseDir = options.baseDir ? path.resolve(options.baseDir) : null;

    const toLocalPath = (targetPath) => {
        if (!targetPath) return '';
        let p = String(targetPath);
        if (p.startsWith('file://')) p = p.slice('file://'.length);
        if (baseDir && !path.isAbsolute(p)) {
            return path.resolve(baseDir, p);
        }
        return path.normalize(p);
    };

    return {
        name: 'node',
        normalizePath,
        joinPath,

        async exists(targetPath) {
            const local = toLocalPath(targetPath);
            if (!local) return false;
            try {
                await fs.access(local);
                return true;
            } catch {
                return false;
            }
        },

        async readFile(targetPath, encoding = 'utf-8') {
            const local = toLocalPath(targetPath);
            if (!local) return null;

            if (encoding === 'dataurl') {
                const buf = await fs.readFile(local);
                const ext = path.extname(local).slice(1);
                return bytesToDataUrl(buf, mimeTypeFromExt(ext));
            }

            if (encoding === 'arraybuffer' || encoding === 'binary') {
                const buf = await fs.readFile(local);
                return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
            }

            return await fs.readFile(local, 'utf-8');
        },

        async listDir(dirPath) {
            const local = toLocalPath(dirPath);
            if (!local) return [];
            try {
                return await fs.readdir(local);
            } catch {
                return [];
            }
        },

        async toDisplayUrl(targetPath, ext) {
            const local = toLocalPath(targetPath);
            if (!local) return null;
            try {
                const buf = await fs.readFile(local);
                const resolvedExt = ext || path.extname(local).slice(1);
                return bytesToDataUrl(buf, mimeTypeFromExt(resolvedExt));
            } catch {
                return null;
            }
        }
    };
}
