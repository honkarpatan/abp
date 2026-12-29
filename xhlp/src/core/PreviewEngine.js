import { ProjectContext } from './ProjectContext.js';
import { XmlParser } from '../parsers/XmlParser.js';
import { ResourceResolver } from '../resolvers/ResourceResolver.js';
import { ViewFactory } from '../renderers/ViewFactory.js';
import { MenuInflater } from '../parsers/MenuInflater.js';
import { LayoutComposer } from './LayoutComposer.js';
import { ProjectLinker } from './ProjectLinker.js';
import { LogManager } from './LogManager.js';
import { DeviceConfig } from '../device/DeviceConfig.js';
import { buildHtmlDocument } from '../host/renderDocument.js';
import { getStandaloneInteractionScript } from '../host/interactions.js';
import { MeasureSpec, MeasureSpecMode } from '../solvers/MeasureSpec.js';
import { escapeHtml, findOpeningRootOffset, getAttr } from '../utils/htmlUtils.js';

/**
 * Pure, storage-agnostic Android XML-to-HTML rendering engine.
 * Accepts any pluggable FileSystemAdapter (`options.fs`) or zero filesystem.
 * Outputs clean Android layout HTML with ZERO extra buttons/toolbars/chrome.
 */
export class PreviewEngine {
    constructor(options = {}) {
        const contextOptions = {
            fs: options.fs,
            projectRoot: options.projectRoot,
            resPath: options.resPath,
            width: Number.isFinite(options.width) ? options.width : DeviceConfig.width,
            height: Number.isFinite(options.height) ? options.height : DeviceConfig.height,
            density: Number.isFinite(options.density) && options.density > 0 ? options.density : undefined,
            densityDpi: Number.isFinite(options.densityDpi) && options.densityDpi > 0 ? options.densityDpi : undefined,
            fontScale: Number.isFinite(options.fontScale) && options.fontScale > 0 ? options.fontScale : undefined,
            nonlinearFontScale: options.nonlinearFontScale,
            orientation: options.orientation,
            darkMode: options.darkMode ?? options.theme === 'dark',
            locale: options.locale,
            layoutDirection: options.layoutDirection,
            apiLevel: options.apiLevel,
            smallestWidthDp: options.smallestWidthDp,
            screenWidthDp: options.screenWidthDp,
            screenHeightDp: options.screenHeightDp,
            screenSize: options.screenSize
        };

        this.context = options.context || new ProjectContext(contextOptions);
        this.parser = options.parser || new XmlParser();
        this.resolver = options.resolver || new ResourceResolver(this.context);
        this.viewFactory = options.viewFactory || new ViewFactory(this.resolver);
        this.menuInflater = new MenuInflater(this.resolver);
        this.composer = new LayoutComposer(this.parser, this.resolver);
        this.linker = new ProjectLinker(this.context, this.parser);

        this.defaultWidth = Number.isFinite(options.width) ? options.width : DeviceConfig.width;
        this.defaultHeight = Number.isFinite(options.height) ? options.height : DeviceConfig.height;

        this._resourcesDirty = false;
        this._disposed = false;
        this._lastAst = null;
        this._lastViewTree = null;
        this._lastBounds = new Map();
        this._nodeIndex = new Map();
        this._lastDiagnostics = [];
        this._lastUnsupportedViews = [];
        this._lastSolverPasses = 0;
        this._lastSolverConverged = null;
        this._perfStats = {
            lastRenderMs: 0,
            totalRenders: 0,
            totalRenderMs: 0,
            avgRenderMs: 0,
            lastNodeCount: 0,
            lastSolverPasses: 0,
            solverConverged: null
        };

        LogManager.i('Zygote', 'Process com.android.preview started');
    }

    async init(fileOrProjectPath) {
        const startTime = Date.now();
        try {
            await this.context.initialize(fileOrProjectPath);
            await this.reloadResources();
            LogManager.i('ResourcesManager', `Resources loaded in ${Date.now() - startTime}ms`);
        } catch (e) {
            LogManager.e('ResourcesManager', `Failed to load resources: ${e.message}`);
        }
        return this;
    }

    async reloadResources() {
        this._resourcesDirty = false;
        if (typeof this.resolver.clearCaches === 'function') {
            this.resolver.clearCaches();
        }
        if (this.context.getResourcePath()) {
            await this.resolver.loadResources();
            await this.linker.scan();
        } else {
            this.linker.clear();
        }
        return this;
    }

