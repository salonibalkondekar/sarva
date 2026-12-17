import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import ToolLayout, { AddButton } from '../ToolLayout.tsx';
import { FileInput, useFileIntake } from '../useFileIntake.tsx';
import { Icon, icons } from '../fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { NotText, readTextFile, TEXT_ACCEPT } from '../../lib/text/read.ts';
import { charCount, fmt, words } from '../../lib/text/stats.ts';

export { Stats, Card, Table, Note, Pill, csvFile, jsonFile } from '../../tools/pdf-inspect/common.tsx';
export { fmt };

// The text you type follows you from one text tool to the next in this tab
// (sessionStorage: it stays on this device and is gone when the tab closes).
const SHARED = 'sarva:text';

function readStored(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

/** Text state kept in this tab's session storage, so it survives moving between tools. */
export function useStoredText(key = SHARED, initial = ''): [string, (t: string) => void] {
  const [text, setTextState] = useState(() => readStored(key) || initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<string | null>(null);
  const write = useCallback(() => {
    const t = pending.current;
    if (t === null) return;
    pending.current = null;
    try {
      if (t.length < 2_000_000) sessionStorage.setItem(key, t);
      else sessionStorage.removeItem(key);
    } catch {
      /* storage full or blocked: the text still works on this page */
    }
  }, [key]);
  const setText = useCallback(
    (t: string) => {
      setTextState(t);
      pending.current = t;
      clearTimeout(timer.current);
      timer.current = setTimeout(write, 300);
    },
    [write],
  );
  // Leaving the page straight after typing still keeps the text.
  useEffect(() => {
    window.addEventListener('pagehide', write);
    return () => {
      window.removeEventListener('pagehide', write);
      write();
    };
  }, [write]);
  return [text, setText];
}

export function quickCounts(text: string): string {
  const w = words(text).length;
  const c = charCount(text);
  const l = text ? text.split('\n').length : 0;
  return `${fmt(w)} word${w === 1 ? '' : 's'} · ${fmt(c)} character${c === 1 ? '' : 's'} · ${fmt(l)} line${l === 1 ? '' : 's'}`;
}

export { copyText };

/** A button that copies text and briefly says so. */
export function CopyBtn({ text, label = 'Copy', primary, small, disabled }: { text: () => string | Promise<string>; label?: string; primary?: boolean; small?: boolean; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  const cls = small ? 'icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium' : primary ? 'btn btn-primary' : 'btn btn-ghost';
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled}
      onClick={async () => {
        if (await copyText(await text())) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
    >
      <Icon d={done ? 'M5 12l5 5L20 7' : icons.copy} size={small ? 14 : 16} />
      {done ? 'Copied' : label}
    </button>
  );
}

export function saveText(text: string, name: string, type = 'text/plain') {
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), name);
}

export function SaveBtn({ text, name, type, label, disabled }: { text: () => string; name: string; type?: string; label?: string; disabled?: boolean }) {
  return (
    <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={disabled} onClick={() => saveText(text(), name, type)}>
      <Icon d={icons.download} />
      {label ?? `Save ${name.slice(name.lastIndexOf('.'))}`}
    </button>
  );
}

/** A titled box in the workspace: a header line with actions, then the content. */
export function Pane({ title, info, right, children, className = '' }: { title: ReactNode; info?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`card flex min-h-0 min-w-0 flex-col overflow-hidden focus-within:border-accent-strong ${className}`}>
      <div className="flex min-h-10 items-center gap-x-3 border-b border-line px-3 py-1.5">
        <span className="flex-none text-[13px] font-semibold">{title}</span>
        {info && <span className="min-w-0 truncate text-xs text-muted">{info}</span>}
        <span className="ml-auto flex flex-none items-center gap-1">{right}</span>
      </div>
      {children}
    </div>
  );
}

export const areaCls = 'block h-full min-h-[240px] w-full flex-1 resize-none border-0 bg-transparent p-3.5 leading-relaxed text-ink outline-none focus-visible:outline-none placeholder:text-muted';

/** Opening text files: drop, paste of files, or the picker. */
export function useTextFiles(onText: (text: string, name: string) => void, onRaw?: (files: File[]) => void) {
  const [notice, setNotice] = useState('');
  const handle = useCallback(
    async (files: File[]) => {
      setNotice('');
      if (onRaw) {
        onRaw(files);
        return;
      }
      const parts: string[] = [];
      let first = '';
      for (const f of files) {
        try {
          parts.push(await readTextFile(f));
          first ||= f.name;
        } catch (e) {
          setNotice(e instanceof NotText ? e.message : `${f.name} could not be read.`);
        }
      }
      if (parts.length) onText(parts.join('\n\n'), first);
    },
    [onText, onRaw],
  );
  const intake = useFileIntake(handle, true);
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) handle(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { intake, notice, handle, input: <FileInput intake={intake} accept={onRaw ? undefined : TEXT_ACCEPT} /> };
}

export interface Ctx<S> {
  text: string;
  setText: (t: string) => void;
  /** The text a moment behind typing, for heavy work. */
  deferred: string;
  s: S;
  set: (p: Partial<S>) => void;
}

