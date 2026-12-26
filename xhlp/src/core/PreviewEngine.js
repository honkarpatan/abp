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
            darkMode: options.darkMode ?? options.theme === 'dark',
            locale: options.locale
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

        if (Number.isFinite(options.density) && options.density > 0) {
            DeviceConfig.density = options.density;
        }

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
        return this;
    }

    async setDarkMode(enabled, options = {}) {
        const isDark = Boolean(enabled);
        this.context.setDarkMode(isDark);
        if (options.reload && this.context.getResourcePath()) {
            await this.reloadResources();
        }
        return this;
    }

    setDevice({ width, height, density } = {}) {
        if (Number.isFinite(width)) this.defaultWidth = width;
        if (Number.isFinite(height)) this.defaultHeight = height;
        if (Number.isFinite(density) && density > 0) DeviceConfig.density = density;
        return this;
    }

    async render(xmlContent, width = this.defaultWidth, height = this.defaultHeight) {
        const w = Number.isFinite(width) ? width : this.defaultWidth;
        const h = Number.isFinite(height) ? height : this.defaultHeight;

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

            const html = await this._renderNode(ast, 'Root', w, h, { includeStack: new Set(), nodePath: '0' });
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

        const inDrawer = Boolean(context.inDrawer || (node.type && node.type.includes('DrawerLayout')));
        const nextContext = { ...context, layoutDirection: currentDir, inDrawer };
        if (inDrawer) {
            node._inDrawer = true;
        }
        const renderer = this.viewFactory.create(node.type);

        if (!renderer) {
            return `<div style="border:1px dashed #EF4444; padding:10px; color:#DC2626;">ClassNotFound: ${escapeHtml(node.type)}</div>`;
        }

        renderer.menuInflater = this.menuInflater;
        renderer.xmlParser = this.parser;
        renderer.linker = this.linker;
        renderer.renderSubLayout = async (xmlString, pType = 'ViewGroup', subW = availableW, subH = availableH) => {
            const subAst = this.parser.parse(xmlString);
            return await this._renderNode(subAst, pType, subW, subH, nextContext);
        };

        const currentPath = context.nodePath || '0';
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
                const childCtx = child?.__includeStack
                    ? { ...nextContext, includeStack: child.__includeStack, nodePath: childPath }
                    : { ...nextContext, nodePath: childPath };
                const nextW = overrideW !== null && overrideW !== undefined ? overrideW : availableW;
                const nextH = overrideH !== null && overrideH !== undefined ? overrideH : availableH;
                return await this._renderNode(child, pType, nextW, nextH, childCtx);
            };

            if (typeof renderer.renderWithBounds === 'function') {
                return injectPath(await renderer.renderWithBounds(hydratedNode, availableW, availableH, renderChild, parentType));
            }
            return injectPath(await renderer.render(hydratedNode, renderChild, parentType));
        }

        return injectPath(await renderer.render(node, parentType));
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