    setFilesystem(fsAdapter) {
        if (typeof this.context.setFS === 'function') {
            this.context.setFS(fsAdapter);
        }
        if (this.resolver.styleParser?.setFS) this.resolver.styleParser.setFS(this.context.fs);
        if (this.resolver.manifestParser?.setFS) this.resolver.manifestParser.setFS(this.context.fs);
        this._resourcesDirty = true;
        return this;
    }

    setConfiguration(partial = {}) {
        if (this._disposed) return this;
        const prev = this.getConfiguration();
        if (Number.isFinite(partial.width) && partial.width > 0) this.defaultWidth = partial.width;
        if (Number.isFinite(partial.height) && partial.height > 0) this.defaultHeight = partial.height;
        if (typeof this.context.setConfiguration === 'function') {
            this.context.setConfiguration(partial);
        }
        const next = this.getConfiguration();
        const affectsResources = (
            prev.darkMode !== next.darkMode
            || prev.locale !== next.locale
            || prev.layoutDirection !== next.layoutDirection
            || prev.orientation !== next.orientation
            || prev.smallestWidthDp !== next.smallestWidthDp
            || prev.screenWidthDp !== next.screenWidthDp
            || prev.screenHeightDp !== next.screenHeightDp
            || prev.densityDpi !== next.densityDpi
            || prev.apiLevel !== next.apiLevel
        );
        if (affectsResources && this.context.getResourcePath()) {
            this._resourcesDirty = true;
        }
        return this;
    }

    getConfiguration() {
        if (typeof this.context.getConfiguration === 'function') {
            return this.context.getConfiguration();
        }
        return {
            width: this.defaultWidth,
            height: this.defaultHeight,
            density: DeviceConfig.density || 1,
            densityDpi: Math.round((DeviceConfig.density || 1) * 160),
            fontScale: 1,
            darkMode: Boolean(this.context.isDarkMode?.()),
            locale: this.context.locale || null,
            layoutDirection: 'ltr',
            orientation: this.defaultWidth > this.defaultHeight ? 'land' : 'port',
            apiLevel: 34
        };
    }

    async setDarkMode(enabled, options = {}) {
        const isDark = Boolean(enabled);
        this.setConfiguration({ darkMode: isDark });
        if (options.reload && this.context.getResourcePath()) {
            await this.reloadResources();
        }
        return this;
    }

    setDevice({ width, height, density, densityDpi, fontScale, orientation, locale, layoutDirection, apiLevel } = {}) {
        const patch = {};
        if (Number.isFinite(width)) patch.width = width;
        if (Number.isFinite(height)) patch.height = height;
        if (Number.isFinite(density) && density > 0) patch.density = density;
        if (Number.isFinite(densityDpi) && densityDpi > 0) patch.densityDpi = densityDpi;
        if (Number.isFinite(fontScale) && fontScale > 0) patch.fontScale = fontScale;
        if (orientation) patch.orientation = orientation;
        if (locale !== undefined) patch.locale = locale;
        if (layoutDirection) patch.layoutDirection = layoutDirection;
        if (Number.isFinite(apiLevel) && apiLevel > 0) patch.apiLevel = apiLevel;
        return this.setConfiguration(patch);
    }

