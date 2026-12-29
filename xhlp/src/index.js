/**
 * xhlp — Android XML-to-HTML Layout Preview Engine
 *
 * Pure, storage-agnostic, zero-UI-chrome rendering engine.
 * Works in browsers, Android WebView, Acode, VS Code, Electron, and Node.js.
 */

// Core Engine & High-Level API
export { PreviewEngine } from './core/PreviewEngine.js';
export { ProjectContext } from './core/ProjectContext.js';
export { LayoutComposer } from './core/LayoutComposer.js';
export { ProjectLinker } from './core/ProjectLinker.js';
export { LogManager } from './core/LogManager.js';
export { CacheManager } from './core/CacheManager.js';

// Hosting API (Zero default UI chrome)
export { mount } from './host/mount.js';
export { buildHtmlDocument } from './host/renderDocument.js';
export { createWebViewBridge } from './host/webviewBridge.js';
export { bindInteractions, destroyInteractions, getStandaloneInteractionScript } from './host/interactions.js';

// Pure minimal engine CSS (zero toolbar/button/bezel styles)
export { ENGINE_STYLES, getEngineStyles } from './styles/engineStyles.js';

// Pluggable Virtual FileSystem (VFS)
export {
    normalizeFSAdapter,
    normalizePath,
    joinPath,
    bytesToDataUrl,
    mimeTypeFromExt,
    nullFS
} from './adapters/vfs.js';
export { createMemoryFS } from './adapters/memoryFS.js';

// Parsers, Resolvers, Drawables, Solvers & Renderers
export { XmlParser } from './parsers/XmlParser.js';
export { createDOMParser, parseXmlDocument } from './parsers/domParser.js';
export { StyleParser } from './parsers/StyleParser.js';
export { ManifestParser } from './parsers/ManifestParser.js';
export { StringParser } from './parsers/StringParser.js';
export { ColorParser } from './parsers/ColorParser.js';
export { DimenParser } from './parsers/DimenParser.js';
export { MenuInflater } from './parsers/MenuInflater.js';
export { MotionSceneParser } from './parsers/MotionSceneParser.js';

export { ResourceResolver } from './resolvers/ResourceResolver.js';
export {
    ResourceQualifierResolver,
    parseResourceFolder,
    parseLocale,
    normalizeConfiguration,
    matchesQualifier,
    rankResourceFolders,
    compareFolderSpecificity,
    getFallbackCandidates
} from './resolvers/ResourceQualifierResolver.js';
export { ThemeResolver } from './resolvers/ThemeResolver.js';
export { AttributeProcessor } from './resolvers/AttributeProcessor.js';

export { DrawableLoader } from './drawables/DrawableLoader.js';
export { ShapeDrawable } from './drawables/ShapeDrawable.js';
export { VectorDrawable } from './drawables/VectorDrawable.js';
export { StateListDrawable } from './drawables/StateListDrawable.js';

export { DensityConverter } from './device/DensityConverter.js';
export { DeviceConfig } from './device/DeviceConfig.js';
export { TextMeasurer } from './text/TextMeasurer.js';
export {
    MeasureSpec,
    MeasureSpecMode,
    makeMeasureSpec,
    getMode,
    getSize,
    getChildMeasureSpec,
    resolveSizeAndState,
    createMeasuredSize,
    MATCH_PARENT,
    WRAP_CONTENT,
    MEASURED_STATE_TOO_SMALL
} from './solvers/MeasureSpec.js';
export { ConstraintSolver } from './solvers/ConstraintSolver.js';
export { LinearSolver } from './solvers/LinearSolver.js';
export { RelativeSolver } from './solvers/RelativeSolver.js';
export { DimensionEstimator } from './solvers/constraint/DimensionEstimator.js';
export { AttributeHelper } from './solvers/utils/AttributeHelper.js';

export { ViewFactory } from './renderers/ViewFactory.js';
export { BlueprintRenderer } from './renderers/blueprint/BlueprintRenderer.js';
export { escapeHtml, escapeAttr, getAttr, cleanId, patchRootElement } from './utils/htmlUtils.js';
export { ICONS, renderSvgIcon } from './utils/icons.js';
export * as editor from './editor/index.js';

import { PreviewEngine } from './core/PreviewEngine.js';

/**
 * Convenience factory: creates a ready-to-use xhlp engine instance.
 */
export function createXHLP(options = {}) {
    return new PreviewEngine(options);
}

/**
 * One-shot helper: renders an Android XML string to `{ html, statusBarColor, isFullScreen, width, height }`.
 */
export async function renderXml(xml, options = {}) {
    const engine = new PreviewEngine(options);
    if (options.initPath || options.projectRoot || options.resPath) {
        await engine.init(options.initPath || options.resPath || options.projectRoot);
    }
    return await engine.render(xml, options.width, options.height);
}

/**
 * One-shot helper: renders an Android XML string into a standalone zero-chrome HTML5 document.
 */
export async function renderDocument(xml, options = {}) {
    const engine = new PreviewEngine(options);
    if (options.initPath || options.projectRoot || options.resPath) {
        await engine.init(options.initPath || options.resPath || options.projectRoot);
    }
    return await engine.renderDocument(xml, options);
}
