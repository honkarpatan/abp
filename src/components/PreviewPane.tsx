import { useEffect, useRef, useState } from 'react';
import { Moon, Sun, Grid3X3, Terminal, ChevronDown, ChevronUp, AlertCircle, RotateCw } from 'lucide-react';
import type { XhlpLogEntry } from '../utils/xhlpClient';

export interface ViewportPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const VIEWPORT_PRESETS: ViewportPreset[] = [
  { id: '360x640', label: '360×640', width: 360, height: 640 },
  { id: '360x800', label: '360×800', width: 360, height: 800 },
  { id: '390x844', label: '390×844', width: 390, height: 844 },
  { id: '412x915', label: '412×915', width: 412, height: 915 },
  { id: '640x360', label: '640×360', width: 640, height: 360 },
];

interface PreviewPaneProps {
  html: string;
  error: string | null;
  logs: XhlpLogEntry[];
  durationMs: number;
  rendering: boolean;
  viewport: ViewportPreset;
  onViewportChange: (v: ViewportPreset) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  blueprint: boolean;
  onToggleBlueprint: () => void;
  onRefresh: () => void;
}

export function PreviewPane({
  html,
  error,
  logs,
  durationMs,
  rendering,
  viewport,
  onViewportChange,
  darkMode,
  onToggleDark,
  blueprint,
  onToggleBlueprint,
  onRefresh,
}: PreviewPaneProps) {
  const [zoomMode, setZoomMode] = useState<'fit' | '75' | '100'>('fit');
  const [fitScale, setFitScale] = useState<number>(1);
  const [logsOpen, setLogsOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const compute = () => {
      const frameW = viewport.width + 12;
      const frameH = viewport.height + 36;
      const availW = Math.max(120, el.clientWidth - 32);
      const availH = Math.max(120, el.clientHeight - 32);
      const s = Math.min(1, availW / frameW, availH / frameH);
      setFitScale(Number(s.toFixed(3)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewport.width, viewport.height, logsOpen]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : zoomMode === '75' ? 0.75 : 1;
  const warnCount = logs.filter((l) => l.level === 'W').length;
  const errCount = logs.filter((l) => l.level === 'E').length;

  return (
    <section className="flex h-full min-h-0 flex-col bg-[#0b0f15]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232b38] bg-[#131922] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-md border border-[#252f3e] bg-[#0e131b] p-0.5">
            {VIEWPORT_PRESETS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onViewportChange(v)}
                className={`rounded px-2 py-1 font-mono text-[11px] transition-colors whitespace-nowrap ${
                  viewport.id === v.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center rounded-md border border-[#252f3e] bg-[#0e131b] p-0.5">
            {([
              { label: 'Fit', val: 'fit' },
              { label: '75%', val: '75' },
              { label: '100%', val: '100' },
            ] as const).map((z) => (
              <button
                key={z.label}
                type="button"
                onClick={() => setZoomMode(z.val)}
                className={`rounded px-2 py-1 font-mono text-[11px] transition-colors ${
                  zoomMode === z.val
                    ? 'bg-[#222c3c] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {z.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline font-mono text-[11px] text-slate-500 mr-1">
            {rendering ? 'rendering...' : `${durationMs}ms`}
          </span>

          <button
            type="button"
            onClick={onToggleDark}
            title="Toggle Android dark theme"
            aria-label="Toggle Android dark theme"
            aria-pressed={darkMode}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
              darkMode
                ? 'border-blue-500/50 bg-blue-500/15 text-blue-200'
                : 'border-[#252f3e] bg-[#0e131b] text-slate-300 hover:text-white'
            }`}
          >
            {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{darkMode ? 'Dark' : 'Light'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleBlueprint}
            title="Toggle Blueprint wireframe"
            aria-label="Toggle Blueprint wireframe"
            aria-pressed={blueprint}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
              blueprint
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'border-[#252f3e] bg-[#0e131b] text-slate-300 hover:text-white'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Blueprint</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            title="Force re-render"
            aria-label="Force re-render"
            className="inline-flex items-center rounded-md border border-[#252f3e] bg-[#0e131b] p-1 text-slate-300 hover:text-white transition-colors"
          >
            <RotateCw className={`h-3.5 w-3.5 ${rendering ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div ref={stageRef} className="relative flex-1 min-h-0 overflow-auto p-4">
        {error && !html && (
          <div className="mx-auto max-w-md rounded-lg border border-red-500/30 bg-red-950/30 p-4 text-xs text-red-200 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <div>
              <div className="font-semibold text-red-300 mb-0.5">Preview Error</div>
              <p className="font-mono break-words">{error}</p>
            </div>
          </div>
        )}

        <div className="flex min-h-full items-center justify-center">
          <div
            className="relative"
            style={{
              width: Math.round((viewport.width + 12) * effectiveScale),
              height: Math.round((viewport.height + 34) * effectiveScale),
            }}
          >
            <div
              className="origin-top-left transition-transform duration-150 overflow-hidden rounded-[22px] border-[6px] border-[#1f2733] bg-[#0b0f15] shadow-2xl shadow-black/60"
              style={{
                width: viewport.width + 12,
                transform: effectiveScale === 1 ? undefined : `scale(${effectiveScale})`,
              }}
            >
              <div className="flex items-center justify-between bg-[#1a212d] px-4 py-1 text-[10px] font-mono text-slate-400">
                <span>{viewport.width}×{viewport.height}</span>
                <span>{blueprint ? 'BLUEPRINT' : darkMode ? 'NIGHT' : 'LIGHT'}</span>
              </div>
              <iframe
                ref={iframeRef}
                title="Android XML Live Preview"
                sandbox="allow-scripts"
                srcDoc={html}
                style={{ width: viewport.width, height: viewport.height }}
                className="block border-0 bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-[#232b38] bg-[#131922]">
        <button
          type="button"
          onClick={() => setLogsOpen((o) => !o)}
          className="flex w-full items-center justify-between px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1a2230] transition-colors"
        >
          <div className="flex items-center gap-2 font-mono">
            <Terminal className="h-3.5 w-3.5 text-slate-400" />
            <span>Logcat</span>
            {errCount > 0 && (
              <span className="text-red-400">{errCount} err</span>
            )}
            {warnCount > 0 && (
              <span className="text-amber-400">{warnCount} warn</span>
            )}
            {errCount === 0 && warnCount === 0 && (
              <span className="text-emerald-400/90">clean</span>
            )}
          </div>
          {logsOpen ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronUp className="h-3.5 w-3.5 text-slate-400" />}
        </button>

        {logsOpen && (
          <div className="max-h-40 overflow-y-auto border-t border-[#232b38] bg-[#0b0f15] px-3 py-2 font-mono text-[11px] leading-relaxed">
            {logs.length === 0 ? (
              <div className="text-slate-500">No log entries captured for this render.</div>
            ) : (
              logs.map((entry, idx) => (
                <div
                  key={`${entry.time}-${idx}`}
                  className={
                    entry.level === 'E'
                      ? 'text-red-400'
                      : entry.level === 'W'
                        ? 'text-amber-300'
                        : 'text-slate-400'
                  }
                >
                  <span className="text-slate-600">{entry.time}</span>{' '}
                  <span className="font-semibold">{entry.level}/{entry.tag}:</span>{' '}
                  <span className="break-words">{entry.msg}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