    async render(xmlContent, width = this.defaultWidth, height = this.defaultHeight) {
        const w = Number.isFinite(width) ? width : this.defaultWidth;
        const h = Number.isFinite(height) ? height : this.defaultHeight;
        const startMs = Date.now();
        const logStartIdx = LogManager.logs.length;

        this._lastBounds = new Map();
        this._nodeIndex = new Map();
        this._lastUnsupportedViews = [];
        this._lastSolverPasses = 0;
        this._lastSolverConverged = null;

        if (this._resourcesDirty && this.context.getResourcePath()) {
            await this.reloadResources();
        }

        try {
            const ast = this.parser.parse(xmlContent);
            if (!ast) throw new Error('XML Parser returned null AST');

            if (ast.type === 'menu') {
                return await this._renderMenuPreview(ast, w, h);
            }

            const fitsAttr = getAttr(ast.attributes, 'fitsSystemWindows');
            const isFullScreen = getAttr(ast.attributes, 'windowFullscreen') === 'true' || fitsAttr === 'false';

            let statusBarColor = null;
            this._findNodeById(ast, 'status_bar', (node) => {
                const bgAttr = getAttr(node.attributes, 'background');
                if (bgAttr) statusBarColor = this.resolver.resolveColor(bgAttr);
            });

            if (!statusBarColor) {
                const primaryDark = this.resolver.resolveColor('?attr/colorPrimaryDark');
                statusBarColor = this.resolver.resolveColor('?android:attr/statusBarColor') || primaryDark || '#3700B3';
            }

            // Reset previous ConstraintLayout solver so non-ConstraintLayout layouts (e.g. RelativeLayout) never inherit stale blueprint overlays
            if (typeof window !== 'undefined') {
                window.__latestConstraintSolver = null;
            }

            this._lastAst = ast;
            const viewTree = this._buildViewTree(ast, '0');
            this._lastViewTree = viewTree;

            const html = await this._renderNode(ast, 'Root', w, h, { includeStack: new Set(), nodePath: '0' });

            const elapsedMs = Math.max(0, Date.now() - startMs);
            const renderLogs = LogManager.logs.slice(logStartIdx);
            this._lastDiagnostics = renderLogs
                .filter((entry) => entry.level === LogManager.WARN || entry.level === LogManager.ERROR)
                .map((entry) => ({
                    level: entry.level === LogManager.ERROR ? 'error' : 'warning',
                    tag: entry.tag,
                    message: entry.msg
                }));

            this._perfStats.lastRenderMs = elapsedMs;
            this._perfStats.totalRenders += 1;
            this._perfStats.totalRenderMs += elapsedMs;
            this._perfStats.avgRenderMs = Number((this._perfStats.totalRenderMs / this._perfStats.totalRenders).toFixed(2));
            this._perfStats.lastNodeCount = this._nodeIndex.size;
            this._perfStats.lastSolverPasses = this._lastSolverPasses;
            this._perfStats.solverConverged = this._lastSolverConverged;

            return { html, statusBarColor, isFullScreen, fitsSystemWindows: fitsAttr, width: w, height: h };
        } catch (e) {
            LogManager.e('AndroidRuntime', `FATAL EXCEPTION: ${e.message}`);
            return {
                html: `<div class="android-view-error"><h3>Runtime Exception</h3><p>${escapeHtml(e.message)}</p></div>`,
                statusBarColor: '#330000',
                isFullScreen: false,
                width: w,
                height: h,
                error: e.message
            };
        }
    }

    async renderLayout(layoutName, width = this.defaultWidth, height = this.defaultHeight) {
        const xml = await this.resolver.getLayout(layoutName);
        if (!xml) {
            throw new Error(`Layout not found: @layout/${String(layoutName).replace(/^@layout\//, '')}`);
        }
        return await this.render(xml, width, height);
    }

    /**
     * Renders an Android XML layout into a complete zero-chrome HTML5 document.
     */
    async renderDocument(xmlContent, options = {}) {
        const w = Number.isFinite(options.width) ? options.width : this.defaultWidth;
        const h = Number.isFinite(options.height) ? options.height : this.defaultHeight;
        const darkMode = options.darkMode !== undefined ? Boolean(options.darkMode) : this.context.isDarkMode?.();
        const rendered = await this.render(xmlContent, w, h);

        return buildHtmlDocument(rendered.html, {
            title: options.title,
            darkMode,
            width: options.fixedSize ? w : undefined,
            height: options.fixedSize ? h : undefined,
            background: options.background,
            foreground: options.foreground,
            extraCss: options.extraCss,
            extraScript: options.extraScript !== undefined ? options.extraScript : getStandaloneInteractionScript(),
            statusBarColor: rendered.statusBarColor,
            viewport: options.viewport
        });
    }

