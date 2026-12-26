import { PreviewEngine } from '../core/PreviewEngine.js';
import { LogManager } from '../core/LogManager.js';
import { ENGINE_STYLES } from '../styles/engineStyles.js';
import { bindInteractions, destroyInteractions } from './interactions.js';

const STYLE_TAG_ID = 'xhlp-engine-styles';

function ensureStyles(doc, customRoot = null) {
    if (!doc) return;
    const targetParent = customRoot || doc.head || doc.documentElement;
    if (!targetParent) return;
    if (customRoot && customRoot.querySelector?.(`#${STYLE_TAG_ID}`)) return;
    if (!customRoot && doc.getElementById?.(STYLE_TAG_ID)) return;

    const style = doc.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = ENGINE_STYLES;
    targetParent.appendChild(style);
}

function resolveElement(target, doc) {
    if (!target) {
        throw new TypeError('xhlp mount() requires a target DOM element or CSS selector.');
    }
    if (typeof target === 'string') {
        const found = doc?.querySelector(target);
        if (!found) throw new Error(`xhlp mount() target not found: ${target}`);
        return found;
    }
    return target;
}

/**
 * Mounts a headless, zero-chrome preview surface into any DOM container.
 * By default renders ONLY the Android layout with NO extra buttons, toolbar,
 * device frame, status bar, or sidebar chrome.
 *
 * Host applications build their own UI (if desired) using the returned controller API.
 */
