/**
 * Unified Android resource directory qualifier parser, matcher, and ranker.
 *
 * Supports:
 * - Locale: language (`bn`), region (`rIN`), BCP 47 (`b+zh+Hans`, `b+en+GB`)
 * - Layout direction: `ldrtl`, `ldltr`
 * - Width/Height: `sw<N>dp`, `w<N>dp`, `h<N>dp`
 * - Screen size: `small`, `normal`, `large`, `xlarge`
 * - Orientation: `port`, `land`
 * - UI mode: `night`, `notnight`
 * - Density: `ldpi`, `mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`, `nodpi`, `anydpi`
 * - Platform API level: `v<N>`
 * - Combined qualifiers (e.g. `values-bn-rBD-ldrtl-night-v31`, `layout-sw600dp-land`)
 */

const DENSITY_VALUES = Object.freeze({
    ldpi: 120,
    mdpi: 160,
    hdpi: 240,
    xhdpi: 320,
    xxhdpi: 480,
    xxxhdpi: 640
});

const SCREEN_SIZE_RANK = Object.freeze({
    small: 1,
    normal: 2,
    large: 3,
    xlarge: 4
});

export function parseLocale(localeStr) {
    if (!localeStr || typeof localeStr !== 'string') {
        return { language: null, script: null, region: null, raw: null };
    }
    const clean = localeStr.trim().replace(/_/g, '-');
    if (!clean) return { language: null, script: null, region: null, raw: null };

    const parts = clean.split('-').filter(Boolean);
    let language = parts[0] ? parts[0].toLowerCase() : null;
    if (language === 'iw') language = 'he';
    if (language === 'in') language = 'id';
    if (language === 'ji') language = 'yi';

    let script = null;
    let region = null;

    for (let i = 1; i < parts.length; i++) {
        const p = parts[i];
        if (/^[A-Za-z]{4}$/.test(p) && !script) {
            script = p[0].toUpperCase() + p.slice(1).toLowerCase();
        } else if (/^r([A-Za-z]{2})$/i.test(p) && !region) {
            region = p.slice(1).toUpperCase();
        } else if (/^([A-Za-z]{2}|\d{3})$/.test(p) && !region) {
            region = p.toUpperCase();
        }
    }

    return { language, script, region, raw: clean };
}

export function normalizeConfiguration(raw = {}) {
    const width = Number.isFinite(raw.width) && raw.width > 0 ? raw.width : 380;
    const height = Number.isFinite(raw.height) && raw.height > 0 ? raw.height : 720;

    let density = Number.isFinite(raw.density) && raw.density > 0 ? raw.density : null;
    let densityDpi = Number.isFinite(raw.densityDpi) && raw.densityDpi > 0 ? raw.densityDpi : null;

    if (density === null && densityDpi !== null) {
        density = densityDpi / 160;
    } else if (density !== null && densityDpi === null) {
        densityDpi = Math.round(density * 160);
    } else if (density === null && densityDpi === null) {
        density = 1;
        densityDpi = 160;
    }

    const fontScale = Number.isFinite(raw.fontScale) && raw.fontScale > 0 ? raw.fontScale : 1;
    const orientation = raw.orientation === 'land' || raw.orientation === 'landscape'
        ? 'land'
        : raw.orientation === 'port' || raw.orientation === 'portrait'
            ? 'port'
            : (width > height ? 'land' : 'port');

    const screenWidthDp = Number.isFinite(raw.screenWidthDp) && raw.screenWidthDp > 0
        ? Math.floor(raw.screenWidthDp)
        : Math.round(width / density);
    const screenHeightDp = Number.isFinite(raw.screenHeightDp) && raw.screenHeightDp > 0
        ? Math.floor(raw.screenHeightDp)
        : Math.round(height / density);
    const smallestWidthDp = Number.isFinite(raw.smallestWidthDp) && raw.smallestWidthDp > 0
        ? Math.floor(raw.smallestWidthDp)
        : Math.min(screenWidthDp, screenHeightDp);

    let screenSize = raw.screenSize || null;
    if (!screenSize) {
        if (smallestWidthDp >= 720) screenSize = 'xlarge';
        else if (smallestWidthDp >= 600) screenSize = 'large';
        else if (smallestWidthDp >= 320) screenSize = 'normal';
        else screenSize = 'small';
    }

    const layoutDirection = raw.layoutDirection === 'rtl' ? 'rtl' : 'ltr';
    const darkMode = Boolean(raw.darkMode ?? raw.isDark ?? false);
    const apiLevel = Number.isFinite(raw.apiLevel) && raw.apiLevel > 0 ? Math.floor(raw.apiLevel) : 34;
    const locale = raw.locale || null;
    const parsedLocale = parseLocale(locale);

    return {
        width,
        height,
        density,
        densityDpi,
        fontScale,
        nonlinearFontScale: Boolean(raw.nonlinearFontScale),
        orientation,
        screenWidthDp,
        screenHeightDp,
        smallestWidthDp,
        screenSize,
        layoutDirection,
        darkMode,
        apiLevel,
        locale,
        parsedLocale,
        mcc: Number.isFinite(raw.mcc) ? raw.mcc : null,
        mnc: Number.isFinite(raw.mnc) ? raw.mnc : null
    };
}

