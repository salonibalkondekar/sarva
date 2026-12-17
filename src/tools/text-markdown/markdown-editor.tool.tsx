import { useDeferredValue, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ToolProps } from '../ToolHost.tsx';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { areaCls, CopyBtn, Pane, quickCounts, saveText, useStoredText, useTextFiles } from '../../ui/text/kit.tsx';
import MdFrame from '../../ui/text/MdFrame.tsx';
import { renderMarkdown, standaloneHtml, titleOf, sanitizeHtml } from '../../lib/text/markdown.ts';
import { safeFileName } from '../../lib/format.ts';

type Mode = 'write' | 'split' | 'preview';

interface Edit {
  label: string;
  key?: string;
  icon: string;
  run: (sel: string) => { before: string; inner: string; after: string; line?: string };
}

const wrap = (m: string, fallback: string) => (sel: string) => ({ before: m, inner: sel || fallback, after: m });
const EDITS: Edit[] = [
  { label: 'Bold', key: 'b', icon: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z', run: wrap('**', 'bold text') },
  { label: 'Italic', key: 'i', icon: 'M19 4h-9M14 20H5M15 4L9 20', run: wrap('_', 'italic text') },
  { label: 'Strikethrough', icon: 'M16 5H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H7M4 12h16', run: wrap('~~', 'crossed out') },
  { label: 'Heading', icon: 'M6 4v16M18 4v16M6 12h12', run: (s) => ({ before: '', inner: s || 'Heading', after: '', line: '## ' }) },
  { label: 'Link', key: 'k', icon: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', run: (s) => (/^https?:\/\//.test(s) ? { before: '[link text](', inner: s, after: ')' } : { before: '[', inner: s || 'link text', after: '](https://)' }) },
  { label: 'Bulleted list', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', run: (s) => ({ before: '', inner: s || 'Item', after: '', line: '- ' }) },
  { label: 'Numbered list', icon: 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1', run: (s) => ({ before: '', inner: s || 'Item', after: '', line: '1. ' }) },
  { label: 'Task list', icon: 'M4 5h5v5H4zM4 14h5v5H4zM13 7h7M13 16h7M5 16l1.5 1.5L8.5 15', run: (s) => ({ before: '', inner: s || 'Task', after: '', line: '- [ ] ' }) },
  { label: 'Quote', icon: 'M7 7h3v5c0 2-1 3-3 4M14 7h3v5c0 2-1 3-3 4', run: (s) => ({ before: '', inner: s || 'Quote', after: '', line: '> ' }) },
  { label: 'Code', icon: 'M16 18l6-6-6-6M8 6l-6 6 6 6', run: (s) => (s.includes('\n') ? { before: '```\n', inner: s, after: '\n```' } : { before: '`', inner: s || 'code', after: '`' }) },
  { label: 'Table', icon: 'M3 5h18v14H3zM3 10h18M3 15h18M10 5v14', run: () => ({ before: '\n| Column | Column |\n| --- | --- |\n| ', inner: 'Cell', after: ' | Cell |\n' }) },
  { label: 'Divider', icon: 'M4 12h16', run: () => ({ before: '\n---\n', inner: '', after: '' }) },
];

export default function MarkdownEditor({ slug }: ToolProps) {
  const preview = slug === 'markdown-preview';
  const [text, setText] = useStoredText('sarva:md');
  const [mode, setMode] = useState<Mode>(preview && text.trim() ? 'preview' : 'split');
  const [breaks, setBreaks] = useState(false);
  const [webImages, setWebImages] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const files = useTextFiles((t) => setText(t));
  const deferred = useDeferredValue(text);
  const html = useMemo(() => renderMarkdown(deferred, { gfm: true, breaks, headingIds: true, rawHtml: 'keep' }), [deferred, breaks]);
  const title = titleOf(text);
  const fileBase = safeFileName(title, 'document');

  function apply(e: Edit) {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const sel = value.slice(a, b);
    const r = e.run(sel);
    let next: string;
    let selA: number;
    let selB: number;
    if (r.line) {
      // Line formats apply to every selected line.
      const ls = value.lastIndexOf('\n', a - 1) + 1;
      const le = value.indexOf('\n', b) === -1 ? value.length : value.indexOf('\n', b);
      const block = value.slice(ls, le) || r.inner;
      const lines = block.split('\n').map((l, i) => {
        const clean = l.replace(/^(#{1,6} |[-*+] \[[ x]\] |[-*+] |\d+\. |> )/, '');
        const prefix = r.line === '1. ' ? `${i + 1}. ` : r.line!;
        return l.startsWith(prefix) ? clean : prefix + clean;
      });
      const rep = lines.join('\n');
      next = value.slice(0, ls) + rep + value.slice(le);
      selA = ls;
      selB = ls + rep.length;
    } else {
      next = value.slice(0, a) + r.before + r.inner + r.after + value.slice(b);
      selA = a + r.before.length;
      selB = selA + r.inner.length;
    }
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(selA, selB);
    });
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.metaKey || e.ctrlKey)) {
      // Tab indents instead of leaving the box.
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        const ta = e.currentTarget;
        const { selectionStart: a, selectionEnd: b, value } = ta;
        setText(value.slice(0, a) + '  ' + value.slice(b));
        requestAnimationFrame(() => ta.setSelectionRange(a + 2, a + 2));
      }
      return;
    }
    const ed = EDITS.find((x) => x.key === e.key.toLowerCase());
    if (ed) {
      e.preventDefault();
      apply(ed);
    }
  }

  const fullPage = () => standaloneHtml(sanitizeHtml(html), title);

  function print() {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    f.srcdoc = fullPage();
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
  }

  const editor = (
    <Pane
      title="Markdown"
      info={text ? quickCounts(text) : undefined}
      className="flex-1"
      right={
        text ? (
          <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => setText('')}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        ) : null
      }
    >
      <div className="flex gap-0 overflow-x-auto border-b border-line px-1.5 py-1 [scrollbar-width:none]" role="toolbar" aria-label="Formatting">
        {EDITS.map((ed) => (
          <button key={ed.label} type="button" className="icon-quiet h-8 w-7 flex-none" title={ed.key ? `${ed.label} (Ctrl/⌘ ${ed.key.toUpperCase()})` : ed.label} aria-label={ed.label} onMouseDown={(e) => e.preventDefault()} onClick={() => apply(ed)}>
            <Icon d={ed.icon} size={15} />
          </button>
        ))}
      </div>
      <textarea ref={ref} aria-label="Markdown" className={`${areaCls} font-mono text-[13.5px]`} value={text} spellCheck onKeyDown={onKey} onChange={(e) => setText(e.target.value)} placeholder={'# Title\n\nWrite **Markdown** here, or drop a .md file.\n\n- Lists, [links](https://example.com) and `code`\n- [ ] Task lists and tables'} />
    </Pane>
  );

  const view = (
    <Pane title="Preview" className="flex-1" info={webImages ? 'web pictures on' : undefined}>
      {text.trim() ? <MdFrame html={html} webImages={webImages} /> : <p className="m-0 p-4 text-sm text-muted">The formatted document shows here.</p>}
    </Pane>
  );

  return (
    <ToolLayout
      onFiles={files.handle}
      overlayText="Drop a Markdown file"
      mainLabel="Editor"
      actions={
        <>
          <AddButton label="Open .md" onClick={files.intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!text.trim()} onClick={print}>
            <Icon d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z" />
            Print
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!text.trim()} onClick={() => saveText(fullPage(), `${fileBase}.html`, 'text/html')}>
            <Icon d={icons.download} />
            Save .html
          </button>
          {!preview && (
            <button type="button" className="btn btn-primary" disabled={!text} onClick={() => saveText(text, `${fileBase}.md`, 'text/markdown')}>
              <Icon d={icons.download} />
              Save .md
            </button>
          )}
          {preview && <CopyBtn primary label="Copy HTML" disabled={!text.trim()} text={() => sanitizeHtml(html)} />}
        </>
      }
      panelTitle="View"
      panel={
        <>
          <Segmented label="Show" name="mode" value={mode} onChange={setMode} options={[{ value: 'write', label: 'Write' }, { value: 'split', label: 'Both' }, { value: 'preview', label: 'Preview' }]} />
          <Check label="Every new line is a line break" hint="Like GitHub comments and chat apps" checked={breaks} onChange={setBreaks} />
          <Check label="Show pictures from the web" hint="Off keeps the preview fully offline" checked={webImages} onChange={setWebImages} />
          {!preview && <CopyBtn label="Copy as HTML" disabled={!text.trim()} text={() => sanitizeHtml(html)} />}
        </>
      }
    >
      {files.input}
      {files.notice && <p role="status" className="m-0 text-sm text-ink2">{files.notice}</p>}
      <div className={`grid min-h-[480px] flex-1 gap-3 ${mode === 'split' ? 'xl:grid-cols-2' : ''}`}>
        {mode !== 'preview' && editor}
        {mode !== 'write' && view}
      </div>
    </ToolLayout>
  );
}
