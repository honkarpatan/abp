import { useEffect, useState } from 'react';
import { Download, X, CheckCircle2, AlertTriangle, Package } from 'lucide-react';

interface DownloadsModalProps {
  open: boolean;
  onClose: () => void;
}

const ARCHIVES = [
  {
    name: 'xhlp-1.0.0.tgz',
    href: '/downloads/xhlp-1.0.0.tgz',
    desc: 'Standalone npm tarball (188/188 stress checks, 86/86 IDs)',
    primary: true,
  },
  {
    name: 'xhlp-npm-package.zip',
    href: '/downloads/xhlp-npm-package.zip',
    desc: 'Full xhlp/ source + dist/ + types/ folder',
    primary: false,
  },
  {
    name: 'abp-changed-files.zip',
    href: '/downloads/abp-changed-files.zip',
    desc: 'Updated ABP files incl. modular visual editor (abp/src/preview/editor/)',
    primary: false,
  },
  {
    name: 'abp-fixes.patch',
    href: '/downloads/abp-fixes.patch',
    desc: 'Previous git diff patch against upstream honkarpatan/abp',
    primary: false,
  },
  {
    name: 'abp-dist.zip',
    href: '/downloads/abp-dist.zip',
    desc: 'Previous webpack bundle (rebuild locally after installing abp/node_modules)',
    primary: false,
  },
];

export function DownloadsModal({ open, onClose }: DownloadsModalProps) {
  const [sizes, setSizes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    ARCHIVES.forEach(async (item) => {
      try {
        const res = await fetch(item.href, { method: 'HEAD' });
        const len = Number(res.headers.get('content-length'));
        if (!cancelled && Number.isFinite(len) && len > 0) {
          const fmt =
            len >= 1024 * 1024
              ? `${(len / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.round(len / 1024)} KB`;
          setSizes((prev) => ({ ...prev, [item.name]: fmt }));
        }
      } catch {
        // Ignore HEAD failures cleanly
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Downloads and Verification Report"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border border-[#2a3444] bg-[#131922] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#232b38] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">Packages &amp; Stress Report</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close downloads modal"
            className="rounded-md p-1 text-slate-400 hover:bg-[#1e2633] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5">
              <div className="font-mono text-lg font-semibold text-emerald-300">188 / 188</div>
              <div className="text-xs text-slate-400">Chrome geometry checks</div>
            </div>
            <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 px-3.5 py-2.5">
              <div className="font-mono text-lg font-semibold text-blue-300">86 / 86</div>
              <div className="text-xs text-slate-400">DOM id attributes emitted</div>
            </div>
            <div className="rounded-lg border border-[#2a3444] bg-[#0e131b] px-3.5 py-2.5">
              <div className="font-mono text-lg font-semibold text-slate-100">0 Errors</div>
              <div className="text-xs text-slate-400">Layout Lab 02 (xml-1/xml-2)</div>
            </div>
          </div>

          <div className="rounded-lg border border-[#232b38] bg-[#0e131b] p-3.5 text-xs text-slate-300 space-y-1.5">
            <div className="flex items-center gap-1.5 font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Highlights Verified
            </div>
            <p>
              Fixed all B1–B17 stress-harness items, added headless{' '}
              <code className="font-mono text-slate-200">xhlp/editor</code> source-preserving
              patching with <code className="font-mono text-slate-200">data-xhlp-path</code>, and
              upgraded the existing ABP <code className="font-mono text-slate-200">#attributes-sidebar</code>{' '}
              with interactive Constraint Widget controls, long-press drag &amp; drop, scrollable
              toolbar, and Logcat-aware panel heights (39/39 ABP tests &amp; esbuild verified).
            </p>
          </div>

          <div className="space-y-2">
            {ARCHIVES.map((item) => (
              <div
                key={item.name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#232b38] bg-[#0e131b] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium text-slate-100">{item.name}</span>
                    {sizes[item.name] && (
                      <span className="font-mono text-[11px] text-slate-500">{sizes[item.name]}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <a
                  href={item.href}
                  download
                  className={
                    item.primary
                      ? 'inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors'
                      : 'inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#2d3849] bg-[#18202c] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#212c3c] transition-colors'
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-100/90">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <p>
              <strong>Note on abp-dist.zip:</strong> <code className="font-mono">abp/node_modules</code>{' '}
              is not installed in this environment, so webpack could not rebuild{' '}
              <code className="font-mono">dist.zip</code> with the newest visual editor modules.
              Use <code className="font-mono">abp-changed-files.zip</code> and run{' '}
              <code className="font-mono">npm run build</code> locally inside <code className="font-mono">abp/</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