interface Props<S> {
  initial: S;
  panel?: (c: Ctx<S>) => ReactNode;
  panelTitle?: string;
  /** Text in, text out: shows a result box next to the input. */
  output?: (text: string, s: S) => string | { text: string; info?: string; error?: string };
  /** Like output, for work that takes a moment (e.g. a formatter that loads on first use). */
  outputAsync?: (text: string, s: S) => Promise<string | { text: string; info?: string; error?: string }>;
  /** Anything else instead of a result box (counts, lists, previews). */
  view?: (c: Ctx<S>) => ReactNode;
  /** Where the result goes: next to the input on wide screens, or under it. */
  layout?: 'side' | 'below';
  inputLabel?: string;
  placeholder?: string;
  mono?: boolean;
  /** File name for "Save"; the type follows the extension. */
  saveName?: string | ((s: S) => string);
  saveType?: string;
  /** Extra top-bar buttons, placed before Copy. */
  actions?: (c: Ctx<S>, out: string) => ReactNode;
  /** Replaces the Copy button. */
  primary?: (c: Ctx<S>, out: string) => ReactNode;
  /** Keep this tool's text apart from the text shared by the other tools. */
  storageKey?: string;
  wide?: boolean;
  resultLabel?: string;
  /** No text box: the tool makes text from its options alone (e.g. Lorem Ipsum). */
  noInput?: boolean;
  /** Shown above the boxes, e.g. a notice. */
  top?: (c: Ctx<S>) => ReactNode;
  /** Take dropped or opened files as they are (bytes), instead of reading them as text. */
  onFiles?: (files: File[], set: (p: Partial<S>) => void) => void;
  /** Label of the open button. */
  openLabel?: string;
}

/** The workspace for text tools: input on the left, result on the right, options panel. */
export default function TextTool<S extends object>(p: Props<S>) {
  const [text, setText] = useStoredText(p.storageKey);
  const [s, setS] = useState<S>(p.initial);
  const set = useCallback((patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch })), []);
  const deferred = useDeferredValue(text);
  const onFiles = p.onFiles;
  const files = useTextFiles(
    useCallback((t: string) => setText(t), [setText]),
    useMemo(() => (onFiles ? (f: File[]) => onFiles(f, set) : undefined), [onFiles, set]),
  );
  const ctx: Ctx<S> = { text, setText, deferred, s, set };

  const result = useMemo(() => {
    if (!p.output) return null;
    try {
      const r = p.output(deferred, s);
      return typeof r === 'string' ? { text: r } : r;
    } catch (e) {
      return { text: '', error: e instanceof Error ? e.message : 'Could not process this text.' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferred, s]);
  const [asyncResult, setAsyncResult] = useState<{ text: string; info?: string; error?: string } | null>(null);
  useEffect(() => {
    if (!p.outputAsync) return;
    let live = true;
    p.outputAsync(deferred, s).then(
      (r) => live && setAsyncResult(typeof r === 'string' ? { text: r } : r),
      (e) => live && setAsyncResult({ text: '', error: e instanceof Error ? e.message : 'Could not process this text.' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferred, s]);
  const res = p.outputAsync ? asyncResult : result;
  const out = res?.text ?? '';
  const saveName = typeof p.saveName === 'function' ? p.saveName(s) : (p.saveName ?? 'text.txt');
  const mono = p.mono ? 'font-mono text-[13px]' : 'text-[15px]';

  const inputPane = (
    <Pane
      title={p.inputLabel ?? 'Text'}
      info={text ? quickCounts(text) : undefined}
      right={
        text ? (
          <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => setText('')}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        ) : null
      }
      className="flex-1"
    >
      <textarea aria-label={p.inputLabel ?? 'Text'} className={`${areaCls} ${mono}`} placeholder={p.placeholder ?? 'Type or paste text here, or drop a file…'} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
    </Pane>
  );

  const resultPane = p.output || p.outputAsync ? (
    <Pane
      title={p.resultLabel ?? 'Result'}
      info={res?.error ? undefined : (res?.info ?? (out ? quickCounts(out) : undefined))}
      right={
        out ? (
          <>
            <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" title="Put the result in the text box, to work on it further" onClick={() => setText(out)}>
              <Icon d={icons.left} size={14} />
              Use as text
            </button>
            <CopyBtn small text={() => out} />
          </>
        ) : null
      }
      className="flex-1"
    >
      {res?.error ? (
        <p role="alert" className="m-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{res.error}</p>
      ) : (
        <textarea aria-label={p.resultLabel ?? 'Result'} readOnly className={`${areaCls} ${mono}`} placeholder="The result shows here." value={out} spellCheck={false} />
      )}
    </Pane>
  ) : null;

  const view = p.view?.(ctx);
  const side = (p.layout ?? 'side') === 'side';

  return (
    <ToolLayout
      onFiles={files.handle}
      overlayText="Drop a text file"
      mainLabel="Text"
      wide={p.wide}
      actions={
        <>
          {!p.noInput && <AddButton label={p.openLabel ?? 'Open file'} onClick={files.intake.open} />}
          {p.actions?.(ctx, out)}
          {(p.output || p.outputAsync) && !p.primary && <SaveBtn text={() => out} name={saveName} type={p.saveType} disabled={!out} />}
          {p.primary ? p.primary(ctx, out) : p.output || p.outputAsync ? <CopyBtn primary label="Copy result" text={() => out} disabled={!out} /> : null}
        </>
      }
      panelTitle={p.panel ? (p.panelTitle ?? 'Options') : undefined}
      panel={p.panel?.(ctx)}
    >
      {files.input}
      {files.notice && <p role="status" className="m-0 text-sm text-ink2">{files.notice}</p>}
      {p.top?.(ctx)}
      <div className={`grid min-h-0 flex-1 gap-3 ${side && !p.noInput ? 'xl:grid-cols-2' : ''}`} style={side ? ((p.output || p.outputAsync) && view ? { gridTemplateRows: 'minmax(300px, 1fr) auto' } : undefined) : { gridTemplateRows: 'minmax(220px, 0.9fr) auto' }}>
        {!p.noInput && inputPane}
        {resultPane}
        {view && <div className={`flex min-w-0 flex-col gap-3 ${(p.output || p.outputAsync) && side ? 'xl:col-span-2' : ''}`}>{view}</div>}
      </div>
    </ToolLayout>
  );
}
