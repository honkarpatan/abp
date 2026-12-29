import { ProjectContext } from './ProjectContext.js';
import { XmlParser } from '../parsers/XmlParser.js';
import { ResourceResolver } from '../resolvers/ResourceResolver.js';
import { LayoutComposer } from './LayoutComposer.js';
import { ProjectLinker } from './ProjectLinker.js';
import { LogManager } from './LogManager.js';
import { DeviceConfig } from '../device/DeviceConfig.js';
import { ResolvedTreeBuilder } from '../compiler/ResolvedTreeBuilder.js';
import { NativeServerClient } from '../client/NativeServerClient.js';
import {
    buildNativeHtmlFragment,
    buildNativeHtmlDocument
} from '../overlay/NativeCanvasOverlay.js';
import {
    flattenNativeNodes,
    createBlueprintSolverShim
} from '../blueprint/NativeBlueprintAdapter.js';
import { normalizeViewport, nextRevision } from '../protocol/nativeProtocol.js';
import { escapeHtml } from '../utils/htmlUtils.js';

/**
 * XHLN — XML Hybrid Layout Native Preview Engine.
 *
 * Separate module from `xhlp/` (does NOT run JS HTML/CSS layout solvers).
 * Architecture:
 *   1. Parses XML & resolves all resources (`@string`, `@color`, `@dimen`, `@style`, `?attr`, `@drawable` incl. base64 images) locally via VFS.
 *   2. Sends clean Resolved JSON Tree to the Android Companion Server (`external/`).
 *   3. Receives 100% real native Android ViewTree bounds + PNG/WebP bitmap.
 *   4. Renders XHLP-compatible preview HTML fragment + hit-test overlay + Blueprint nodeMap shim.
 */
