export interface FileSystemAdapter {
    name?: string;
    exists(targetPath: string): Promise<boolean>;
    readFile(targetPath: string, encoding?: 'utf-8' | 'dataurl' | 'arraybuffer' | 'binary'): Promise<string | ArrayBuffer | Uint8Array | null>;
    listDir?(dirPath: string): Promise<Array<string | { name: string }>>;
    toDisplayUrl?(targetPath: string, ext?: string): Promise<string | null>;
    normalizePath?(inputPath: string): string;
    joinPath?(...segments: string[]): string;
}

export type LegacyFSFunction = (path: string) => {
    exists(): Promise<boolean>;
    readFile(encoding?: string): Promise<any>;
    lsDir?(): Promise<Array<string | { name: string }>>;
};

export type AnyFSInput = FileSystemAdapter | LegacyFSFunction | null | undefined;

export interface MemoryFSAdapter extends FileSystemAdapter {
    set(filePath: string, content: string | Uint8Array | ArrayBuffer): MemoryFSAdapter;
    setMany(entries: Record<string, string | Uint8Array | ArrayBuffer> | Map<string, string | Uint8Array | ArrayBuffer>): MemoryFSAdapter;
    delete(filePath: string): boolean;
    clear(): void;
    listFiles(): string[];
}

export interface EngineOptions {
    fs?: AnyFSInput;
    projectRoot?: string | null;
    resPath?: string | null;
    darkMode?: boolean;
    theme?: 'light' | 'dark';
    width?: number;
    height?: number;
    density?: number;
    locale?: string | null;
    context?: ProjectContext;
    parser?: any;
    resolver?: any;
    viewFactory?: any;
}

export interface RenderResult {
    html: string;
    statusBarColor: string | null;
    isFullScreen: boolean;
    fitsSystemWindows?: string | boolean;
    width: number;
    height: number;
    error?: string;
}

export interface DocumentOptions {
    title?: string;
    darkMode?: boolean;
    theme?: 'light' | 'dark';
    width?: number;
    height?: number;
    fixedSize?: boolean;
    background?: string;
    foreground?: string;
    extraCss?: string;
    extraScript?: string;
    statusBarColor?: string;
    viewport?: boolean;
}

export interface MountOptions extends EngineOptions {
    document?: Document;
    engine?: PreviewEngine;
    xml?: string;
    autoRender?: boolean;
    fillContainer?: boolean;
    shadowRoot?: boolean;
    injectStyles?: boolean;
    append?: boolean;
    executeScripts?: boolean;
}

export interface MountController {
    engine: PreviewEngine;
    element: HTMLElement;
    init(projectOrFileUri?: string): Promise<MountController>;
    render(xml?: string, options?: Partial<RenderOptions>): Promise<RenderResult>;
    renderLayout(layoutName: string, options?: Partial<RenderOptions>): Promise<RenderResult>;
    renderDocument(xml?: string, options?: DocumentOptions): Promise<string>;
    setTheme(themeOrDark: 'light' | 'dark' | boolean): Promise<RenderResult | null>;
    setSize(width?: number, height?: number): Promise<RenderResult | null>;
    setFilesystem(fsAdapter: AnyFSInput, initPath?: string | null): Promise<RenderResult | null>;
    setOpenDrawer(gravity?: 'start' | 'left' | 'end' | 'right' | 'bottom' | null): boolean;
    getState(): {
        width: number;
        height: number;
        darkMode: boolean;
        projectRoot: string | null;
        resPath: string | null;
        lastResult: RenderResult | null;
    };
    getLogs(): Array<{ time: string; pid: number; level: string; tag: string; msg: string; timestamp: number }>;
    clearLogs(): void;
    on(listener: (event: string, payload: any) => void): () => void;
    destroy(): void;
}

export interface RenderOptions {
    width: number;
    height: number;
    darkMode: boolean;
    openDrawer: 'start' | 'left' | 'end' | 'right' | 'bottom' | null;
}

export interface BridgeCommand {
    id?: string | number;
    action:
        | 'setFiles'
        | 'putFile'
        | 'init'
        | 'render'
        | 'renderLayout'
        | 'setTheme'
        | 'setSize'
        | 'setOpenDrawer'
        | 'getState'
        | 'getLogs'
        | 'clearLogs';
    [key: string]: any;
}

export interface BridgeResponse {
    ok: boolean;
    id?: string | number;
    action?: string;
    result?: any;
    error?: string;
}

export interface WebViewBridgeOptions extends MountOptions {
    window?: Window;
    files?: Record<string, string | Uint8Array | ArrayBuffer>;
    globalName?: string;
    exposeGlobal?: boolean;
    listenWindow?: boolean;
    postMessage?: boolean;
    targetOrigin?: string;
    allowedOrigin?: string;
    onMessage?: (message: any) => void;
}

export interface WebViewBridge {
    controller: MountController;
    send(command: BridgeCommand | string): Promise<BridgeResponse>;
    destroy(): void;
}

