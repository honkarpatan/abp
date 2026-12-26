import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Download,
  FileCode2,
  X,
  Pencil,
  ChevronDown,
  Layers,
  Eye,
  Code2,
} from 'lucide-react';
import {
  PRESETS,
  PRESET_CONSTRAINT_FLOW,
  PRESET_GRID_SPANS,
  PRESET_LINKED_CARD,
  STARTER_BLANK_XML,
  type PresetDefinition,
  type XmlFileTab,
} from './data/presets';
import { renderPreviewHtml, type XhlpLogEntry } from './utils/xhlpClient';
import { XmlEditorPane } from './components/XmlEditorPane';
import { PreviewPane, VIEWPORT_PRESETS, type ViewportPreset } from './components/PreviewPane';
import { DownloadsModal } from './components/DownloadsModal';

const STORAGE_KEY = 'xhlp-workbench-files-v1';

function makeId(): string {
  return `xml_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function ensureXmlExt(name: string): string {
  const clean = name.trim().replace(/[\\/]/g, '_');
  if (!clean) return 'layout.xml';
  return clean.toLowerCase().endsWith('.xml') ? clean : `${clean}.xml`;
}

function uniqueFileName(existing: XmlFileTab[], baseName: string): string {
  const lower = new Set(existing.map((f) => f.name.toLowerCase()));
  const normalized = ensureXmlExt(baseName);
  if (!lower.has(normalized.toLowerCase())) return normalized;
  const stem = normalized.replace(/\.xml$/i, '');
  let idx = 2;
  while (lower.has(`${stem}_${idx}.xml`.toLowerCase())) idx += 1;
  return `${stem}_${idx}.xml`;
}

function buildFallbackInitialTabs(): XmlFileTab[] {
  const now = Date.now();
  return [
    { id: 'tab_constraint', name: 'constraint_flow.xml', content: PRESET_CONSTRAINT_FLOW, updatedAt: now },
    { id: 'tab_linked', name: 'linked_card.xml', content: PRESET_LINKED_CARD, updatedAt: now },
    { id: 'tab_grid', name: 'grid_spans.xml', content: PRESET_GRID_SPANS, updatedAt: now },
  ];
}

function loadSavedTabs(): XmlFileTab[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const valid = parsed.filter(
      (x): x is XmlFileTab =>
        x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.content === 'string'
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [files, setFiles] = useState<XmlFileTab[]>(() => loadSavedTabs() || buildFallbackInitialTabs());
  const [activeId, setActiveId] = useState<string>(() => {
    const saved = loadSavedTabs();
    return saved ? saved[0].id : 'tab_constraint';
  });
  const [bootstrapped, setBootstrapped] = useState<boolean>(() => Boolean(loadSavedTabs()));
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [mobileView, setMobileView] = useState<'editor' | 'preview'>('preview');
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);

  const [viewport, setViewport] = useState<ViewportPreset>(VIEWPORT_PRESETS[1]); // 360×800
  const [darkMode, setDarkMode] = useState(false);
  const [blueprint, setBlueprint] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [previewHtml, setPreviewHtml] = useState('');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLogs, setPreviewLogs] = useState<XhlpLogEntry[]>([]);
  const [durationMs, setDurationMs] = useState(0);
  const [rendering, setRendering] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const presetRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const renderSeqRef = useRef(0);

  const activeFile = files.find((f) => f.id === activeId) || files[0];

  useEffect(() => {
    if (!activeId) return;
    tabRefs.current[activeId]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [activeId, files.length]);

  // Fetch uploaded Layout Lab Test 02 sample on first load when no saved workspace exists
  useEffect(() => {
    if (bootstrapped) return;
    let cancelled = false;
    fetch('/sample-layout-lab.xml')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('missing sample'))))
      .then((xml) => {
        if (cancelled) return;
        const labTab: XmlFileTab = {
          id: 'tab_layout_lab_02',
          name: 'layout_lab_02.xml',
          content: xml,
          updatedAt: Date.now(),
        };
        setFiles((prev) => {
          if (prev.some((f) => f.id === labTab.id)) return prev;
          return [labTab, ...prev];
        });
        setActiveId(labTab.id);
      })
      .catch(() => {
        // Fallback tabs already loaded cleanly
      })
      .finally(() => {
        if (!cancelled) setBootstrapped(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrapped]);

  // Persist open XML files to localStorage
  useEffect(() => {
    if (!bootstrapped) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [files, bootstrapped]);

  // Close preset dropdown on outside click
  useEffect(() => {
    if (!presetMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (presetRef.current && !presetRef.current.contains(e.target as Node)) {
        setPresetMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [presetMenuOpen]);

  // Live debounced XML render via xhlp
  useEffect(() => {
    if (!activeFile) return;
    const seq = ++renderSeqRef.current;
    setRendering(true);

    const timer = window.setTimeout(async () => {
      const result = await renderPreviewHtml(activeFile.content, files, {
        width: viewport.width,
        height: viewport.height,
        darkMode,
        blueprint,
        activeFileName: activeFile.name,
      });
      if (renderSeqRef.current !== seq) return;
      setPreviewHtml(result.html);
      setPreviewError(result.error);
      setPreviewLogs(result.logs);
      setDurationMs(result.durationMs);
      setRendering(false);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [activeFile?.id, activeFile?.content, activeFile?.name, files, viewport, darkMode, blueprint, refreshTick]);

  const handleUpdateContent = useCallback(
    (next: string) => {
      if (!activeFile) return;
      setFiles((prev) =>
        prev.map((f) => (f.id === activeFile.id ? { ...f, content: next, updatedAt: Date.now() } : f))
      );
    },
    [activeFile]
  );

  const handleAddFile = () => {
    const newName = uniqueFileName(files, `layout_${files.length + 1}.xml`);
    const nextTab: XmlFileTab = {
      id: makeId(),
      name: newName,
      content: STARTER_BLANK_XML,
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, nextTab]);
    setActiveId(nextTab.id);
    setMobileView('editor');
  };

  const handleCloseTab = (id: string) => {
    if (files.length <= 1) return;
    const idx = files.findIndex((f) => f.id === id);
    const nextFiles = files.filter((f) => f.id !== id);
    setFiles(nextFiles);
    if (activeId === id) {
      const fallback = nextFiles[Math.max(0, idx - 1)] || nextFiles[0];
      setActiveId(fallback.id);
    }
  };

  const startRename = (tab: XmlFileTab) => {
    setEditingTabId(tab.id);
    setRenameDraft(tab.name);
  };

  const commitRename = () => {
    if (!editingTabId) return;
    const trimmed = ensureXmlExt(renameDraft);
    setFiles((prev) => prev.map((f) => (f.id === editingTabId ? { ...f, name: trimmed } : f)));
    setEditingTabId(null);
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added: XmlFileTab[] = [];
    let current = [...files];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      const name = uniqueFileName(current, file.name);
      const tab: XmlFileTab = { id: makeId(), name, content: text, updatedAt: Date.now() };
      current.push(tab);
      added.push(tab);
    }
    setFiles(current);
    if (added.length > 0) setActiveId(added[added.length - 1].id);
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleLoadPreset = async (preset: PresetDefinition) => {
    setPresetMenuOpen(false);
    let content = preset.content || '';
    if (!content && preset.fetchUrl) {
      try {
        const res = await fetch(preset.fetchUrl);
        if (!res.ok) throw new Error('Preset fetch failed');
        content = await res.text();
      } catch {
        return;
      }
    }
    const existing = files.find((f) => f.name.toLowerCase() === preset.fileName.toLowerCase());
    if (existing) {
      setFiles((prev) =>
        prev.map((f) => (f.id === existing.id ? { ...f, content, updatedAt: Date.now() } : f))
      );
      setActiveId(existing.id);
      return;
    }
    const tab: XmlFileTab = {
      id: makeId(),
      name: preset.fileName,
      content,
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, tab]);
    setActiveId(tab.id);
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#0b0f15] text-slate-100">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#232b38] bg-[#10151d] px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600/20 border border-blue-500/35 text-blue-400">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-white">
              <span className="sm:hidden">XHLP Previewer</span>
              <span className="hidden sm:inline">XHLP Live XML Previewer</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleAddFile}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New File</span>
          </button>

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2a3444] bg-[#161d27] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1e2736] transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Open XML</span>
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            multiple
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files)}
          />

          <div ref={presetRef} className="relative">
            <button
              type="button"
              onClick={() => setPresetMenuOpen((o) => !o)}
              aria-expanded={presetMenuOpen}
              className="inline-flex items-center gap-1 rounded-md border border-[#2a3444] bg-[#161d27] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1e2736] transition-colors"
            >
              <span>Presets</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {presetMenuOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-64 rounded-lg border border-[#2a3444] bg-[#131922] p-1 shadow-xl">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadPreset(preset)}
                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-[#1d2635] transition-colors"
                  >
                    <span className="text-xs font-medium text-slate-100">{preset.label}</span>
                    <span className="text-[11px] text-slate-400">{preset.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDownloadsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Downloads</span>
          </button>
        </div>
      </header>

      <div className="flex shrink-0 items-center justify-between border-b border-[#232b38] bg-[#0e131b]">
        <div
          className="flex flex-1 items-center overflow-x-auto"
          role="tablist"
          aria-label="Open XML files"
        >
          {files.map((tab) => {
            const isActive = activeFile?.id === tab.id;
            const isEditing = editingTabId === tab.id;
            return (
              <div
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveId(tab.id)}
                onDoubleClick={() => startRename(tab)}
                className={`group flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-[#1e2633] px-3 py-2 text-xs transition-colors ${
                  isActive
                    ? 'border-b-2 border-b-blue-500 bg-[#131922] text-white'
                    : 'text-slate-400 hover:bg-[#131922]/60 hover:text-slate-200'
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-blue-400/80" />
                {isEditing ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingTabId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-32 rounded border border-blue-500 bg-[#0b0f15] px-1.5 py-0.5 font-mono text-xs text-white focus:outline-none"
                  />
                ) : (
                  <span className="font-mono">{tab.name}</span>
                )}

                {!isEditing && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startRename(tab);
                    }}
                    title="Rename file"
                    aria-label={`Rename ${tab.name}`}
                    className="rounded p-0.5 text-slate-500 opacity-0 group-hover:opacity-100 hover:text-slate-200 transition-opacity"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}

                {files.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseTab(tab.id);
                    }}
                    title="Close file"
                    aria-label={`Close ${tab.name}`}
                    className="rounded p-0.5 text-slate-500 hover:bg-[#222c3c] hover:text-red-300 transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex lg:hidden shrink-0 items-center gap-1 px-2 border-l border-[#232b38]">
          <button
            type="button"
            onClick={() => setMobileView('editor')}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${
              mobileView === 'editor' ? 'bg-blue-600 text-white' : 'text-slate-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            XML
          </button>
          <button
            type="button"
            onClick={() => setMobileView('preview')}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${
              mobileView === 'preview' ? 'bg-blue-600 text-white' : 'text-slate-400'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
        </div>
      </div>

      <main className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[minmax(360px,46%)_1fr]">
        <div
          className={`min-h-0 border-r border-[#232b38] ${
            mobileView === 'editor' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
          }`}
        >
          {activeFile && (
            <XmlEditorPane
              fileName={activeFile.name}
              content={activeFile.content}
              onChange={handleUpdateContent}
            />
          )}
        </div>

        <div
          className={`min-h-0 ${
            mobileView === 'preview' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
          }`}
        >
          <PreviewPane
            html={previewHtml}
            error={previewError}
            logs={previewLogs}
            durationMs={durationMs}
            rendering={rendering}
            viewport={viewport}
            onViewportChange={setViewport}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            blueprint={blueprint}
            onToggleBlueprint={() => setBlueprint((b) => !b)}
            onRefresh={() => setRefreshTick((t) => t + 1)}
          />
        </div>
      </main>

      <DownloadsModal open={downloadsOpen} onClose={() => setDownloadsOpen(false)} />
    </div>
  );
}
