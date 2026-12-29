export interface NativeViewport {
  widthDp: number;
  heightDp: number;
  density: number;
  densityDpi: number;
  fontScale: number;
  orientation: 'port' | 'land' | string;
  nightMode: boolean;
  locale: string;
  layoutDirection: 'ltr' | 'rtl';
  apiLevel: number;
}

export interface NativeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NativeNodeGeometry {
  nodeId: string;
  androidId: string | null;
  type: string;
  boundsDp: NativeBounds;
  localBoundsDp?: NativeBounds;
  measuredSizeDp?: { width: number; height: number };
  paddingDp?: { left: number; top: number; right: number; bottom: number };
  marginDp?: { left: number; top: number; right: number; bottom: number };
  baselineDp?: number;
  visibility: 'visible' | 'invisible' | 'gone' | string;
  elevation?: number;
  zOrder?: number;
  children?: NativeNodeGeometry[];
}

export interface NativeRenderResult {
  html: string;
  width: number;
  height: number;
  revision?: number;
  renderTimeMs?: number;
  totalTimeMs?: number;
  viewport?: NativeViewport;
  nodes?: NativeNodeGeometry[];
  bitmapBase64?: string | null;
  bitmapMime?: string;
  diagnostics?: Array<{ level: string; tag: string; message: string }>;
  blueprintSolver?: { nodeMap: Map<string, any>; isNative: boolean };
  error?: string;
  errorCode?: string;
  isNative: true;
}

export interface NativeEngineOptions {
  fs?: any;
  projectRoot?: string;
  resPath?: string;
  width?: number;
  height?: number;
  density?: number;
  densityDpi?: number;
  fontScale?: number;
  darkMode?: boolean;
  locale?: string;
  layoutDirection?: 'ltr' | 'rtl';
  apiLevel?: number;
  serverUrl?: string;
  host?: string;
  port?: number;
  token?: string;
  timeoutMs?: number;
  bitmapFormat?: 'png' | 'webp';
  fetch?: typeof fetch;
}

export declare class NativePreviewEngine {
  constructor(options?: NativeEngineOptions);
  init(fileOrProjectPath: string): Promise<this>;
  reloadResources(): Promise<this>;
  setServer(options: { serverUrl?: string; host?: string; port?: number; token?: string; timeoutMs?: number }): this;
  setConfiguration(partial: Record<string, any>): this;
  setDevice(opts: Record<string, any>): this;
  setDarkMode(enabled: boolean, options?: { reload?: boolean }): Promise<this>;
  checkHealth(): Promise<any>;
  compile(xmlContent: string, width?: number, height?: number, options?: Record<string, any>): Promise<any>;
  render(xmlContent: string, width?: number, height?: number, options?: Record<string, any>): Promise<NativeRenderResult>;
  measureOnly(xmlContent: string, width?: number, height?: number, options?: Record<string, any>): Promise<NativeRenderResult>;
  renderDocument(xmlContent: string, options?: Record<string, any>): Promise<string>;
  getBounds(): Map<string, NativeNodeGeometry>;
  getNodeById(id: string): NativeNodeGeometry | null;
  hitTest(xDp: number, yDp: number): NativeNodeGeometry | null;
  getBlueprintSolver(): { nodeMap: Map<string, any>; isNative: boolean } | null;
  getDiagnostics(): Array<{ level: string; tag: string; message: string }>;
  getPerfStats(): Record<string, any>;
  dispose(): void;
}

export declare function createXHLN(options?: NativeEngineOptions): NativePreviewEngine;
export declare function renderNativeXml(xml: string, options?: NativeEngineOptions): Promise<NativeRenderResult>;
