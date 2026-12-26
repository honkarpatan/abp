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

    async getAppTheme(projectRoot, fsOverride = null) {
        const TAG = 'ManifestParser';
        const fs = fsOverride ? normalizeFSAdapter(fsOverride) : this.fs;
        if (!projectRoot) return null;

        LogManager.d(TAG, `Attempting to resolve App Theme from project: ${projectRoot}`);

        try {
            const candidates = [
                joinPath(projectRoot, 'app/src/main/AndroidManifest.xml'),
                joinPath(projectRoot, 'src/main/AndroidManifest.xml'),
                joinPath(projectRoot, 'AndroidManifest.xml')
            ];

            let content = '';
            for (const candidate of candidates) {
                try {
                    if (await fs.exists(candidate)) {
                        content = String((await fs.readFile(candidate, 'utf-8')) || '');
                        if (content) {
                            LogManager.i(TAG, `AndroidManifest.xml found at: ${candidate}`);
                            break;
                        }
                    }
                } catch (e) {
                    LogManager.v(TAG, `Manifest check skipped for ${candidate}: ${e.message}`);
                }
            }

            if (!content) {
                return null;
            }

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
}