import { useEffect, useRef, type KeyboardEvent } from 'react';

/**
 * Turns any value into readable text, like a browser console would.
 * It runs inside the sandbox (sent there as source), so it must not use anything from outside.
 */
export function inspect(value: unknown): string {
  const seen = new WeakSet<object>();
  const q = (s: string) => JSON.stringify(s);
  const go = (v: unknown, depth: number): string => {
    if (v === null) return 'null';
    if (v === undefined) return 'undefined';
    const t = typeof v;
    if (t === 'string') return depth === 0 ? (v as string) : q(v as string);
    if (t === 'number') return Object.is(v, -0) ? '-0' : String(v);
    if (t === 'bigint') return `${v}n`;
    if (t === 'boolean' || t === 'symbol') return String(v);
    if (t === 'function') return `ƒ ${(v as { name?: string }).name || '(anonymous)'}()`;
    const o = v as object;
    if (o instanceof Error) return o.stack && o.stack.includes(o.message) ? o.stack.split('\n').slice(0, 4).join('\n') : `${o.name}: ${o.message}`;
    if (o instanceof Date) return isNaN(o.getTime()) ? 'Invalid Date' : o.toISOString();
    if (o instanceof RegExp) return String(o);
    if (typeof Element !== 'undefined' && o instanceof Element) {
      const e = o as Element;
      return `<${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList.length ? '.' + [...e.classList].join('.') : ''}>`;
    }
    if (seen.has(o)) return '[Circular]';
    if (depth > 4) return Array.isArray(o) ? '[…]' : '{…}';
    seen.add(o);
    try {
      if (Array.isArray(o)) {
        const items = o.slice(0, 100).map((x) => go(x, depth + 1));
        if (o.length > 100) items.push(`… ${o.length - 100} more`);
        return `[${items.join(', ')}]`;
      }
      if (o instanceof Map) return `Map(${o.size}) {${[...o].slice(0, 50).map(([k, x]) => `${go(k, depth + 1)} => ${go(x, depth + 1)}`).join(', ')}}`;
      if (o instanceof Set) return `Set(${o.size}) {${[...o].slice(0, 50).map((x) => go(x, depth + 1)).join(', ')}}`;
      if (ArrayBuffer.isView(o)) return `${o.constructor.name}(${(o as unknown as { length: number }).length}) [${Array.from(o as unknown as ArrayLike<number>).slice(0, 50).join(', ')}]`;
      if (typeof Promise !== 'undefined' && o instanceof Promise) return 'Promise {…}';
      const name = o.constructor && o.constructor !== Object ? o.constructor.name + ' ' : '';
      const keys = Object.keys(o);
      const body = keys.slice(0, 50).map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k)}: ${go((o as Record<string, unknown>)[k], depth + 1)}`);
      if (keys.length > 50) body.push(`… ${keys.length - 50} more`);
      return `${name}{${body.length ? ` ${body.join(', ')} ` : ''}}`;
    } catch {
      return '[unreadable]';
    } finally {
      seen.delete(o);
    }
  };
  return go(value, 0);
}

export type Level = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'result' | 'table';
export interface LogLine {
  level: Level;
  text: string;
  /** Repeats of the same line in a row. */
  n: number;
}

export function addLine(list: LogLine[], level: Level, text: string): LogLine[] {
  const last = list[list.length - 1];
  if (last && last.level === level && last.text === text) return [...list.slice(0, -1), { ...last, n: last.n + 1 }];
  const next = [...list, { level, text, n: 1 }];
  return next.length > 1000 ? next.slice(-1000) : next;
}

/** console.* redirected to postMessage. `post` is the name of the sending function in that context. */
export function consoleBridge(post: string): string {
  return `(function(){var inspect=${inspect.toString()};
var fmt=function(a){return a.map(function(x){return inspect(x)}).join(' ')};
var send=function(level,a){try{${post}({__sarva:1,level:level,text:fmt(a)})}catch(e){}};
['log','info','warn','error','debug'].forEach(function(k){var o=console[k];console[k]=function(){var a=[].slice.call(arguments);send(k,a);try{o&&o.apply(console,a)}catch(e){}}});
var counts={},timers={};
console.table=function(d){try{var rows=Array.isArray(d)?d:Object.keys(d||{}).map(function(k){var r=d[k];return (r&&typeof r==='object')?Object.assign({'(index)':k},r):{'(index)':k,Value:r}});send('table',[JSON.stringify(rows)])}catch(e){send('log',[d])}};
console.count=function(l){l=l===undefined?'default':l;counts[l]=(counts[l]||0)+1;send('log',[l+': '+counts[l]])};
console.time=function(l){timers[l===undefined?'default':l]=performance.now()};
console.timeEnd=function(l){l=l===undefined?'default':l;if(timers[l]!=null){send('log',[l+': '+(performance.now()-timers[l]).toFixed(2)+' ms']);delete timers[l]}};
console.assert=function(c){if(!c){send('error',['Assertion failed'].concat([].slice.call(arguments,1)))}};
console.clear=function(){${post}({__sarva:1,level:'clear',text:''})};
self.addEventListener('error',function(e){send('error',[e.message||'Error'])});
self.addEventListener('unhandledrejection',function(e){send('error',['Uncaught (in promise)',e.reason])});
})();`;
}

const TONE: Record<Level, string> = { log: 'text-ink', info: 'text-ink', debug: 'text-muted', warn: 'text-[var(--warn)] bg-[color-mix(in_oklab,var(--warn)_8%,transparent)]', error: 'text-danger bg-[color-mix(in_oklab,var(--danger,#dc2626)_8%,transparent)]', result: 'text-accent-strong', table: 'text-ink' };

function Table({ json }: { json: string }) {
  let rows: Record<string, unknown>[] = [];
  try {
    rows = JSON.parse(json);
  } catch {
    return <span>{json}</span>;
  }
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))];
  return (
    <table className="my-0.5 border-collapse text-[12px]">
      <thead>
        <tr>{cols.map((c) => <th key={c} className="border border-line bg-surface2 px-2 py-0.5 text-left font-semibold">{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>{cols.map((c) => <td key={c} className="border border-line px-2 py-0.5">{r && c in r ? (typeof r[c] === 'object' ? JSON.stringify(r[c]) : String(r[c])) : ''}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

export function ConsoleView({ lines, empty = 'Nothing logged yet.' }: { lines: LogLine[]; empty?: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lines]);
  return (
    <div className="min-h-0 flex-1 overflow-auto font-mono text-[12.5px] leading-relaxed" data-console>
      {lines.length === 0 && <p className="m-0 px-3.5 py-2 font-sans text-[13px] text-muted">{empty}</p>}
      {lines.map((l, i) => (
        <div key={i} className={`flex gap-2 border-b border-line px-3.5 py-1 whitespace-pre-wrap [overflow-wrap:anywhere] ${TONE[l.level]}`} data-line={l.level}>
          {l.level === 'result' && <span className="flex-none text-muted">←</span>}
          {l.n > 1 && <span className="h-fit flex-none rounded-full bg-surface2 px-1.5 text-[11px] text-ink2">{l.n}</span>}
          <span className="min-w-0 flex-1">{l.level === 'table' ? <Table json={l.text} /> : l.text}</span>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}

const INDENT = '  ';

/** A plain code box with the keys people expect: Tab indents, Enter keeps the indent, Ctrl/⌘+Enter runs. */
export function CodeEditor({ value, onChange, label, onRun, placeholder }: { value: string; onChange: (v: string) => void; label: string; onRun?: () => void; placeholder?: string }) {
  const insert = (el: HTMLTextAreaElement, text: string, start: number, end: number) => {
    el.setSelectionRange(start, end);
    // execCommand keeps the browser's undo history; setRangeText is the fallback
    if (!document.execCommand?.('insertText', false, text)) {
      el.setRangeText(text, start, end, 'end');
      onChange(el.value);
    }
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b, value: v } = el;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onRun?.();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const lineStart = v.lastIndexOf('\n', a - 1) + 1;
      if (a === b && !e.shiftKey) return insert(el, INDENT, a, b);
      const block = v.slice(lineStart, b);
      const changed = e.shiftKey ? block.replace(/^( {1,2}|\t)/gm, '') : block.replace(/^/gm, INDENT);
      insert(el, changed, lineStart, b);
      el.setSelectionRange(lineStart, lineStart + changed.length);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      const lineStart = v.lastIndexOf('\n', a - 1) + 1;
      const indent = /^[ \t]*/.exec(v.slice(lineStart, a))![0];
      const before = v.slice(lineStart, a).trimEnd();
      const after = v.slice(b);
      const opens = /[{[(]$/.test(before) || (/<[a-z][^/>]*>$/i.test(before) && !/<\/[^>]+>$/.test(before));
      e.preventDefault();
      if (opens && /^\s*[}\])]|^\s*<\//.test(after)) {
        insert(el, `\n${indent}${INDENT}\n${indent}`, a, b);
        el.setSelectionRange(a + 1 + indent.length + INDENT.length, a + 1 + indent.length + INDENT.length);
      } else insert(el, `\n${indent}${opens ? INDENT : ''}`, a, b);
    }
  };
  return (
    <textarea
      aria-label={label}
      className="block min-h-[260px] w-full flex-1 resize-none overflow-auto border-0 bg-transparent p-3.5 font-mono text-[13px] leading-relaxed text-ink outline-none [tab-size:2] placeholder:text-muted"
      value={value}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      wrap="off"
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKey}
    />
  );
}

/** Calls fn after the value has been still for `ms`. */
export function useDebounced(fn: () => void, deps: unknown[], ms: number, on = true) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => f.current(), ms);
    return () => clearTimeout(t);
  }, [...deps, on]); // eslint-disable-line react-hooks/exhaustive-deps
}
