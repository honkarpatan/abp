import { LogManager } from './LogManager.js';
import { joinPath, normalizeFSAdapter, normalizePath } from '../adapters/vfs.js';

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
        this.isDark = Boolean(opts.darkMode ?? opts.isDark ?? false);
        this.locale = opts.locale || null;
    }

    setFS(fsAdapter) {
        this.fs = normalizeFSAdapter(fsAdapter);
        return this;
    }

    getFS() {
        return this.fs;
    }

    setProjectRoot(root) {
        this.projectRoot = root ? this.fs.normalizePath(root) : null;
        return this;
    }

    setResourcePath(resPath) {
        this.resPath = resPath ? this.fs.normalizePath(resPath) : null;
        return this;
    }

    setLocale(locale) {
        this.locale = locale || null;
        return this;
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

    async getDrawable(name, isMipmap = false) {
        if (!this.resPath || !name) {
            LogManager.w('ResourceManager', 'getDrawable called but resPath or name is empty.');
            return null;
        }

        const extensions = ['xml', 'png', 'jpg', 'jpeg', 'webp'];
        const drawableDirs = [
            ...(this.isDark ? ['drawable-night', 'drawable-night-anydpi'] : []),
            'drawable',
            'drawable-anydpi-v24',
            'drawable-anydpi',
            'drawable-nodpi',
            'drawable-xxxhdpi',
            'drawable-xxhdpi',
            'drawable-xhdpi',
            'drawable-hdpi',
            'drawable-mdpi',
            'drawable-v24'
        ];
        const mipmapDirs = [
            ...(this.isDark ? ['mipmap-night-anydpi-v26'] : []),
            'mipmap-anydpi-v26',
            'mipmap-anydpi',
            'mipmap',
            'mipmap-xxxhdpi',
            'mipmap-xxhdpi',
            'mipmap-xhdpi',
            'mipmap-hdpi',
            'mipmap-mdpi'
        ];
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

        LogManager.w('ResourceManager', `Drawable not found: ${name}`);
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
        const dirPath = joinPath(this.resPath, folder);
        try {
            if (!(await this.fs.exists(dirPath).catch(() => false))) return [];
            const entries = await this.fs.listDir(dirPath);
            if (Array.isArray(entries) && entries.length > 0) {
                return entries
                    .map((e) => (typeof e === 'string' ? e : e?.name || ''))
                    .filter((n) => n.toLowerCase().endsWith('.xml'));
            }
        } catch (e) {
            LogManager.w('ResourceManager', `listValuesFiles failed for ${folder}: ${e.message}`);
        }
        return ['strings.xml', 'colors.xml', 'dimens.xml', 'styles.xml', 'themes.xml', 'integers.xml', 'bools.xml', 'arrays.xml', 'attrs.xml'];
    }

    async getLayout(name) {
        if (!this.resPath || !name) return null;
        const clean = name.replace(/^@layout\//, '');
        const folders = [
            ...(this.isDark ? ['layout-night'] : []),
            'layout',
            'layout-v21',
            'layout-port'
        ];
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

    setDarkMode(enabled) { this.isDark = Boolean(enabled); }
    isDarkMode() { return this.isDark; }
}