    async _renderMenuPreview(menuAst, width, height) {
        const menuItems = this.menuInflater.parse(menuAst);
        const syntheticRoot = {
            type: 'ConstraintLayout',
            attributes: { 'android:layout_width': 'match_parent', 'android:layout_height': 'match_parent', 'android:background': '#FFFFFF' },
            children: [
                {
                    type: 'Toolbar',
                    attributes: {
                        'android:id': '@+id/preview_toolbar',
                        'android:layout_width': 'match_parent',
                        'android:layout_height': '?attr/actionBarSize',
                        'android:background': '?attr/colorPrimary',
                        'app:title': 'Menu Preview',
                        'app:titleTextColor': '#FFFFFF',
                        'android:elevation': '4dp',
                        'app:layout_constraintTop_toTopOf': 'parent'
                    },
                    children: [],
                    menuItems
                },
                {
                    type: 'TextView',
                    attributes: {
                        'android:layout_width': 'wrap_content',
                        'android:layout_height': 'wrap_content',
                        'android:text': 'Menu Preview Mode',
                        'android:textColor': '#757575',
                        'app:layout_constraintStart_toStartOf': 'parent',
                        'app:layout_constraintEnd_toEndOf': 'parent',
                        'app:layout_constraintTop_toBottomOf': '@+id/preview_toolbar',
                        'app:layout_constraintBottom_toBottomOf': 'parent'
                    }
                }
            ]
        };

        const html = await this._renderNode(syntheticRoot, 'Root', width, height, { includeStack: new Set() });
        return { html, statusBarColor: '#3700B3', isFullScreen: false, fitsSystemWindows: true, width, height };
    }