export function parseResourceFolder(folderName) {
    if (!folderName || typeof folderName !== 'string') return null;
    const clean = folderName.trim();
    if (!clean || clean.includes('/')) return null;

    const parts = clean.split('-');
    const baseType = parts[0].toLowerCase();
    const quals = parts.slice(1);

    const desc = {
        name: clean,
        baseType,
        mcc: null,
        mnc: null,
        language: null,
        script: null,
        region: null,
        layoutDirection: null,
        smallestWidthDp: null,
        widthDp: null,
        heightDp: null,
        screenSize: null,
        orientation: null,
        uiMode: null,
        density: null,
        densityDpi: null,
        apiLevel: null,
        unknown: []
    };

    for (let i = 0; i < quals.length; i++) {
        const token = quals[i];
        const lower = token.toLowerCase();

        if (/^mcc\d+$/.test(lower)) {
            desc.mcc = parseInt(lower.slice(3), 10);
        } else if (/^mnc\d+$/.test(lower)) {
            desc.mnc = parseInt(lower.slice(3), 10);
        } else if (lower.startsWith('b+')) {
            const sub = token.slice(2).split('+').filter(Boolean);
            if (sub[0]) desc.language = sub[0].toLowerCase();
            for (let j = 1; j < sub.length; j++) {
                if (/^[A-Za-z]{4}$/.test(sub[j])) {
                    desc.script = sub[j][0].toUpperCase() + sub[j].slice(1).toLowerCase();
                } else if (/^([A-Za-z]{2}|\d{3})$/.test(sub[j])) {
                    desc.region = sub[j].toUpperCase();
                }
            }
        } else if (/^[a-z]{2,3}$/.test(lower) && !desc.language && !SCREEN_SIZE_RANK[lower] && !DENSITY_VALUES[lower] && !['port', 'land', 'night', 'notnight', 'ldrtl', 'ldltr', 'nodpi', 'anydpi', 'tvdpi', 'round', 'notround', 'watch', 'car', 'desk', 'television', 'appliance', 'vrheadset', 'finger', 'notouch', 'qwerty', 'nokeys', '12key'].includes(lower)) {
            desc.language = lower === 'iw' ? 'he' : lower === 'in' ? 'id' : lower === 'ji' ? 'yi' : lower;
        } else if (/^r([A-Za-z]{2})$/.test(token) && desc.language && !desc.region) {
            desc.region = token.slice(1).toUpperCase();
        } else if (lower === 'ldrtl' || lower === 'ldltr') {
            desc.layoutDirection = lower === 'ldrtl' ? 'rtl' : 'ltr';
        } else if (/^sw\d+dp$/.test(lower)) {
            desc.smallestWidthDp = parseInt(lower.slice(2, -2), 10);
        } else if (/^w\d+dp$/.test(lower)) {
            desc.widthDp = parseInt(lower.slice(1, -2), 10);
        } else if (/^h\d+dp$/.test(lower)) {
            desc.heightDp = parseInt(lower.slice(1, -2), 10);
        } else if (SCREEN_SIZE_RANK[lower]) {
            desc.screenSize = lower;
        } else if (lower === 'port' || lower === 'land') {
            desc.orientation = lower;
        } else if (lower === 'night' || lower === 'notnight') {
            desc.uiMode = lower;
        } else if (DENSITY_VALUES[lower]) {
            desc.density = lower;
            desc.densityDpi = DENSITY_VALUES[lower];
        } else if (lower === 'nodpi' || lower === 'anydpi') {
            desc.density = lower;
            desc.densityDpi = lower === 'anydpi' ? 65534 : 65535;
        } else if (/^v\d+$/.test(lower)) {
            desc.apiLevel = parseInt(lower.slice(1), 10);
        } else {
            desc.unknown.push(token);
        }
    }

    return desc;
}

