import { LogManager } from './LogManager.js';
import { joinPath, normalizeFSAdapter, normalizePath } from '../adapters/vfs.js';
import {
    normalizeConfiguration,
    rankResourceFolders,
    getFallbackCandidates
} from '../resolvers/ResourceQualifierResolver.js';

/**
 * Storage-agnostic Android project resource context.
 * Uses any FileSystemAdapter passed via `{ fs }` (MemoryFS, NodeFS, AcodeFS, custom).
 * Works with zero filesystem as well when rendering standalone XML strings.
 */
export class ProjectContext {
    constructor(options = {}) {
        const opts = typeof options === 'function' || (options && typeof options.readFile === 'function' && !options.fs)
            ? { fs: options }
            : (options || {});

        this.fs = normalizeFSAdapter(opts.fs);
        this.projectRoot = opts.projectRoot ? this.fs.normalizePath(opts.projectRoot) : null;
        this.resPath = opts.resPath ? this.fs.normalizePath(opts.resPath) : null;
        this.packageName = opts.packageName || '';
        this._resFoldersCache = null;

        this.config = normalizeConfiguration({
            width: opts.width,
            height: opts.height,
            density: opts.density,
            densityDpi: opts.densityDpi,
            fontScale: opts.fontScale,
            nonlinearFontScale: opts.nonlinearFontScale,
            orientation: opts.orientation,
            darkMode: opts.darkMode ?? opts.isDark ?? false,
            locale: opts.locale || null,
            layoutDirection: opts.layoutDirection,
            apiLevel: opts.apiLevel,
            smallestWidthDp: opts.smallestWidthDp,
            screenWidthDp: opts.screenWidthDp,
            screenHeightDp: opts.screenHeightDp,
            screenSize: opts.screenSize
        });

        this.isDark = this.config.darkMode;
        this.locale = this.config.locale;
    }

    setFS(fsAdapter) {
        this.fs = normalizeFSAdapter(fsAdapter);
        this._resFoldersCache = null;
        return this;
    }

    getFS() {
        return this.fs;
    }

    setProjectRoot(root) {
        this.projectRoot = root ? this.fs.normalizePath(root) : null;
        this._resFoldersCache = null;
        return this;
    }

    setResourcePath(resPath) {
        this.resPath = resPath ? this.fs.normalizePath(resPath) : null;
        this._resFoldersCache = null;
        return this;
    }

    setConfiguration(partial = {}) {
        const merged = {
            ...this.config,
            ...partial
        };
        if (partial.darkMode === undefined && partial.isDark !== undefined) {
            merged.darkMode = Boolean(partial.isDark);
        }
        // Recompute density/densityDpi cleanly when only one is supplied
        if (partial.densityDpi !== undefined && partial.density === undefined) {
            delete merged.density;
        } else if (partial.density !== undefined && partial.densityDpi === undefined) {
            delete merged.densityDpi;
        }
        // Recompute orientation/size buckets when dimensions change unless explicitly specified
        if ((partial.width !== undefined || partial.height !== undefined) && partial.orientation === undefined) {
            delete merged.orientation;
        }
        if ((partial.width !== undefined || partial.height !== undefined || partial.density !== undefined || partial.densityDpi !== undefined)
            && partial.screenWidthDp === undefined && partial.screenHeightDp === undefined && partial.smallestWidthDp === undefined) {
            delete merged.screenWidthDp;
            delete merged.screenHeightDp;
            delete merged.smallestWidthDp;
            delete merged.screenSize;
        }
        this.config = normalizeConfiguration(merged);
        this.isDark = this.config.darkMode;
        this.locale = this.config.locale;
        return this;
    }

    getConfiguration() {
        return { ...this.config, parsedLocale: { ...this.config.parsedLocale } };
    }

    setLocale(locale) {
        return this.setConfiguration({ locale: locale || null });
    }

    clearFolderCache() {
        this._resFoldersCache = null;
    }