    async _renderNode(rawNode, parentType, availableW, availableH, context = {}) {
        if (!rawNode) return '';

        const includeStack = context.includeStack || new Set();

        if (rawNode.type === 'include') {
            const expanded = await this.composer.expandInclude(rawNode, includeStack);
            if (!expanded) return '';
            if (expanded.node) {
                return await this._renderNode(expanded.node, parentType, availableW, availableH, {
                    ...context,
                    includeStack: expanded.includeStack
                });
            }
            return `<div class="android-view unsupported-view" style="border:1.5px dashed #F59E0B; padding:6px; font-family:monospace; font-size:11px; color:#B45309;">Invalid &lt;include&gt;</div>`;
        }

        if (rawNode.type === 'merge') {
            const parts = await Promise.all(
                (rawNode.children || []).map((child) =>
                    this._renderNode(child, parentType, availableW, availableH, context)
                )
            );
            return parts.join('');
        }

        const node = this.composer.applyToolsOverrides(rawNode);
        const attr = node.attributes || {};

        if (
            (node.type === 'fragment' || node.type.endsWith('FragmentContainerView') || node.type === 'ViewStub') &&
            (!node.children || node.children.length === 0)
        ) {
            const fragName = String(attr['android:name'] || attr['class'] || '');
            if (fragName.includes('SupportMapFragment') || fragName.includes('MapFragment')) {
                const mapRenderer = this.viewFactory.create('MapView');
                if (mapRenderer) {
                    return await mapRenderer.render(node, parentType);
                }
            }
            const sub = await this.composer.expandFragmentOrStub(node, includeStack);
            if (sub?.node) {
                const subNode = {
                    type: 'FrameLayout',
                    attributes: { ...attr },
                    children: [sub.node]
                };
                return await this._renderNode(subNode, parentType, availableW, availableH, {
                    ...context,
                    includeStack: sub.includeStack
                });
            }
        }

        const explicitDir = getAttr(attr, 'layoutDirection');
        const currentDir = explicitDir || context.layoutDirection || 'ltr';
        if (!explicitDir) node.attributes = { ...attr, 'android:layoutDirection': currentDir };

        // Propagate MeasureSpec through the layout hierarchy
        const parentWSpec = context.widthSpec || MeasureSpec.makeMeasureSpec(availableW, MeasureSpecMode.EXACTLY);
        const parentHSpec = context.heightSpec || MeasureSpec.makeMeasureSpec(availableH, MeasureSpecMode.EXACTLY);
        const resolveDimToken = (val) => {
            if (!val || val === 'wrap_content') return 'wrap_content';
            if (val === 'match_parent' || val === 'fill_parent') return 'match_parent';
            if (val === '0dp') return 0;
            const parsed = this.resolver?.dimenParser
                ? parseFloat(this.viewFactory.create('View')?.converter?.parse(val, this.resolver))
                : parseFloat(val);
            return Number.isFinite(parsed) && parsed > 0 ? parsed : 'wrap_content';
        };
        const widthSpec = MeasureSpec.getChildMeasureSpec(parentWSpec, 0, resolveDimToken(getAttr(attr, 'layout_width')));
        const heightSpec = MeasureSpec.getChildMeasureSpec(parentHSpec, 0, resolveDimToken(getAttr(attr, 'layout_height')));
        const currentPath = context.nodePath || '0';
        const indexedEntry = this._nodeIndex.get(currentPath);
        if (indexedEntry) {
            indexedEntry.measureSpecs = { widthSpec, heightSpec };
        }

        const localThemeRef = attr['android:theme'] || attr.theme;
        let activeOverlay = context.themeOverlay || null;
        if (localThemeRef && this.resolver?.themeResolver?.resolveStyleHierarchy) {
            const localOverlay = this.resolver.themeResolver.resolveStyleHierarchy(localThemeRef);
            if (localOverlay && Object.keys(localOverlay).length > 0) {
                activeOverlay = activeOverlay ? { ...activeOverlay, ...localOverlay } : { ...localOverlay };
            }
        }
        if (activeOverlay) {
            node.attributes = { ...node.attributes, __theme_overlay__: activeOverlay };
        }

        const inDrawer = Boolean(context.inDrawer || (node.type && node.type.includes('DrawerLayout')));
        const nextContext = { ...context, layoutDirection: currentDir, inDrawer, widthSpec, heightSpec, themeOverlay: activeOverlay };
        if (inDrawer) {
            node._inDrawer = true;
        }
        const renderer = this.viewFactory.create(node.type);

            if (!renderer) {
                this._lastUnsupportedViews.push(node.type);
                return `<div style="border:1px dashed #EF4444; padding:10px; color:#DC2626;">ClassNotFound: ${escapeHtml(node.type)}</div>`;
            }
            if (renderer.constructor?.name === 'UnsupportedView') {
                this._lastUnsupportedViews.push(node.type);
            }

            renderer.menuInflater = this.menuInflater;
            renderer.xmlParser = this.parser;
            renderer.linker = this.linker;
            renderer.renderSubLayout = async (xmlString, pType = 'ViewGroup', subW = availableW, subH = availableH) => {
                const subAst = this.parser.parse(xmlString);
                return await this._renderNode(subAst, pType, subW, subH, nextContext);
            };

            const injectPath = (html) => {
                if (!html || typeof html !== 'string' || !currentPath) return html;
                const offset = findOpeningRootOffset(html);
                const prefix = html.slice(0, offset);
                const tail = html.slice(offset);
                const patched = tail.replace(/^(<[a-zA-Z][\w:-]*)(\s|>|\/)/, (m, open, sep) => {
                    if (/data-xhlp-path=/.test(tail.slice(0, 260))) return m;
                    return `${open} data-xhlp-path="${escapeHtml(currentPath)}"${sep}`;
                });
                return prefix + patched;
            };

            if (this.viewFactory.isViewGroup(renderer)) {
                const resolvedChildren = [];
                for (const child of node.children || []) {
                    if (child?.type === 'include') {
                        const expanded = await this.composer.expandInclude(child, includeStack);
                        if (expanded?.node) {
                            if (expanded.node.type === 'merge') {
                                resolvedChildren.push(...(expanded.node.children || []));
                            } else {
                                resolvedChildren.push({ ...expanded.node, __includeStack: expanded.includeStack });
                            }
                        } else if (expanded) {
                            resolvedChildren.push(child);
                        }
                    } else {
                        resolvedChildren.push(child);
                    }
                }
                const hydratedNode = { ...node, children: resolvedChildren };
                const childIndexMap = new WeakMap();
                resolvedChildren.forEach((c, idx) => {
                    if (c && typeof c === 'object') childIndexMap.set(c, idx);
                });

                const renderChild = async (child, pType, overrideW, overrideH) => {
                    const idx = childIndexMap.has(child) ? childIndexMap.get(child) : resolvedChildren.indexOf(child);
                    const childPath = idx >= 0 ? `${currentPath}.${idx}` : currentPath;
                    const nextW = overrideW !== null && overrideW !== undefined ? overrideW : availableW;
                    const nextH = overrideH !== null && overrideH !== undefined ? overrideH : availableH;
                    const childWSpec = overrideW !== null && overrideW !== undefined
                        ? MeasureSpec.makeMeasureSpec(overrideW, MeasureSpecMode.EXACTLY)
                        : widthSpec;
                    const childHSpec = overrideH !== null && overrideH !== undefined
                        ? MeasureSpec.makeMeasureSpec(overrideH, MeasureSpecMode.EXACTLY)
                        : heightSpec;
                    const childCtx = child?.__includeStack
                        ? { ...nextContext, includeStack: child.__includeStack, nodePath: childPath, widthSpec: childWSpec, heightSpec: childHSpec }
                        : { ...nextContext, nodePath: childPath, widthSpec: childWSpec, heightSpec: childHSpec };
                    return await this._renderNode(child, pType, nextW, nextH, childCtx);
                };

                if (typeof renderer.renderWithBounds === 'function') {
                    const out = await renderer.renderWithBounds(hydratedNode, availableW, availableH, renderChild, parentType);
                    if (renderer.solver && renderer.solver.nodeMap instanceof Map) {
                        this._lastSolverPasses = renderer.solver.lastPassCount || this._lastSolverPasses;
                        this._lastSolverConverged = renderer.solver.converged ?? this._lastSolverConverged;
                        renderer.solver.nodeMap.forEach((st, sid) => {
                            if (!sid || sid.startsWith('__auto_id_')) return;
                            this._lastBounds.set(sid, {
                                x: st.x,
                                y: st.y,
                                width: Math.ceil(st.w),
                                height: Math.ceil(st.h),
                                baseline: st.baseline,
                                isGuideline: Boolean(st.isGuideline),
                                isGone: Boolean(st.isGone)
                            });
                        });
                    }
                    return injectPath(out);
                }
                return injectPath(await renderer.render(hydratedNode, renderChild, parentType));
            }

            return injectPath(await renderer.render(node, parentType, availableW, availableH));
    }

