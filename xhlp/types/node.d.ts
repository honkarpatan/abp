import { FileSystemAdapter } from './index';
export { createXHLP, renderXml, renderDocument, PreviewEngine, ProjectContext, ResourceResolver, createMemoryFS, normalizeFSAdapter, buildHtmlDocument, ENGINE_STYLES, getEngineStyles } from './index';
export declare function createNodeFS(options?: { baseDir?: string }): FileSystemAdapter;
