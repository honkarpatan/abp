import { LogManager } from '../core/LogManager.js';
import { joinPath, normalizeFSAdapter } from '../adapters/vfs.js';

/**
 * Parses AndroidManifest.xml through a pluggable FileSystemAdapter.
 */
export class ManifestParser {
    constructor(fsAdapter = null) {
        this.fs = normalizeFSAdapter(fsAdapter);
    }

    setFS(fsAdapter) {
        this.fs = normalizeFSAdapter(fsAdapter);
    }

    async _readManifest(projectRoot, fsOverride = null) {
        const fs = fsOverride ? normalizeFSAdapter(fsOverride) : this.fs;
        if (!projectRoot) return '';
        const candidates = [
            joinPath(projectRoot, 'app/src/main/AndroidManifest.xml'),
            joinPath(projectRoot, 'src/main/AndroidManifest.xml'),
            joinPath(projectRoot, 'AndroidManifest.xml')
        ];
        for (const candidate of candidates) {
            try {
                const exists = await fs.exists(candidate).catch(() => false);
                if (exists || fs.name === 'acode') {
                    const content = String((await fs.readFile(candidate, 'utf-8')) || '');
                    if (content) return content;
                }
            } catch (e) {
                LogManager.v('ManifestParser', `Manifest check skipped for ${candidate}: ${e.message}`);
            }
        }
        return '';
    }

    async getAppTheme(projectRoot, fsOverride = null) {
        const TAG = 'ManifestParser';
        if (!projectRoot) return null;

        LogManager.d(TAG, `Attempting to resolve App Theme from project: ${projectRoot}`);

        try {
            const content = await this._readManifest(projectRoot, fsOverride);
            if (!content) return null;

            const match = content.match(/android:theme\s*=\s*"(@style\/[\w.]+)"/);
            if (match) {
                LogManager.i(TAG, `Theme detected: ${match[1]}`);
                return match[1];
            }
            LogManager.w(TAG, 'android:theme attribute not found in Manifest.');
        } catch (e) {
            LogManager.e(TAG, `Exception during theme parsing: ${e.message}`);
        }
        return null;
    }

    async getAppLabel(projectRoot, fsOverride = null) {
        if (!projectRoot) return null;
        try {
            const content = await this._readManifest(projectRoot, fsOverride);
            if (!content) return null;
            const appTag = content.match(/<application\b[^>]*>/);
            if (!appTag) return null;
            const labelMatch = appTag[0].match(/android:label\s*=\s*"([^"]+)"/);
            return labelMatch ? labelMatch[1].trim() : null;
        } catch {
            return null;
        }
    }
}