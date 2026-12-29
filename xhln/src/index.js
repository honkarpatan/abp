/**
 * xhln — XML Hybrid Layout Native Preview Engine
 *
 * Separate sibling module to `xhlp/`:
 *  - `xhlp/` = offline zero-server XML-to-HTML layout engine.
 *  - `xhln/` = hybrid engine resolving XML + resources locally, delegating measure/layout/draw
 *              to the native Android Companion Server (`external/`), and displaying the result
 *              with XHLP-style selection, Blueprint, and 60fps optimistic drag-and-drop overlays.
 */

export { NativePreviewEngine } from './core/NativePreviewEngine.js';
export { ProjectContext } from './core/ProjectContext.js';
export { LayoutComposer } from './core/LayoutComposer.js';
export { ProjectLinker } from './core/ProjectLinker.js';
export { LogManager } from './core/LogManager.js';
export { CacheManager } from './core/CacheManager.js';

export { ResolvedTreeBuilder, cssHexToAndroidHex } from './compiler/ResolvedTreeBuilder.js';
export { NativeServerClient, NativeServerError } from './client/NativeServerClient.js';
export {
    XHLN_PROTOCOL_VERSION,
    DEFAULT_NATIVE_HOST,
    DEFAULT_NATIVE_PORT,
    TOKEN_HEADER,
    PROTOCOL_HEADER,
    NativeEndpoints,
    NativeErrorCode,
    nextRevision,
    buildServerUrl,
    normalizeViewport,
    buildHeaders
} from './protocol/nativeProtocol.js';

export {
    buildNativeHtmlFragment,
    buildNativeHtmlDocument,
    attachOptimisticDrag
} from './overlay/NativeCanvasOverlay.js';

export {
    flattenNativeNodes,
    buildBlueprintNodeMap,
    createBlueprintSolverShim
} from './blueprint/NativeBlueprintAdapter.js';

export { BlueprintRenderer } from './renderers/blueprint/BlueprintRenderer.js';

export {
    normalizeFSAdapter,
    normalizePath,
    joinPath,
    bytesToDataUrl,
    mimeTypeFromExt,
    nullFS
} from './adapters/vfs.js';
export { createMemoryFS } from './adapters/memoryFS.js';

export { XmlParser } from './parsers/XmlParser.js';
export { ResourceResolver } from './resolvers/ResourceResolver.js';
export { ThemeResolver } from './resolvers/ThemeResolver.js';
export { DensityConverter } from './device/DensityConverter.js';
export { DeviceConfig } from './device/DeviceConfig.js';
export { ENGINE_STYLES, getEngineStyles } from './styles/engineStyles.js';
export { escapeHtml, escapeAttr, getAttr, cleanId } from './utils/htmlUtils.js';
export * as editor from './editor/index.js';

import { NativePreviewEngine } from './core/NativePreviewEngine.js';

/**
 * Convenience factory creating an `xhln` native preview engine instance.
 */
export function createXHLN(options = {}) {
    return new NativePreviewEngine(options);
}

/**
 * One-shot helper: resolves XML + resources and renders via the native Android companion server.
 */
export async function renderNativeXml(xml, options = {}) {
    const engine = new NativePreviewEngine(options);
    if (options.initPath || options.projectRoot || options.resPath) {
        await engine.init(options.initPath || options.resPath || options.projectRoot);
    }
    return await engine.render(xml, options.width, options.height, options);
}
