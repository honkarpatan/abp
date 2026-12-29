/**
 * Node.js subpath export (`xhlp/node`).
 * Includes createNodeFS() while keeping the main `xhlp` entry 100% browser/WebView-safe.
 */
export { createNodeFS } from './adapters/nodeFS.js';
export {
    createXHLP,
    renderXml,
    renderDocument,
    PreviewEngine,
    ProjectContext,
    ResourceResolver,
    createMemoryFS,
    normalizeFSAdapter,
    buildHtmlDocument,
    ENGINE_STYLES,
    getEngineStyles,
    MeasureSpec,
    MeasureSpecMode,
    ResourceQualifierResolver
} from './index.js';