export class NativePreviewEngine {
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
            orientation: options.orientation,
            darkMode: options.darkMode ?? options.theme === 'dark',
            locale: options.locale,
            layoutDirection: options.layoutDirection,
            apiLevel: options.apiLevel
        };

        this.context = options.context || new ProjectContext(contextOptions);
        this.parser = options.parser || new XmlParser();
        this.resolver = options.resolver || new ResourceResolver(this.context);
        this.composer = new LayoutComposer(this.parser, this.resolver);
        this.linker = new ProjectLinker(this.context, this.parser);
        this.treeBuilder = options.treeBuilder || new ResolvedTreeBuilder(this.resolver, this.parser, this.composer);
        this.client = options.client || new NativeServerClient({
            serverUrl: options.serverUrl,
            host: options.host,
            port: options.port,
            token: options.token,
            timeoutMs: options.timeoutMs,
            fetch: options.fetch
        });

        this.defaultWidth = Number.isFinite(options.width) ? options.width : DeviceConfig.width;
        this.defaultHeight = Number.isFinite(options.height) ? options.height : DeviceConfig.height;
        this.bitmapFormat = options.bitmapFormat || 'png';

        this._resourcesDirty = false;
        this._disposed = false;
        this._lastNodeIndex = new Map();
        this._lastNativeResponse = null;
        this._lastBounds = new Map();
        this._lastDiagnostics = [];
        this._lastResolvedTree = null;
        this._perfStats = {
            lastRenderMs: 0,
            lastNativeMs: 0,
            totalRenders: 0,
            totalRenderMs: 0,
            avgRenderMs: 0,
            lastNodeCount: 0,
            lastRevision: 0
        };
    }

    async init(fileOrProjectPath) {
        await this.context.initialize(fileOrProjectPath);
        await this.reloadResources();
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

    setServer(options = {}) {
        this.client.configure(options);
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
            prev.darkMode !== next.darkMode ||
            prev.locale !== next.locale ||
            prev.layoutDirection !== next.layoutDirection ||
            prev.orientation !== next.orientation ||
            prev.densityDpi !== next.densityDpi ||
            prev.apiLevel !== next.apiLevel
        );
        if (affectsResources && this.context.getResourcePath()) {
            this._resourcesDirty = true;
        }
        return this;
    }

    setDevice(opts = {}) {
        return this.setConfiguration(opts);
    }

    async setDarkMode(enabled, options = {}) {
        this.setConfiguration({ darkMode: Boolean(enabled) });
        if (options.reload && this.context.getResourcePath()) {
            await this.reloadResources();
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
            density: DeviceConfig.density || 2.625,
            densityDpi: 420,
            fontScale: 1.0,
            darkMode: false,
            locale: 'en',
            layoutDirection: 'ltr',
            orientation: this.defaultWidth > this.defaultHeight ? 'land' : 'port',
            apiLevel: 34
        };
    }

    async checkHealth() {
        return await this.client.health();
    }

    /**
     * Compiles XML + resources into a Resolved JSON Tree without calling the server.
     */
    async compile(xmlContent, width = this.defaultWidth, height = this.defaultHeight, options = {}) {
        if (this._resourcesDirty && this.context.getResourcePath()) {
            await this.reloadResources();
        }
        const cfg = this.getConfiguration();
        const viewport = normalizeViewport({
            ...cfg,
            widthDp: Number.isFinite(width) ? width : this.defaultWidth,
            heightDp: Number.isFinite(height) ? height : this.defaultHeight
        });
        const built = await this.treeBuilder.build(xmlContent, {
            revision: options.revision ?? nextRevision(),
            viewport,
            includeBitmapData: options.includeBitmapData !== false,
            maxBitmapBytes: options.maxBitmapBytes
        });
        this._lastNodeIndex = built.nodeIndex;
        this._lastResolvedTree = built;
        return built;
    }

    /**
     * Full native render pass: XML -> Resolved JSON -> Companion Server (`/v1/render`) -> HTML fragment + bounds + bitmap.
     */
    async render(xmlContent, width = this.defaultWidth, height = this.defaultHeight, options = {}) {
        return await this._execute(xmlContent, width, height, { ...options, geometryOnly: false });
    }

    /**
     * Geometry-only native pass: XML -> Resolved JSON -> Companion Server (`/v1/measure`) -> exact bounds (no bitmap encoding).
     */
    async measureOnly(xmlContent, width = this.defaultWidth, height = this.defaultHeight, options = {}) {
        return await this._execute(xmlContent, width, height, { ...options, geometryOnly: true });
    }

    async _execute(xmlContent, width, height, options = {}) {
        const startMs = Date.now();
        const w = Number.isFinite(width) ? width : this.defaultWidth;
        const h = Number.isFinite(height) ? height : this.defaultHeight;

        try {
            const compiled = await this.compile(xmlContent, w, h, {
                revision: options.revision,
                includeBitmapData: !options.geometryOnly && options.includeBitmapData !== false
            });

            const payload = {
                revision: compiled.revision,
                viewport: compiled.viewport,
                root: compiled.root,
                drawables: compiled.drawables,
                bitmapFormat: options.bitmapFormat || this.bitmapFormat
            };

            const nativeResponse = options.geometryOnly
                ? await this.client.measure(payload, { cancelPrevious: options.cancelPrevious })
                : await this.client.render(payload, { cancelPrevious: options.cancelPrevious, bitmapFormat: payload.bitmapFormat });

            this._lastNativeResponse = nativeResponse;
            this._lastBounds = new Map();
            const flatNodes = flattenNativeNodes(nativeResponse.nodes || []);
            for (const n of flatNodes) {
                const key = n.androidId || n.nodeId;
                if (key) this._lastBounds.set(key, n);
            }

            const combinedDiagnostics = [
                ...(compiled.diagnostics || []),
                ...(Array.isArray(nativeResponse.diagnostics) ? nativeResponse.diagnostics : [])
            ];
            this._lastDiagnostics = combinedDiagnostics;

            const elapsedMs = Math.max(0, Date.now() - startMs);
            this._perfStats.lastRenderMs = elapsedMs;
            this._perfStats.lastNativeMs = Number(nativeResponse.renderTimeMs) || 0;
            this._perfStats.totalRenders += 1;
            this._perfStats.totalRenderMs += elapsedMs;
            this._perfStats.avgRenderMs = Number((this._perfStats.totalRenderMs / this._perfStats.totalRenders).toFixed(2));
            this._perfStats.lastNodeCount = flatNodes.length;
            this._perfStats.lastRevision = Number(nativeResponse.revision ?? compiled.revision);

            const html = buildNativeHtmlFragment(nativeResponse, { width: w, height: h });

            return {
                html,
                width: w,
                height: h,
                revision: this._perfStats.lastRevision,
                renderTimeMs: this._perfStats.lastNativeMs,
                totalTimeMs: elapsedMs,
                viewport: nativeResponse.viewport || compiled.viewport,
                nodes: nativeResponse.nodes || [],
                bitmapBase64: nativeResponse.bitmapBase64 || null,
                bitmapMime: nativeResponse.bitmapMime || 'image/png',
                diagnostics: combinedDiagnostics,
                blueprintSolver: createBlueprintSolverShim(nativeResponse.nodes || [], compiled.nodeIndex),
                isNative: true
            };
        } catch (err) {
            LogManager.e('NativePreviewEngine', err?.message || String(err));
            return {
                html: `<div class="xhln-error" style="border:1.5px solid #ef4444;background:#fef2f2;color:#991b1b;padding:12px;font-family:monospace;font-size:12px;border-radius:6px;"><strong>XHLN Native Server Error</strong><div style="margin-top:4px;">${escapeHtml(err?.message || String(err))}</div></div>`,
                width: w,
                height: h,
                error: err?.message || String(err),
                errorCode: err?.code || 'RENDER_FAILED',
                diagnostics: [{ level: 'error', tag: 'NativePreviewEngine', message: err?.message || String(err) }],
                isNative: true
            };
        }
    }

    async renderDocument(xmlContent, options = {}) {
        const res = await this.render(xmlContent, options.width, options.height, options);
        return buildNativeHtmlDocument(res.html, {
            title: options.title,
            darkMode: options.darkMode ?? this.getConfiguration().darkMode
        });
    }

    getBounds() {
        return this._lastBounds;
    }

    getNodeById(id) {
        const clean = String(id || '').replace(/^@\+?id\//, '');
        return this._lastBounds.get(clean) || null;
    }

    getLastResolvedTree() {
        return this._lastResolvedTree;
    }

    getLastResponse() {
        return this._lastNativeResponse;
    }

    getBlueprintSolver() {
        if (!this._lastNativeResponse) return null;
        return createBlueprintSolverShim(this._lastNativeResponse.nodes || [], this._lastNodeIndex);
    }

    hitTest(xDp, yDp) {
        const flat = flattenNativeNodes(this._lastNativeResponse?.nodes || []);
        for (let i = flat.length - 1; i >= 0; i--) {
            const n = flat[i];
            if (!n || n.visibility === 'gone') continue;
            const b = n.boundsDp;
            if (!b) continue;
            if (xDp >= b.x && xDp <= b.x + b.width && yDp >= b.y && yDp <= b.y + b.height) {
                return n;
            }
        }
        return null;
    }

    getDiagnostics() {
        return this._lastDiagnostics;
    }

    getPerfStats() {
        return { ...this._perfStats };
    }

    dispose() {
        this._disposed = true;
        this.client.cancelPending();
    }
}
