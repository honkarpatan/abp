import { useMemo, useRef, useState } from 'react';
import { Copy, Check, WrapText, Trash2, Code2 } from 'lucide-react';
import { formatXml } from '../utils/xhlpClient';

interface XmlEditorPaneProps {
  fileName: string;
  content: string;
  onChange: (next: string) => void;
}

export function XmlEditorPane({ fileName, content, onChange }: XmlEditorPaneProps) {
  const [copied, setCopied] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lineCount = useMemo(() => content.split('\n').length, [content]);

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = content.slice(0, start) + '    ' + content.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = start + 4;
        target.selectionEnd = start + 4;
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-[#0d1117]">
      <div className="flex items-center justify-between gap-2 border-b border-[#232b38] bg-[#131922] px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="h-3.5 w-3.5 shrink-0 text-blue-400" />
          <span className="truncate font-mono text-xs text-slate-200">{fileName}</span>
          <span className="hidden sm:inline font-mono text-[11px] text-slate-500">
            {lineCount} lines
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange(formatXml(content))}
            title="Format XML"
            className="inline-flex items-center gap-1 rounded-md border border-[#252f3e] bg-[#0e131b] px-2 py-1 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Format</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy XML"
            className="inline-flex items-center gap-1 rounded-md border border-[#252f3e] bg-[#0e131b] px-2 py-1 text-xs text-slate-300 hover:text-white transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange('')}
            title="Clear editor"
            aria-label="Clear editor"
            className="inline-flex items-center rounded-md border border-[#252f3e] bg-[#0e131b] p-1 text-slate-400 hover:text-red-300 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="select-none overflow-hidden border-r border-[#1c2330] bg-[#0b0f15] py-3 pl-2 pr-2.5 text-right font-mono text-[12px] leading-[1.6] text-slate-600"
          style={{ minWidth: '42px' }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label={`XML editor for ${fileName}`}
          placeholder="Paste your Android layout XML here..."
          className="flex-1 min-w-0 resize-none bg-[#0d1117] px-3.5 py-3 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none whitespace-pre overflow-auto"
        />
      </div>
    </section>
  );
}