export declare class ProjectContext {
    constructor(options?: EngineOptions | AnyFSInput);
    fs: FileSystemAdapter;
    projectRoot: string | null;
    resPath: string | null;
    packageName: string;
    isDark: boolean;
    locale: string | null;
    setFS(fsAdapter: AnyFSInput): this;
    getFS(): FileSystemAdapter;
    setProjectRoot(root: string | null): this;
    setResourcePath(resPath: string | null): this;
    setLocale(locale: string | null): this;
    initialize(activeFileOrRoot?: string): Promise<{ projectRoot: string | null; resPath: string | null }>;
    getResourcePath(): string | null;
    getDrawable(name: string, isMipmap?: boolean): Promise<{ type: 'xml' | 'bitmap'; content: string } | null>;
    listValuesFiles(folder?: string): Promise<string[]>;
    getLayout(name: string): Promise<string | null>;
    getMenu(name: string): Promise<string | null>;
    getXml(resourceName: string): Promise<string | null>;
    getFont(resourceName: string): Promise<{ name: string; url: string } | null>;
    setDarkMode(enabled: boolean): void;
    isDarkMode(): boolean;
}

export declare class PreviewEngine {
    constructor(options?: EngineOptions);
    context: ProjectContext;
    parser: any;
    resolver: any;
    viewFactory: any;
    menuInflater: any;
    composer: any;
    init(fileOrProjectPath?: string): Promise<this>;
    reloadResources(): Promise<this>;
    setFilesystem(fsAdapter: AnyFSInput): this;
    setDarkMode(enabled: boolean, options?: { reload?: boolean }): Promise<this>;
    setDevice(config: { width?: number; height?: number; density?: number }): this;
    render(xmlContent: string, width?: number, height?: number): Promise<RenderResult>;
    renderLayout(layoutName: string, width?: number, height?: number): Promise<RenderResult>;
    renderDocument(xmlContent: string, options?: DocumentOptions): Promise<string>;
}

export declare const ENGINE_STYLES: string;
export declare function getEngineStyles(options?: { scope?: string; tag?: boolean }): string;
export declare const nullFS: FileSystemAdapter;
export declare function normalizeFSAdapter(adapter: AnyFSInput): FileSystemAdapter;
export declare function normalizePath(input: string): string;
export declare function joinPath(...segments: string[]): string;
export declare function bytesToDataUrl(data: Uint8Array | ArrayBuffer | string, mimeType?: string): string | null;
export declare function mimeTypeFromExt(ext: string): string;
export declare function createMemoryFS(initialFiles?: Record<string, string | Uint8Array | ArrayBuffer> | Map<string, string | Uint8Array | ArrayBuffer>): MemoryFSAdapter;

export declare function createXHLP(options?: EngineOptions): PreviewEngine;
export declare function renderXml(xml: string, options?: EngineOptions & { initPath?: string }): Promise<RenderResult>;
export declare function renderDocument(xml: string, options?: EngineOptions & DocumentOptions & { initPath?: string }): Promise<string>;
export declare function mount(target: Element | string, options?: MountOptions): MountController;
export declare function buildHtmlDocument(fragmentHtml: string, options?: DocumentOptions): string;
export declare function createWebViewBridge(targetOrController: Element | string | MountController, options?: WebViewBridgeOptions): WebViewBridge;

export declare const LogManager: {
    enabled: boolean;
    logs: Array<{ time: string; pid: number; level: string; tag: string; msg: string; timestamp: number }>;
    setEnabled(enabled: boolean): void;
    subscribe(callback: (entry: any, cleared?: boolean) => void): void;
    unsubscribe(callback: (entry: any, cleared?: boolean) => void): void;
    clear(): void;
    export(): string;
    exportJSON(): string;
    v(tag: string, msg: string): void;
    d(tag: string, msg: string): void;
    i(tag: string, msg: string): void;
    w(tag: string, msg: string): void;
    e(tag: string, msg: string): void;
    a(tag: string, msg: string): void;
};

export declare const DeviceConfig: {
    width: number;
    height: number;
    density: number;
    scale: number;
};

export declare class XmlParser { parse(xmlString: string): any; }
export declare class ResourceResolver {
    constructor(projectContext: ProjectContext);
    loadResources(): Promise<void>;
    clearCaches(): void;
    resolveString(val: string): string;
    resolveDimen(val: string): string;
    resolveColor(val: string): string;
    resolveInteger(val: string): number;
    resolveBool(val: string | boolean): boolean;
    resolveStringArray(val: string): string[];
    resolveIntegerArray(val: string): number[];
    resolveQuantityString(val: string, quantity?: number): string;
    resolveDrawable(name: string): Promise<any>;
    getLayout(ref: string): Promise<string | null>;
    getMenu(ref: string): Promise<string | null>;
    getXml(ref: string): Promise<string | null>;
}
export declare class DensityConverter { constructor(resolver?: any); parse(value: any, parentSize?: number): number; }
export declare class TextMeasurer { constructor(resolver?: any); measure(text: string, attrs?: any, maxWidth?: number): any; }
export declare class ViewFactory { constructor(resolver: any); create(tagName: string): any; isViewGroup(renderer: any): boolean; }
export declare class ConstraintSolver { constructor(resolver: any); solve(children: any[], parentW: number, parentH: number, padding?: any, isRTL?: boolean, isWrapContentHeight?: boolean): Map<string, any>; }
export declare class BlueprintRenderer {
    enableBlueprint(rootElement: Element, constraintSolver: any): void;
    disableBlueprint(rootElement: Element): void;
}
export declare function createDOMParser(): { parseFromString(str: string, type?: string): any };
export declare function escapeHtml(value: unknown): string;
export declare function escapeAttr(value: unknown): string;
export declare function getAttr(attrs: Record<string, any> | undefined, name: string, includeTools?: boolean): any;
export declare function cleanId(rawId: unknown): string;
