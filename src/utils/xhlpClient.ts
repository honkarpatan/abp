export interface XhlpLogEntry {
  time: string;
  pid: number;
  level: 'V' | 'D' | 'I' | 'W' | 'E' | 'A';
  tag: string;
  msg: string;
}

export interface PreviewRenderOptions {
  width: number;
  height: number;
  darkMode: boolean;
  blueprint: boolean;
  title?: string;
  activeFileName?: string;
}

export interface PreviewRenderResult {
  html: string;
  logs: XhlpLogEntry[];
  error: string | null;
  durationMs: number;
}

export interface VirtualXmlFile {
  name: string;
  content: string;
}

interface XhlpGlobal {
  PreviewEngine: new (opts?: Record<string, unknown>) => {
    init: (path: string) => Promise<void>;
    renderDocument: (xml: string, opts?: Record<string, unknown>) => Promise<string>;
  };
  createMemoryFS: (files: Record<string, string>) => unknown;
  LogManager?: {
    clear: () => void;
    logs: XhlpLogEntry[];
    subscribe: (cb: (entry: XhlpLogEntry | null, cleared?: boolean) => void) => void;
    unsubscribe: (cb: (entry: XhlpLogEntry | null, cleared?: boolean) => void) => void;
  };
}

declare global {
  interface Window {
    XHLP?: XhlpGlobal;
  }
}

let loadPromise: Promise<XhlpGlobal> | null = null;

export function loadXhlp(): Promise<XhlpGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('XHLP can only load in a browser environment'));
  }
  if (window.XHLP) return Promise.resolve(window.XHLP);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<XhlpGlobal>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-xhlp-runtime]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.XHLP) resolve(window.XHLP);
        else reject(new Error('window.XHLP missing after script load'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load /xhlp.global.js')));
      return;
    }

    const script = document.createElement('script');
    script.src = '/xhlp.global.js';
    script.async = true;
    script.dataset.xhlpRuntime = 'true';
    script.onload = () => {
      if (window.XHLP) resolve(window.XHLP);
      else reject(new Error('window.XHLP missing after script load'));
    };
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Failed to load /xhlp.global.js'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

const BLUEPRINT_CSS = `
html, body, .xhlp-root {
  background: #0d3a5c !important;
  color: #dbeafe !important;
}
.xhlp-root * {
  background-color: transparent !important;
  background-image: none !important;
  box-shadow: none !important;
  border-color: rgba(125, 211, 252, 0.55) !important;
  color: #e0f2fe !important;
  outline: 1px solid rgba(125, 211, 252, 0.35);
  outline-offset: -1px;
}
.xhlp-root svg, .xhlp-root img {
  opacity: 0.45;
  filter: saturate(0) brightness(1.4);
}
.xhlp-root {
  background-image:
    linear-gradient(to right, rgba(125, 211, 252, 0.1) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(125, 211, 252, 0.1) 1px, transparent 1px) !important;
  background-size: 16px 16px !important;
}
`;

function sanitizeLayoutName(name: string): string {
  const base = name.replace(/\.xml$/i, '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return base || 'layout';
}

export async function renderPreviewHtml(
  xml: string,
  allFiles: VirtualXmlFile[],
  options: PreviewRenderOptions
): Promise<PreviewRenderResult> {
  const t0 = performance.now();
  const capturedLogs: XhlpLogEntry[] = [];

  try {
    const xhlp = await loadXhlp();
    const trimmed = xml.trim();
    if (!trimmed) {
      return {
        html: '',
        logs: [],
        error: 'XML is empty. Paste an Android layout XML to preview.',
        durationMs: Math.round(performance.now() - t0),
      };
    }

    const vfsFiles: Record<string, string> = {};
    for (const f of allFiles) {
      const key = sanitizeLayoutName(f.name);
      vfsFiles[`/project/res/layout/${key}.xml`] = f.content;
    }

    const listener = (entry: XhlpLogEntry | null, cleared?: boolean) => {
      if (cleared || !entry) return;
      capturedLogs.push(entry);
    };

    const lm = xhlp.LogManager;
    if (lm) {
      lm.clear();
      lm.subscribe(listener);
    }

    try {
      const fs = xhlp.createMemoryFS(vfsFiles);
      const engine = new xhlp.PreviewEngine({
        fs,
        resPath: '/project/res',
        width: options.width,
        height: options.height,
        darkMode: options.darkMode,
      });

      await engine.init('/project/res');
      // Capture only logs produced for rendering the active file
      const html = await engine.renderDocument(trimmed, {
        title: options.title || options.activeFileName || 'XHLP Preview',
        width: options.width,
        height: options.height,
        darkMode: options.darkMode,
        fixedSize: true,
        extraCss: options.blueprint ? BLUEPRINT_CSS : '',
      });

      const fatal = capturedLogs.find(
        (l) => l.level === 'E' && /FATAL|Syntax|parse/i.test(l.msg)
      );

      return {
        html,
        logs: capturedLogs,
        error: fatal ? fatal.msg : null,
        durationMs: Math.round(performance.now() - t0),
      };
    } finally {
      if (lm) lm.unsubscribe(listener);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      html: '',
      logs: capturedLogs,
      error: message,
      durationMs: Math.round(performance.now() - t0),
    };
  }
}

export function formatXml(raw: string): string {
  const cleaned = raw.trim().replace(/>\s+</g, '><');
  if (!cleaned.startsWith('<')) return raw;

  const tokens = cleaned.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let indent = 0;
  const out: string[] = [];

  for (const token of tokens) {
    const line = token.trim();
    if (!line) continue;
    if (/^<\//.test(line)) {
      indent = Math.max(0, indent - 1);
    }
    out.push('    '.repeat(indent) + line);
    if (
      /^<[^!?/][^>]*[^/]>$/.test(line) &&
      !/^<[^>]+>.*<\/[^>]+>$/.test(line)
    ) {
      indent += 1;
    }
  }
  return out.join('\n');
}
