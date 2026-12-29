import { LogManager } from '../core/LogManager.js';
import { joinPath } from '../adapters/vfs.js';
import { createDOMParser } from '../parsers/domParser.js';
import { StyleParser } from '../parsers/StyleParser.js';
import { ManifestParser } from '../parsers/ManifestParser.js';
import { ThemeResolver } from './ThemeResolver.js';
import { XmlParser } from '../parsers/XmlParser.js';
import { DrawableLoader } from '../drawables/DrawableLoader.js';
import { StateListDrawable } from '../drawables/StateListDrawable.js';
import { StringParser } from '../parsers/StringParser.js';
import { ColorParser } from '../parsers/ColorParser.js';
import { DimenParser } from '../parsers/DimenParser.js';
import { parseExtraValues } from '../utils/xmlValues.js';
import { SystemDrawables } from '../drawables/defaults/SystemDrawables.js';
import { SystemDrawableAliases } from '../drawables/defaults/SystemDrawableAliases.js';

const ALL_SYSTEM_DRAWABLES = { ...SystemDrawables, ...SystemDrawableAliases };

// Built-in strings shipped by com.google.android.material / AndroidX AARs (not in user res/values/strings.xml)
const SYSTEM_STRINGS = {
    appbar_scrolling_view_behavior: 'com.google.android.material.appbar.AppBarLayout$ScrollingViewBehavior',
    bottom_sheet_behavior: 'com.google.android.material.bottomsheet.BottomSheetBehavior',
    side_sheet_behavior: 'com.google.android.material.sidesheet.SideSheetBehavior',
    searchbar_scrolling_view_behavior: 'com.google.android.material.search.SearchBar$ScrollingViewBehavior',
    hide_bottom_view_on_scroll_behavior: 'com.google.android.material.behavior.HideBottomViewOnScrollBehavior',
    fab_transformation_scrim_behavior: 'com.google.android.material.transformation.FabTransformationScrimBehavior',
    fab_transformation_sheet_behavior: 'com.google.android.material.transformation.FabTransformationSheetBehavior'
};

export class ResourceResolver {
    constructor(projectContext) {
        this.context = projectContext;
        this.TAG = 'ResourceResolver';

        this.strings = new Map();
        this.colors = new Map();
        this.dimens = new Map();
        this.integers = new Map();
        this.bools = new Map();
        this.arrays = new Map();
        this.plurals = new Map();
        this.drawables = new Map();
        this.appLabel = null;

        this.parser = new XmlParser();
        this.domParser = createDOMParser();

        this.stringParser = new StringParser();
        this.colorParser = new ColorParser();
        this.dimenParser = new DimenParser();
        this.styleParser = new StyleParser(projectContext?.fs || null);
        this.manifestParser = new ManifestParser(projectContext?.fs || null);
        this.drawableLoader = new DrawableLoader(this);

        this.themeResolver = new ThemeResolver(this.styleParser, this);
        this.stateListDrawable = new StateListDrawable(this);

        this.systemColors = {
            white: '#FFFFFF',
            black: '#000000',
            transparent: 'transparent',
            background_dark: '#000000',
            background_light: '#FFFFFF',
            darker_gray: '#AAAAAA',
            holo_red_dark: '#CC0000',
            holo_red_light: '#FF4444',
            holo_blue_dark: '#0099CC',
            holo_blue_light: '#33B5E5',
            holo_blue_bright: '#00DDFF',
            holo_green_dark: '#669900',
            holo_green_light: '#99CC00',
            holo_orange_dark: '#FF8800',
            holo_orange_light: '#FFBB33',
            holo_purple: '#AA66CC',
            primary_material_dark: '#212121',
            primary_material_light: '#EFEFEF',
            secondary_text_light: '#757575',
            primary_text_light: '#212121',
            secondary_text_dark: '#B3B3B3',
            primary_text_dark: '#FFFFFF',
            primary_text_dark_nodisable: '#FFFFFF',
            secondary_text_dark_nodisable: '#B3B3B3',
            primary_text_light_nodisable: '#212121',
            secondary_text_light_nodisable: '#757575',
            widget_edittext_dark: '#424242'
        };
    }