    _buildViewTree(node, path) {
        if (!node) return null;
        const rawId = getAttr(node.attributes, 'id');
        const id = rawId ? String(rawId).replace(/^@\+?id\//, '').trim() : null;
        const entry = {
            id,
            type: node.type,
            path,
            attributes: { ...(node.attributes || {}) },
            children: []
        };
        this._nodeIndex.set(path, entry);
        if (id) this._nodeIndex.set(id, entry);
        if (Array.isArray(node.children)) {
            entry.children = node.children.map((c, idx) => this._buildViewTree(c, `${path}.${idx}`)).filter(Boolean);
        }
        return entry;
    }

    getViewTree() {
        const attachBounds = (node) => {
            if (!node) return null;
            return {
                id: node.id,
                type: node.type,
                path: node.path,
                attributes: { ...node.attributes },
                bounds: node.id ? (this._lastBounds.get(node.id) || null) : null,
                measureSpecs: node.measureSpecs || null,
                children: node.children.map(attachBounds).filter(Boolean)
            };
        };
        return attachBounds(this._lastViewTree);
    }

    getBounds(id) {
        if (!id) return null;
        const clean = String(id).replace(/^@\+?id\//, '').trim();
        const found = this._lastBounds.get(clean);
        return found ? { ...found } : null;
    }

    resolveResource(ref) {
        if (typeof this.resolver.resolveResource === 'function') {
            return this.resolver.resolveResource(ref);
        }
        return null;
    }

    inspectAttribute(idOrPath, attrName) {
        if (!idOrPath || !attrName) return null;
        const cleanId = String(idOrPath).replace(/^@\+?id\//, '').trim();
        const entry = this._nodeIndex.get(cleanId);
        if (!entry) return null;

        const cleanAttr = String(attrName).replace(/^(?:android|app|tools):/, '');
        const attrs = entry.attributes || {};
        const chain = [];

        const lookupIn = (map) => {
            if (!map) return undefined;
            return map[attrName] ?? map[cleanAttr] ?? map[`android:${cleanAttr}`] ?? map[`app:${cleanAttr}`];
        };

        const direct = lookupIn(attrs);
        if (direct !== undefined) {
            chain.push({ source: 'direct', value: direct });
        }

        const styleRef = attrs.style || attrs['android:style'];
        if (styleRef && this.resolver?.themeResolver) {
            const styleMap = this.resolver.themeResolver.resolveStyleHierarchy(styleRef);
            const val = lookupIn(styleMap);
            if (val !== undefined) chain.push({ source: `style:${styleRef}`, value: val });
        }

        const taRef = attrs['android:textAppearance'] || attrs.textAppearance;
        if (taRef && this.resolver?.themeResolver) {
            const taMap = this.resolver.themeResolver.resolveStyleHierarchy(taRef);
            const val = lookupIn(taMap);
            if (val !== undefined) chain.push({ source: `textAppearance:${taRef}`, value: val });
        }

        if (this.resolver?.themeResolver?.currentThemeStyles) {
            const themeVal = lookupIn(this.resolver.themeResolver.currentThemeStyles);
            if (themeVal !== undefined) {
                chain.push({
                    source: `theme:${this.resolver.themeResolver.currentThemeName}`,
                    value: themeVal
                });
            }
        }

        const winner = chain[0] || null;
        const resolved = winner ? this.resolveResource(String(winner.value)) : null;

        return {
            target: cleanId,
            attribute: cleanAttr,
            found: Boolean(winner),
            rawValue: winner ? winner.value : null,
            source: winner ? winner.source : null,
            resolvedValue: resolved ? resolved.value : null,
            resourceSource: resolved ? resolved.source : null,
            chain
        };
    }

    registerView(name, renderer) {
        if (!name || !renderer) return this;
        if (typeof renderer === 'function') {
            const resolver = this.resolver;
            this.viewFactory.register(name, {
                resolver,
                render: async (node, parentType, availableW, availableH) =>
                    renderer(node, { parentType, width: availableW, height: availableH, resolver })
            });
        } else {
            this.viewFactory.register(name, renderer);
        }
        return this;
    }

    getDiagnostics() {
        const warnings = this._lastDiagnostics.filter((d) => d.level === 'warning');
        const errors = this._lastDiagnostics.filter((d) => d.level === 'error');
        return {
            warnings,
            errors,
            warningCount: warnings.length,
            errorCount: errors.length,
            unsupportedViews: Array.from(new Set(this._lastUnsupportedViews)),
            solverPasses: this._lastSolverPasses,
            solverConverged: this._lastSolverConverged
        };
    }

    getPerformanceStats() {
        return { ...this._perfStats };
    }

    getSupportMatrix() {
        const registeredViews = Array.from(this.viewFactory.registry.keys());
        return {
            engine: 'xhlp',
            version: '1.0.0',
            registeredViewCount: registeredViews.length,
            registeredViews,
            solvers: ['ConstraintSolver', 'LinearSolver', 'RelativeSolver', 'GridTrackSolver', 'TableColumnSolver', 'FlowSolver', 'CircularSolver', 'ChainSolver', 'MeasureSpec'],
            qualifiers: ['locale', 'bcp47', 'region', 'ldrtl', 'ldltr', 'sw<N>dp', 'w<N>dp', 'h<N>dp', 'screenSize', 'port', 'land', 'night', 'notnight', 'density', 'apiLevel'],
            features: {
                perInstanceConfig: true,
                fontScale: true,
                nonlinearFontScale: true,
                autoSizeTextUniform: true,
                baselineToTopAndBottom: true,
                convergenceEarlyExit: true,
                diagnostics: true,
                attributeInspection: true
            }
        };
    }

    async renderVariants(xmlContent, variants = []) {
        const results = [];
        const baseCfg = this.getConfiguration();
        for (let i = 0; i < variants.length; i++) {
            const v = variants[i] || {};
            const name = v.name || `variant_${i + 1}`;
            const cfg = {
                ...baseCfg,
                ...v,
                fs: this.context.fs,
                projectRoot: this.context.projectRoot,
                resPath: this.context.resPath
            };
            const variantEngine = new PreviewEngine(cfg);
            if (cfg.resPath) {
                await variantEngine.reloadResources();
            }
            const rendered = await variantEngine.render(xmlContent, cfg.width, cfg.height);
            results.push({
                name,
                configuration: variantEngine.getConfiguration(),
                ...rendered,
                diagnostics: variantEngine.getDiagnostics(),
                performance: variantEngine.getPerformanceStats()
            });
            variantEngine.dispose();
        }
        return results;
    }

    dispose() {
        if (this._disposed) return;
        this._disposed = true;
        if (typeof this.resolver?.clearCaches === 'function') {
            this.resolver.clearCaches();
        }
        this._lastAst = null;
        this._lastViewTree = null;
        this._lastBounds.clear();
        this._nodeIndex.clear();
        this._lastDiagnostics = [];
        this._lastUnsupportedViews = [];
    }

    _findNodeById(node, id, callback) {
        if (!node) return;
        const nodeId = getAttr(node.attributes, 'id');
        if (nodeId && (nodeId === `@+id/${id}` || nodeId === `@id/${id}`)) {
            callback(node);
        }
        if (node.children) {
            node.children.forEach((child) => this._findNodeById(child, id, callback));
        }
    }
}