export function mount(target, options = {}) {
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) {
        throw new Error('xhlp mount() requires a DOM environment (browser or Android WebView).');
    }

    const hostEl = resolveElement(target, doc);
    const engine = options.engine || new PreviewEngine(options);
    const rootNode = options.shadowRoot
        ? (hostEl.shadowRoot || hostEl.attachShadow({ mode: 'open' }))
        : hostEl;

    if (options.injectStyles !== false) {
        ensureStyles(doc, options.shadowRoot ? rootNode : null);
    }

    const surface = doc.createElement('div');
    surface.className = 'xhlp-root';
    let state = {
        width: Number.isFinite(options.width) ? options.width : 360,
        height: Number.isFinite(options.height) ? options.height : 640,
        darkMode: Boolean(options.darkMode ?? options.theme === 'dark'),
        lastXml: options.xml || '',
        lastResult: null
    };

    const syncSurfaceAttrs = () => {
        surface.setAttribute('data-theme', state.darkMode ? 'dark' : 'light');
        surface.style.width = options.fillContainer ? '100%' : `${state.width}px`;
        surface.style.height = options.fillContainer ? '100%' : `${state.height}px`;
    };
    syncSurfaceAttrs();

    // Clear host target only when requested (defaults to replacing contents cleanly)
    if (options.append !== true) {
        rootNode.innerHTML = '';
        if (options.shadowRoot && options.injectStyles !== false) {
            ensureStyles(doc, rootNode);
        }
    }
    rootNode.appendChild(surface);

    const listeners = new Set();
    const emit = (event, payload) => {
        for (const fn of listeners) {
            try { fn(event, payload); } catch { /* listener error isolated */ }
        }
    };

    let activeInteractions = null;

    const applyOpenDrawer = (gravity) => {
        const drawers = surface.querySelectorAll('.android-drawer');
        const scrim = surface.querySelector('.drawer-scrim');
        let opened = false;

        for (const d of drawers) {
            const isStart = d.classList.contains('drawer-start');
            const isEnd = d.classList.contains('drawer-end');
            const isBottom = d.classList.contains('drawer-bottom');
            const match =
                (gravity === 'start' || gravity === 'left') && isStart ||
                (gravity === 'end' || gravity === 'right') && isEnd ||
                gravity === 'bottom' && isBottom;

            if (match) {
                d.style.transform = isBottom ? 'translateY(0%)' : 'translateX(0%)';
                d.setAttribute('data-drawer-open', 'true');
                opened = true;
            } else {
                d.style.transform = isEnd ? 'translateX(100%)' : isBottom ? 'translateY(100%)' : 'translateX(-100%)';
                d.setAttribute('data-drawer-open', 'false');
            }
        }

        if (scrim) {
            scrim.style.opacity = opened ? '1' : '0';
            scrim.style.pointerEvents = opened ? 'auto' : 'none';
        }
        return opened;
    };

    const controller = {
        engine,
        element: surface,

        async init(projectOrFileUri) {
            await engine.init(projectOrFileUri);
            emit('init', {
                projectRoot: engine.context.projectRoot,
                resPath: engine.context.resPath
            });
            return controller;
        },

        async render(xml, renderOptions = {}) {
            const source = xml !== undefined ? xml : state.lastXml;
            state.lastXml = source;
            if (Number.isFinite(renderOptions.width)) state.width = renderOptions.width;
            if (Number.isFinite(renderOptions.height)) state.height = renderOptions.height;
            if (renderOptions.darkMode !== undefined) {
                state.darkMode = Boolean(renderOptions.darkMode);
                engine.setDarkMode(state.darkMode);
            }
            syncSurfaceAttrs();

            const result = await engine.render(source, state.width, state.height, renderOptions);
            surface.innerHTML = result.html || '';
            if (options.executeScripts !== false) {
                activeInteractions = bindInteractions(surface, {
                    enabled: options.interactive !== false,
                    onEvent: (ev, detail) => emit(ev, detail),
                    onNavigate: ({ layout }) => controller.renderLayout(layout).catch((err) => emit('error', err))
                });
            }

            if (renderOptions.openDrawer) {
                applyOpenDrawer(renderOptions.openDrawer);
            }

            state.lastResult = result;
            emit('render', result);
            return result;
        },

        async renderLayout(layoutName, renderOptions = {}) {
            const xml = await engine.resolver.getLayout(layoutName);
            if (!xml) {
                throw new Error(`Layout not found: @layout/${String(layoutName).replace(/^@layout\//, '')}`);
            }
            return await controller.render(xml, renderOptions);
        },

        async renderDocument(xml, docOptions = {}) {
            const source = xml !== undefined ? xml : state.lastXml;
            return await engine.renderDocument(source, {
                width: state.width,
                height: state.height,
                darkMode: state.darkMode,
                ...docOptions
            });
        },

        async setTheme(themeOrDark) {
            const isDark = themeOrDark === 'dark' || themeOrDark === true;
            state.darkMode = isDark;
            await engine.setDarkMode(isDark, { reload: Boolean(engine.context.resPath) });
            syncSurfaceAttrs();
            emit('theme', { darkMode: isDark, theme: isDark ? 'dark' : 'light' });
            if (state.lastXml) {
                return await controller.render(state.lastXml);
            }
            return null;
        },

        async setSize(width, height) {
            if (Number.isFinite(width)) state.width = width;
            if (Number.isFinite(height)) state.height = height;
            syncSurfaceAttrs();
            emit('resize', { width: state.width, height: state.height });
            if (state.lastXml) {
                return await controller.render(state.lastXml);
            }
            return null;
        },

        async setFilesystem(fsAdapter, initPath = null) {
            engine.setFilesystem(fsAdapter);
            if (initPath) await engine.init(initPath);
            else if (engine.context.resPath) await engine.reloadResources();
            emit('fs', { name: engine.context.getFS().name });
            if (state.lastXml) {
                return await controller.render(state.lastXml);
            }
            return null;
        },

        setOpenDrawer(gravity = null) {
            return applyOpenDrawer(gravity);
        },

        getState() {
            return {
                width: state.width,
                height: state.height,
                darkMode: state.darkMode,
                projectRoot: engine.context.projectRoot,
                resPath: engine.context.resPath,
                lastResult: state.lastResult
            };
        },

        getLogs() {
            return [...LogManager.logs];
        },

        clearLogs() {
            LogManager.clear();
        },

        on(listener) {
            if (typeof listener === 'function') listeners.add(listener);
            return () => listeners.delete(listener);
        },

        selectTab(index) {
            return activeInteractions ? activeInteractions.selectTab(index) : false;
        },

        goBack() {
            return activeInteractions ? activeInteractions.goBack() : false;
        },

        destroy() {
            destroyInteractions(surface);
            activeInteractions = null;
            listeners.clear();
            surface.remove();
        }
    };

    // If initial XML provided, kick off render asynchronously
    if (options.xml && options.autoRender !== false) {
        controller.render(options.xml).catch((err) => emit('error', err));
    }

    return controller;
}