    async loadResources() {
        const resPath = this.context.getResourcePath();
        const projectRoot = this.context.projectRoot;
        if (!resPath) {
            LogManager.e(this.TAG, 'No resource path found.');
            return;
        }

        this._sources = this._sources || new Map();
        const fs = this.context?.fs;
        const folders = typeof this.context.getValuesFolders === 'function'
            ? await this.context.getValuesFolders()
            : (this.context.isDarkMode?.() ? ['values', 'values-night'] : ['values']);

        for (const folder of folders) {
            const files = this.context.listValuesFiles
                ? await this.context.listValuesFiles(folder)
                : ['strings.xml', 'colors.xml', 'dimens.xml', 'styles.xml', 'themes.xml'];

            for (const file of files) {
                const filePath = joinPath(resPath, folder, file);
                const doc = await this._loadXmlDoc(filePath);
                if (!doc) continue;
                const relSource = `${folder}/${file}`;
                for (const [k, v] of this.stringParser.parse(doc)) {
                    this.strings.set(k, v);
                    this._sources.set(`string:${k}`, relSource);
                }
                for (const [k, v] of this.colorParser.parse(doc)) {
                    this.colors.set(k, v);
                    this._sources.set(`color:${k}`, relSource);
                }
                for (const [k, v] of this.dimenParser.parse(doc)) {
                    this.dimens.set(k, v);
                    this._sources.set(`dimen:${k}`, relSource);
                }
                parseExtraValues(doc, this);
            }
        }

        if (fs) {
            this.styleParser.setFS(fs);
            this.manifestParser.setFS(fs);
        }

        await this.styleParser.parse(resPath, {
            fs,
            isDark: this.context.isDarkMode?.(),
            folders,
            listValuesFiles: this.context.listValuesFiles?.bind(this.context)
        });

        let theme = await this.manifestParser.getAppTheme(projectRoot, fs);
        this.appLabel = await this.manifestParser.getAppLabel(projectRoot, fs);
        const cleanTheme = theme ? theme.replace(/^@style\//, '') : null;
        const availableStyles = this.styleParser.getStyleNames();

        if (!cleanTheme || !availableStyles.includes(cleanTheme)) {
            const candidates = ['Theme.App', 'AppTheme', 'Base.Theme.App', 'Theme.MaterialComponents.DayNight.NoActionBar'];
            const found = candidates.find((c) => availableStyles.includes(c))
                || availableStyles.find((s) => s.startsWith('Theme.'))
                || 'Theme.MaterialComponents.DayNight.NoActionBar';
            theme = found;
        }

        this.themeResolver.setTheme(theme);
        LogManager.i(this.TAG, `Loaded Strings:${this.strings.size} Colors:${this.colors.size} Dimens:${this.dimens.size} from [${folders.join(', ')}]`);
    }

    getConfig() {
        return typeof this.context?.getConfiguration === 'function'
            ? this.context.getConfiguration()
            : null;
    }

    getDensity() {
        const cfg = this.getConfig();
        return cfg?.density ?? 1;
    }

    getFontScale() {
        const cfg = this.getConfig();
        return cfg?.fontScale ?? 1;
    }

    getResourceSource(type, name) {
        if (!this._sources || !type || !name) return null;
        return this._sources.get(`${type}:${name}`) || null;
    }

    resolveResource(ref) {
        if (!ref || typeof ref !== 'string') return null;
        const trimmed = ref.trim();
        if (trimmed.startsWith('@string/')) {
            const name = trimmed.slice('@string/'.length);
            const value = this.resolveString(trimmed);
            return { ref: trimmed, type: 'string', name, value, found: value !== trimmed, source: this.getResourceSource('string', name) };
        }
        if (trimmed.startsWith('@color/') || trimmed.startsWith('@android:color/')) {
            const isAndroid = trimmed.startsWith('@android:color/');
            const name = trimmed.slice(isAndroid ? '@android:color/'.length : '@color/'.length);
            const exists = isAndroid ? Object.prototype.hasOwnProperty.call(this.systemColors, name) : this.colors.has(name);
            return { ref: trimmed, type: 'color', name, value: this.resolveColor(trimmed), found: exists, source: isAndroid ? 'android:framework' : this.getResourceSource('color', name) };
        }
        if (trimmed.startsWith('@dimen/')) {
            const name = trimmed.slice('@dimen/'.length);
            const value = this.resolveDimen(trimmed);
            return { ref: trimmed, type: 'dimen', name, value, found: value !== trimmed, source: this.getResourceSource('dimen', name) };
        }
        if (trimmed.startsWith('@integer/')) {
            const name = trimmed.slice('@integer/'.length);
            const value = this.resolveInteger(trimmed);
            return { ref: trimmed, type: 'integer', name, value, found: !Number.isNaN(value), source: null };
        }
        if (trimmed.startsWith('@bool/')) {
            const name = trimmed.slice('@bool/'.length);
            const found = this.bools.has(name);
            return { ref: trimmed, type: 'bool', name, value: found ? this.resolveBool(trimmed) : null, found, source: null };
        }
        if (trimmed.startsWith('@array/')) {
            const name = trimmed.slice('@array/'.length);
            const found = this.arrays.has(name);
            return { ref: trimmed, type: 'array', name, value: found ? this.resolveStringArray(trimmed) : null, found, source: null };
        }
        if (trimmed.startsWith('@style/')) {
            const name = trimmed.slice('@style/'.length);
            const def = this.styleParser.getStyle(name);
            return { ref: trimmed, type: 'style', name, value: def ? this.themeResolver.resolveStyleHierarchy(name) : null, found: Boolean(def), source: null };
        }
        if (trimmed.startsWith('?')) {
            const value = this.resolveAnyAttr(trimmed);
            return { ref: trimmed, type: 'attr', name: trimmed.replace(/^\?(?:android:)?(?:attr\/)?/, ''), value, found: value !== null && value !== undefined, source: `theme:${this.themeResolver.currentThemeName}` };
        }
        return { ref: trimmed, type: 'literal', name: null, value: trimmed, found: true, source: 'inline' };
    }

    clearCaches() {
        this.strings.clear();
        this.colors.clear();
        this.dimens.clear();
        this.integers.clear();
        this.bools.clear();
        this.arrays.clear();
        this.plurals.clear();
        this.drawables.clear();
        if (this._sources) this._sources.clear();
        if (this.styleParser?.styles) this.styleParser.styles.clear();
        if (typeof this.context?.clearFolderCache === 'function') {
            this.context.clearFolderCache();
        }
    }

    async _loadXmlDoc(filePath) {
        const fs = this.context?.fs;
        if (!fs) return null;
        try {
            const exists = await fs.exists(filePath).catch(() => false);
            if (!exists && fs.name !== 'acode') return null;
            let content = await fs.readFile(filePath, 'utf-8');
            if (!content) return null;
            if (typeof TextDecoder === 'function' && (content instanceof Uint8Array || content instanceof ArrayBuffer)) {
                content = new TextDecoder('utf-8').decode(content instanceof Uint8Array ? content : new Uint8Array(content));
            }
            return this.domParser.parseFromString(String(content), 'text/xml');
        } catch (e) {
            LogManager.w(this.TAG, `Failed to load ${filePath}: ${e.message}`);
            return null;
        }
    }

    resolveString(val) {
        if (!val || typeof val !== 'string') return val;
        if (!val.startsWith('@string/')) return val;
        let current = val;
        let depth = 0;
        while (current.startsWith('@string/') && depth < 4) {
            const name = current.slice('@string/'.length);
            const next = this.strings.get(name) ?? SYSTEM_STRINGS[name];
            if (next === undefined) {
                LogManager.w(this.TAG, `String resource not found: @string/${name}`);
                return current;
            }
            current = next;
            depth++;
        }
        return current;
    }

    /**
     * Resolves the Android application display name (Manifest android:label -> @string/app_name).
     */
    getAppName() {
        if (this.appLabel) {
            const resolved = this.resolveString(this.appLabel);
            if (resolved && !resolved.startsWith('@string/')) return resolved;
        }
        const fromAppName = this.strings.get('app_name');
        if (fromAppName) {
            const resolved = this.resolveString(fromAppName);
            if (resolved && !resolved.startsWith('@string/')) return resolved;
        }
        return null;
    }

    resolveDimen(val) {
        if (!val || typeof val !== 'string') return val;
        if (val.startsWith('?')) {
            const raw = this.resolveAnyAttr(val);
            return raw || val;
        }
        if (!val.startsWith('@dimen/')) return val;
        let current = val;
        let depth = 0;
        while (current.startsWith('@dimen/') && depth < 4) {
            const name = current.slice('@dimen/'.length);
            const next = this.dimens.get(name);
            if (next === undefined) {
                LogManager.w(this.TAG, `Dimen resource not found: @dimen/${name}`);
                return current;
            }
            current = next;
            depth++;
        }
        return current;
    }

    resolveInteger(val) {
        if (!val || typeof val !== 'string' || !val.startsWith('@integer/')) return parseInt(val, 10);
        const name = val.slice('@integer/'.length);
        return this.integers.has(name) ? parseInt(this.integers.get(name), 10) : NaN;
    }

    resolveBool(val) {
        if (!val || typeof val !== 'string') return Boolean(val);
        if (val === 'true') return true;
        if (val === 'false') return false;
        if (val.startsWith('@bool/')) {
            const raw = this.bools.get(val.slice('@bool/'.length));
            return raw === true || String(raw).trim().toLowerCase() === 'true';
        }
        return false;
    }

    resolveStringArray(val) {
        if (!val || typeof val !== 'string' || !val.startsWith('@array/')) return [];
        const arr = this.arrays.get(val.slice('@array/'.length));
        return Array.isArray(arr) ? arr.map((item) => this.resolveString(String(item))) : [];
    }

    resolveIntegerArray(val) {
        if (!val || typeof val !== 'string' || !val.startsWith('@array/')) return [];
        const arr = this.arrays.get(val.slice('@array/'.length));
        return Array.isArray(arr) ? arr.map((v) => parseInt(v, 10)).filter((n) => !isNaN(n)) : [];
    }

    resolveQuantityString(val, quantity = 1) {
        if (!val || typeof val !== 'string' || !val.startsWith('@plurals/')) return val;
        const entry = this.plurals.get(val.slice('@plurals/'.length));
        if (!entry) return val;
        const key = quantity === 0 && entry.zero ? 'zero' : quantity === 1 && entry.one ? 'one' : 'other';
        return entry[key] || entry.other || val;
    }

    resolveAnyAttr(attrRef) {
        if (!attrRef || typeof attrRef !== 'string' || !attrRef.startsWith('?')) return null;
        const raw = this.themeResolver.resolveRawAttribute(attrRef);
        if (!raw) return null;
        if (raw.startsWith('@dimen/')) return this.resolveDimen(raw);
        if (raw.startsWith('@string/')) return this.resolveString(raw);
        if (raw.startsWith('@color/') || raw.startsWith('@android:color/')) return this.resolveColor(raw);
        return raw;
    }

    resolveColor(val) {
        if (!val) return 'transparent';
        let color = String(val).trim();

        if (color.startsWith('?')) {
            const resolved = this.themeResolver.resolveAttribute(color);
            if (resolved) {
                color = resolved;
            } else if (color.includes('colorPrimary')) color = '#6200EE';
            else if (color.includes('colorSecondary') || color.includes('colorAccent')) color = '#03DAC6';
            else if (color.includes('colorOnPrimary') || color.includes('colorSurface') || color.includes('colorBackground')) color = '#FFFFFF';
            else if (color.includes('colorOnSurface') || color.includes('textColorPrimary')) color = '#1C1B1F';
            else if (color.includes('statusBarColor')) color = '#3700B3';
            else {
                LogManager.w(this.TAG, `Unresolved theme color '${color}', using neutral fallback.`);
                color = '#9E9E9E';
            }
        } else if (color.startsWith('@android:color/')) {
            const name = color.slice('@android:color/'.length);
            color = this.systemColors[name] || '#000000';
        } else if (color.startsWith('@color/')) {
            const name = color.slice('@color/'.length);
            let resolved = this.colors.get(name);
            let depth = 0;
            while (resolved && (resolved.startsWith('@color/') || resolved.startsWith('@android:color/')) && depth < 4) {
                resolved = resolved.startsWith('@android:color/')
                    ? this.systemColors[resolved.slice('@android:color/'.length)]
                    : this.colors.get(resolved.slice('@color/'.length));
                depth++;
            }
            color = resolved || (LogManager.w(this.TAG, `Color not found: @color/${name}`), '#A4A4A4');
        }

        if (color.startsWith('#') && color.length === 9) {
            return `#${color.substring(3)}${color.substring(1, 3)}`;
        }
        return color;
    }

    async resolveDrawable(drawableName) {
        if (!drawableName || typeof drawableName !== 'string') return null;

        const isAndroidRef =
            drawableName.startsWith('@android:drawable/') ||
            drawableName.startsWith('android:drawable/') ||
            drawableName.startsWith('@android:mipmap/');
        const isMipmap = drawableName.startsWith('@mipmap/') || drawableName.startsWith('@android:mipmap/');
        const name = drawableName
            .replace(/^@android:drawable\//, '')
            .replace(/^@drawable\//, '')
            .replace(/^android:drawable\//, '')
            .replace(/^@android:mipmap\//, '')
            .replace(/^@mipmap\//, '');

        const cacheKey = `${isAndroidRef ? 'android:' : ''}${isMipmap ? 'mipmap' : 'drawable'}:${name}`;
        if (this.drawables.has(cacheKey)) return this.drawables.get(cacheKey);

        // Skip scanning project res/ folders for explicit @android:framework drawables
        if (isAndroidRef && ALL_SYSTEM_DRAWABLES[name]) {
            const sys = { type: 'svg', value: ALL_SYSTEM_DRAWABLES[name] };
            this.drawables.set(cacheKey, sys);
            return sys;
        }

        try {
            const result = await this.context.getDrawable(name, isMipmap);
            if (result) {
                if (result.type === 'bitmap') {
                    const d = { type: 'bitmap', value: result.content };
                    this.drawables.set(cacheKey, d);
                    return d;
                }
                if (result.type === 'xml') {
                    const ast = this.parser.parse(result.content);
                    if (ast) {
                        const processed = ast.type === 'selector'
                            ? await this.stateListDrawable.process(ast)
                            : await this.drawableLoader.process(ast, this);
                        if (processed) {
                            this.drawables.set(cacheKey, processed);
                            return processed;
                        }
                    }
                }
            }
        } catch (e) {
            LogManager.e(this.TAG, `Error resolving drawable '${drawableName}': ${e.message}`);
        }

        if (ALL_SYSTEM_DRAWABLES[name]) {
            const sys = { type: 'svg', value: ALL_SYSTEM_DRAWABLES[name] };
            this.drawables.set(cacheKey, sys);
            return sys;
        }

        LogManager.w(this.TAG, `Drawable not found: ${drawableName}`);
        return null;
    }

    async getLayout(ref) {
        if (!ref) return null;
        return await this.context.getLayout(ref.replace(/^@layout\//, ''));
    }

    async getMenu(ref) {
        if (!ref || !this.context.getMenu) return null;
        return await this.context.getMenu(ref.replace(/^@menu\//, ''));
    }

    async getXml(resRef) {
        if (!resRef || !resRef.startsWith('@xml/')) return null;
        return await this.context.getXml(resRef);
    }
}