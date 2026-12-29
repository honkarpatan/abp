// ThemeResolver.js - Supports AppCompat, MaterialComponents, Material3, dark mode & TextAppearance
import { LogManager } from '../core/LogManager.js';
import { SystemThemes, DarkSystemThemes, SystemTextAppearances } from './SystemThemeTokens.js';

export class ThemeResolver {
    constructor(styleParser, resourceResolver) {
        this.styleParser = styleParser;
        this.resourceResolver = resourceResolver;
        this.currentThemeStyles = {};
        this.currentThemeName = '';
        this._overlayStack = [];
        this.TAG = 'ThemeResolver';
        this.systemThemes = SystemThemes;
    }

    pushOverlay(styleRefOrMap) {
        if (!styleRefOrMap) return false;
        const overlay = typeof styleRefOrMap === 'string'
            ? this.resolveStyleHierarchy(styleRefOrMap)
            : styleRefOrMap;
        if (!overlay || Object.keys(overlay).length === 0) return false;
        this._overlayStack.push(overlay);
        return true;
    }

    popOverlay() {
        if (this._overlayStack.length > 0) this._overlayStack.pop();
    }

    getActiveThemeStyles() {
        if (!this._overlayStack.length) return this.currentThemeStyles;
        return Object.assign({}, this.currentThemeStyles, ...this._overlayStack);
    }

    _getSystemTheme(styleName) {
        const isDark = this.resourceResolver?.context?.isDarkMode?.() || false;
        if (isDark && DarkSystemThemes[styleName]) return DarkSystemThemes[styleName];
        if (SystemThemes[styleName]) return SystemThemes[styleName];
        if (SystemTextAppearances[styleName]) return SystemTextAppearances[styleName];
        if (styleName.startsWith('Theme.Material3.')) return isDark ? SystemThemes['Theme.Material3.Dark'] : SystemThemes['Theme.Material3.Light'];
        if (styleName.startsWith('Theme.MaterialComponents.')) return SystemThemes['Theme.MaterialComponents.DayNight'];
        if (styleName.startsWith('Theme.AppCompat.')) return SystemThemes['Theme.AppCompat.Light'];
        if (styleName.startsWith('TextAppearance.')) return SystemTextAppearances['TextAppearance.AppCompat.Body1'];
        return null;
    }

    setTheme(themeName) {
        if (!themeName) return;
        const cleanName = themeName.replace(/^@style\//, '');
        this.currentThemeName = cleanName;
        const base = { ...SystemThemes['Theme.MaterialComponents.DayNight.NoActionBar'] };
        const resolved = this.resolveStyleHierarchy(cleanName);
        this.currentThemeStyles = { ...base, ...resolved };
        LogManager.i(this.TAG, `Setting active theme: ${cleanName} (${Object.keys(this.currentThemeStyles).length} attrs)`);
    }

    resolveRawAttribute(attrReference, extraOverlay = null) {
        if (!attrReference || !attrReference.startsWith('?')) return attrReference;
        const attrName = attrReference
            .replace(/^\?android:attr\//, '')
            .replace(/^\?attr\//, '')
            .replace(/^\?android:/, '')
            .replace(/^\?/, '');

        const activeTheme = this.getActiveThemeStyles();
        const pool = extraOverlay ? { ...activeTheme, ...extraOverlay } : activeTheme;
        let val = pool[attrName] ?? pool[`android:${attrName}`];
        if (!val) {
            const fallbackPool = this._getSystemTheme(this.currentThemeName) || SystemThemes['Theme.MaterialComponents.DayNight.NoActionBar'];
            val = fallbackPool[attrName] ?? fallbackPool[`android:${attrName}`];
        }

        if (val && typeof val === 'string' && val.startsWith('?')) {
            return this.resolveRawAttribute(val, extraOverlay);
        }
        return val ?? null;
    }

    resolveAttribute(attrReference, extraOverlay = null) {
        const raw = this.resolveRawAttribute(attrReference, extraOverlay);
        if (raw === null || raw === undefined) {
            LogManager.w(this.TAG, `Attribute '${attrReference}' not found in theme '${this.currentThemeName}'.`);
            return null;
        }
        if (typeof raw === 'string' && (raw.startsWith('@color/') || raw.startsWith('@android:color/') || raw.startsWith('#'))) {
            return this.resourceResolver.resolveColor(raw);
        }
        return raw;
    }

    resolveStyleHierarchy(styleName, depth = 0) {
        if (!styleName || depth > 8) return {};
        const cleanName = styleName.replace(/^@style\//, '').replace(/^@android:style\//, '');
        const styleDef = this.styleParser.getStyle(cleanName);

        if (!styleDef) {
            const sys = this._getSystemTheme(cleanName);
            return sys ? { ...sys } : {};
        }

        let finalAttributes = {};
        if (styleDef.parent) {
            finalAttributes = this.resolveStyleHierarchy(styleDef.parent, depth + 1);
        } else if (cleanName.includes('.')) {
            const parentName = cleanName.substring(0, cleanName.lastIndexOf('.'));
            if (parentName !== cleanName) {
                finalAttributes = this.resolveStyleHierarchy(parentName, depth + 1);
            }
        }

        Object.assign(finalAttributes, styleDef.items);
        return finalAttributes;
    }
}