export function matchesQualifier(parsed, config) {
    if (!parsed) return false;
    if (parsed.unknown.length > 0) return false;

    const cfg = config?.parsedLocale ? config : normalizeConfiguration(config);

    if (parsed.mcc !== null && cfg.mcc !== null && parsed.mcc !== cfg.mcc) return false;
    if (parsed.mnc !== null && cfg.mnc !== null && parsed.mnc !== cfg.mnc) return false;

    if (parsed.language) {
        if (!cfg.parsedLocale.language || parsed.language !== cfg.parsedLocale.language) return false;
        if (parsed.script) {
            if (!cfg.parsedLocale.script || parsed.script !== cfg.parsedLocale.script) return false;
        }
        if (parsed.region) {
            if (!cfg.parsedLocale.region || parsed.region !== cfg.parsedLocale.region) return false;
        }
    }

    if (parsed.layoutDirection && parsed.layoutDirection !== cfg.layoutDirection) return false;
    if (parsed.smallestWidthDp !== null && parsed.smallestWidthDp > cfg.smallestWidthDp) return false;
    if (parsed.widthDp !== null && parsed.widthDp > cfg.screenWidthDp) return false;
    if (parsed.heightDp !== null && parsed.heightDp > cfg.screenHeightDp) return false;
    if (parsed.screenSize && SCREEN_SIZE_RANK[parsed.screenSize] > SCREEN_SIZE_RANK[cfg.screenSize]) return false;
    if (parsed.orientation && parsed.orientation !== cfg.orientation) return false;
    if (parsed.uiMode === 'night' && !cfg.darkMode) return false;
    if (parsed.uiMode === 'notnight' && cfg.darkMode) return false;
    if (parsed.apiLevel !== null && parsed.apiLevel > cfg.apiLevel) return false;

    return true;
}

function getDensityRank(parsed, targetDpi) {
    if (!parsed.density) return 0;
    if (parsed.density === 'anydpi') return 10000;
    if (parsed.density === 'nodpi') return 5000;
    const dpi = parsed.densityDpi || 160;
    if (dpi === targetDpi) return 4000;
    if (dpi > targetDpi) {
        // Prefer closest higher density over much higher densities
        return 3000 - Math.min(2000, dpi - targetDpi);
    }
    // Lower density fallback: prefer highest lower density
    return 1000 + dpi;
}

function getLocaleRank(parsed) {
    if (!parsed.language) return 0;
    let r = 1;
    if (parsed.script) r += 4;
    if (parsed.region) r += 2;
    return r;
}

/**
 * Computes a deterministic specificity tuple ordered according to Android's
 * AOSP resource resolution table precedence.
 */
function specificityTuple(parsed, cfg) {
    return [
        parsed.mcc !== null ? 1 : 0,
        parsed.mnc !== null ? 1 : 0,
        getLocaleRank(parsed),
        parsed.layoutDirection ? 1 : 0,
        parsed.smallestWidthDp ?? 0,
        parsed.widthDp ?? 0,
        parsed.heightDp ?? 0,
        parsed.screenSize ? SCREEN_SIZE_RANK[parsed.screenSize] : 0,
        parsed.orientation ? 1 : 0,
        parsed.uiMode ? 1 : 0,
        getDensityRank(parsed, cfg.densityDpi),
        parsed.apiLevel ?? 0
    ];
}

export function compareFolderSpecificity(a, b, config) {
    const cfg = config?.parsedLocale ? config : normalizeConfiguration(config);
    const pa = typeof a === 'string' ? parseResourceFolder(a) : a;
    const pb = typeof b === 'string' ? parseResourceFolder(b) : b;
    const ta = specificityTuple(pa, cfg);
    const tb = specificityTuple(pb, cfg);

    for (let i = 0; i < ta.length; i++) {
        if (ta[i] !== tb[i]) return ta[i] - tb[i];
    }
    return pa.name.localeCompare(pb.name);
}