    async initialize(activeFileOrRoot) {
        if (!activeFileOrRoot && this.resPath) {
            return { projectRoot: this.projectRoot, resPath: this.resPath };
        }

        const normalized = this.fs.normalizePath(activeFileOrRoot || this.projectRoot || '');
        LogManager.d('ProjectContext', `Initializing context analysis for: ${normalized}`);

        // If caller explicitly passed a /res directory, accept it directly
        if (normalized && (/\/res$/i.test(normalized) || normalized === 'res')) {
            this.resPath = normalized;
            this.projectRoot = normalized.replace(/\/(?:app\/)?src\/main\/res$/i, '').replace(/\/res$/i, '') || '/';
            return { projectRoot: this.projectRoot, resPath: this.resPath };
        }

        const detectedRoot = this._findProjectRoot(normalized) || this.projectRoot || (normalized && !normalized.endsWith('.xml') ? normalized : null);
        this.projectRoot = detectedRoot;

        this.resPath = null;
        if (this.projectRoot) {
            LogManager.i('ProjectContext', `Project Root identified: ${this.projectRoot}`);

            const candidates = [
                joinPath(this.projectRoot, 'app/src/main/res'),
                joinPath(this.projectRoot, 'src/main/res'),
                joinPath(this.projectRoot, 'res')
            ];

            let found = false;
            for (const candidate of candidates) {
                if (await this.fs.exists(candidate).catch(() => false)) {
                    this.resPath = candidate;
                    LogManager.i('ResourceManager', `Resource directory found: ${this.resPath}`);
                    found = true;
                    break;
                }
            }

            // Some Acode builds return false for exists() on SAF directories — probe known values XML files directly
            if (!found) {
                const probeFiles = ['values/strings.xml', 'values/colors.xml', 'values/themes.xml', 'values/styles.xml'];
                for (const candidate of candidates) {
                    for (const rel of probeFiles) {
                        const probePath = joinPath(candidate, rel);
                        const data = await this.fs.readFile(probePath, 'utf-8').catch(() => null);
                        if (data && String(data).trim().length > 0) {
                            this.resPath = candidate;
                            LogManager.i('ResourceManager', `Resource directory found via probe: ${this.resPath}`);
                            found = true;
                            break;
                        }
                    }
                    if (found) break;
                }
            }

            // If active file is literally inside .../res/layout/... on Acode, infer resPath even when values/ wasn't readable yet
            if (!found && this.fs.name === 'acode' && /\/res\/layout[^/]*\//i.test(normalized)) {
                const match = normalized.match(/^(.*\/res)\/layout[^/]*\//i);
                if (match) {
                    this.resPath = match[1];
                    found = true;
                }
            }

            if (!found) {
                LogManager.w('ResourceManager', 'No standard resource directory found (res/). Resources may not load.');
            }
        } else {
            LogManager.w('ProjectContext', 'Could not determine project root. Rendering XML with defaults.');
        }

        return { projectRoot: this.projectRoot, resPath: this.resPath };
    }

    _findProjectRoot(inputPath) {
        if (!inputPath) return null;
        const clean = normalizePath(inputPath).replace(/^file:\/\//, '');

        const appIndex = clean.indexOf('/app/src/main');
        if (appIndex > -1) return appIndex === 0 ? '/' : clean.substring(0, appIndex);

        const srcIndex = clean.indexOf('/src/main');
        if (srcIndex > -1) return srcIndex === 0 ? '/' : clean.substring(0, srcIndex);

        const resLayoutIndex = clean.indexOf('/res/layout');
        if (resLayoutIndex > -1) return resLayoutIndex === 0 ? '/' : clean.substring(0, resLayoutIndex);

        const resIndex = clean.lastIndexOf('/res/');
        if (resIndex > -1) return resIndex === 0 ? '/' : clean.substring(0, resIndex);

        return null;
    }

    getResourcePath() {
        return this.resPath;
    }

    async listResourceFolders() {
        if (!this.resPath) return [];
        if (this._resFoldersCache) return this._resFoldersCache;
        try {
            const entries = await this.fs.listDir(this.resPath);
            if (Array.isArray(entries) && entries.length > 0) {
                const names = entries
                    .map((e) => (typeof e === 'string' ? e : e?.name || ''))
                    .filter(Boolean);
                if (names.length > 0) {
                    this._resFoldersCache = names;
                    return names;
                }
            }
        } catch (e) {
            LogManager.v('ResourceManager', `listResourceFolders failed for ${this.resPath}: ${e.message}`);
        }
        return [];
    }

    async getRankedFolders(baseType, order = 'asc') {
        const discovered = await this.listResourceFolders();
        const cfg = this.getConfiguration();
        const pool = discovered.length > 0
            ? discovered
            : getFallbackCandidates(baseType, cfg);
        const ranked = rankResourceFolders(pool, baseType, cfg, { order });
        if (ranked.length === 0) return [baseType];
        return ranked;
    }

    async getValuesFolders() {
        return await this.getRankedFolders('values', 'asc');
    }

    async getDrawable(name, isMipmap = false) {
        if (!this.resPath || !name) {
            LogManager.w('ResourceManager', 'getDrawable called but resPath or name is empty.');
            return null;
        }

        const extensions = ['xml', 'png', 'jpg', 'jpeg', 'webp'];
        const drawableDirs = await this.getRankedFolders('drawable', 'desc');
        const mipmapDirs = await this.getRankedFolders('mipmap', 'desc');
        const dirs = isMipmap ? [...mipmapDirs, ...drawableDirs] : [...drawableDirs, ...mipmapDirs];

        for (const dir of dirs) {
            for (const ext of extensions) {
                for (const candidateExt of [ext, ext.toUpperCase()]) {
                    const filePath = joinPath(this.resPath, dir, `${name}.${candidateExt}`);
                    const exists = await this.fs.exists(filePath).catch(() => false);
                    if (!exists) continue;

                    try {
                        if (ext === 'xml') {
                            const content = await this.fs.readFile(filePath, 'utf-8');
                            if (content != null) return { type: 'xml', content: String(content) };
                        } else {
                            const url = await this._resolveBitmapUrl(filePath, ext);
                            if (url) return { type: 'bitmap', content: url };
                        }
                    } catch (e) {
                        LogManager.e('ResourceManager', `Error processing drawable ${name}: ${e.message}`);
                    }
                }
            }
        }

        return null;
    }

    async _resolveBitmapUrl(filePath, ext) {
        if (typeof this.fs.toDisplayUrl === 'function') {
            try {
                const url = await this.fs.toDisplayUrl(filePath, ext);
                if (url) return url;
            } catch (e) {
                LogManager.w('ResourceManager', `toDisplayUrl failed for ${filePath}: ${e.message}`);
            }
        }

        try {
            const dataUrl = await this.fs.readFile(filePath, 'dataurl');
            if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
                return dataUrl;
            }
        } catch (e) {
            LogManager.w('ResourceManager', `dataurl read failed for ${filePath}: ${e.message}`);
        }

        return null;
    }

    async listValuesFiles(folder = 'values') {
        if (!this.resPath) return [];
        const fallbackFiles = ['strings.xml', 'colors.xml', 'dimens.xml', 'styles.xml', 'themes.xml', 'integers.xml', 'bools.xml', 'arrays.xml', 'attrs.xml'];
        const dirPath = joinPath(this.resPath, folder);
        try {
            const exists = await this.fs.exists(dirPath).catch(() => false);
            if (!exists && this.fs.name !== 'acode') return [];
            const entries = await this.fs.listDir(dirPath);
            if (Array.isArray(entries) && entries.length > 0) {
                const xmlFiles = entries
                    .map((e) => (typeof e === 'string' ? e : e?.name || ''))
                    .filter((n) => n.toLowerCase().endsWith('.xml'));
                if (xmlFiles.length > 0) return xmlFiles;
            }
        } catch (e) {
            LogManager.w('ResourceManager', `listValuesFiles failed for ${folder}: ${e.message}`);
        }
        return fallbackFiles;
    }

    async getLayout(name) {
        if (!this.resPath || !name) return null;
        const clean = name.replace(/^@layout\//, '');
        const folders = await this.getRankedFolders('layout', 'desc');
        for (const folder of folders) {
            const filePath = joinPath(this.resPath, folder, `${clean}.xml`);
            try {
                if (await this.fs.exists(filePath).catch(() => false)) {
                    LogManager.d('ResourceManager', `Loading layout: ${folder}/${clean}.xml`);
                    const content = await this.fs.readFile(filePath, 'utf-8');
                    return content != null ? String(content) : null;
                }
            } catch (e) {
                LogManager.w('ResourceManager', `Layout read error: ${filePath} (${e.message})`);
            }
        }
        return null;
    }

    async getMenu(name) {
        if (!this.resPath || !name) return null;
        const clean = name.replace(/^@menu\//, '');
        const filePath = joinPath(this.resPath, 'menu', `${clean}.xml`);
        try {
            if (await this.fs.exists(filePath).catch(() => false)) {
                const content = await this.fs.readFile(filePath, 'utf-8');
                return content != null ? String(content) : null;
            }
        } catch (e) {
            LogManager.w('ResourceManager', `Menu not found: ${clean} (${e.message})`);
        }
        return null;
    }

    async getXml(resourceName) {
        if (!this.resPath || !resourceName) return null;
        const name = resourceName.replace(/^@xml\//, '');
        const filePath = joinPath(this.resPath, 'xml', `${name}.xml`);
        try {
            if (await this.fs.exists(filePath).catch(() => false)) {
                const content = await this.fs.readFile(filePath, 'utf-8');
                return content != null ? String(content) : null;
            }
            LogManager.w('ResourceManager', `XML resource not found at: ${filePath}`);
        } catch (e) {
            LogManager.e('ResourceManager', `Error reading XML ${name}: ${e.message}`);
        }
        return null;
    }

    async getFont(resourceName) {
        if (!this.resPath || !resourceName) return null;
        const clean = resourceName.replace(/^@font\//, '');
        for (const ext of ['ttf', 'otf', 'woff2']) {
            const filePath = joinPath(this.resPath, 'font', `${clean}.${ext}`);
            try {
                if (await this.fs.exists(filePath).catch(() => false)) {
                    const url = await this._resolveBitmapUrl(filePath, ext);
                    if (url) return { name: clean, url };
                }
            } catch (e) {
                LogManager.v('ResourceManager', `Font check skipped for ${filePath}: ${e.message}`);
            }
        }
        return null;
    }

    setDarkMode(enabled) {
        return this.setConfiguration({ darkMode: Boolean(enabled) });
    }
    isDarkMode() { return Boolean(this.config.darkMode); }
}