/**
 * Filters and sorts resource directories matching `baseType` and `config`.
 * - `order: 'asc'`  → least-specific first (values* override merging)
 * - `order: 'desc'` → most-specific first (layout*, drawable*, mipmap* lookup)
 */
export function rankResourceFolders(folderNames, baseType, config, { order = 'asc' } = {}) {
    if (!Array.isArray(folderNames) || folderNames.length === 0) return [];
    const cfg = config?.parsedLocale ? config : normalizeConfiguration(config);
    const targetBase = String(baseType || '').toLowerCase();

    const matched = [];
    const seen = new Set();
    for (const raw of folderNames) {
        const name = typeof raw === 'string' ? raw : raw?.name;
        if (!name || seen.has(name)) continue;
        seen.add(name);

        const parsed = parseResourceFolder(name);
        if (!parsed || parsed.baseType !== targetBase) continue;
        if (matchesQualifier(parsed, cfg)) {
            matched.push(parsed);
        }
    }

    matched.sort((a, b) => {
        const diff = compareFolderSpecificity(a, b, cfg);
        return order === 'desc' ? -diff : diff;
    });

    return matched.map((p) => p.name);
}

/**
 * Generates ordered fallback directory candidates when `listDir(resPath)` is unavailable
 * (e.g., certain Android SAF / Acode providers).
 */
export function getFallbackCandidates(baseType, config) {
    const cfg = config?.parsedLocale ? config : normalizeConfiguration(config);
    const base = String(baseType || 'values').toLowerCase();
    const candidates = new Set([base]);

    const add = (suffix) => {
        if (suffix) candidates.add(`${base}-${suffix}`);
    };

    const locale = cfg.parsedLocale;
    const swBuckets = [320, 360, 400, 480, 600, 720, 840];
    const wBuckets = [320, 360, 400, 480, 600, 720, 840, 1024, 1280];
    const apiBuckets = [21, 23, 24, 26, 28, 29, 30, 31, 33, 34, 35];

    if (cfg.darkMode) add('night');
    else add('notnight');

    add(cfg.orientation);
    if (cfg.darkMode) add(`${cfg.orientation}-night`);

    if (cfg.layoutDirection === 'rtl') add('ldrtl');

    if (locale.language) {
        add(locale.language);
        if (cfg.darkMode) add(`${locale.language}-night`);
        if (locale.region) {
            add(`${locale.language}-r${locale.region}`);
            if (cfg.darkMode) add(`${locale.language}-r${locale.region}-night`);
        }
        if (locale.script) {
            add(`b+${locale.language}+${locale.script}`);
            if (locale.region) add(`b+${locale.language}+${locale.script}+${locale.region}`);
        }
    }

    for (const sw of swBuckets) {
        if (sw <= cfg.smallestWidthDp) {
            add(`sw${sw}dp`);
            add(`sw${sw}dp-${cfg.orientation}`);
            if (cfg.darkMode) add(`sw${sw}dp-night`);
        }
    }

    for (const w of wBuckets) {
        if (w <= cfg.screenWidthDp) {
            add(`w${w}dp`);
        }
    }

    if (base === 'drawable' || base === 'mipmap') {
        for (const d of ['anydpi', 'anydpi-v24', 'anydpi-v26', 'nodpi', 'xxxhdpi', 'xxhdpi', 'xhdpi', 'hdpi', 'mdpi', 'ldpi']) {
            add(d);
            if (cfg.darkMode) add(`night-${d}`);
        }
    }

    for (const v of apiBuckets) {
        if (v <= cfg.apiLevel) {
            add(`v${v}`);
            if (cfg.darkMode) add(`night-v${v}`);
        }
    }

    return Array.from(candidates);
}

export const ResourceQualifierResolver = Object.freeze({
    parseLocale,
    normalizeConfiguration,
    parseResourceFolder,
    matchesQualifier,
    compareFolderSpecificity,
    rankResourceFolders,
    getFallbackCandidates
});
