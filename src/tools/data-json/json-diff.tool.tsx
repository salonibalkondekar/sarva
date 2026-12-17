import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons, TextField } from '../../ui/fields.tsx';
import { areaCls, CopyBtn, Pane, saveText, useStoredText, useTextFiles } from '../../ui/text/kit.tsx';
import { fromValue, parseJson, pathText, pointer, printJson, toValue } from '../../lib/data/jsonparse.ts';
import { diffJson, guessKey, toPatch, type ArrayMode, type Change } from '../../lib/data/jsontools.ts';
import { JSON_KEY, where } from './shared.tsx';

const short = (v: unknown) => {
  const t = printJson(fromValue(v), { indent: 0 });
  return t.length > 140 ? `${t.slice(0, 140)}…` : t;
};

function read(text: string) {
  if (!text.trim()) return { empty: true as const };
  const p = parseJson(text);
  const bad = p.issues.find((i) => i.severity === 'error' && !i.fix);
  if (!p.node) return { error: bad ? `${where(bad)}: ${bad.text}` : 'This is not JSON.' };
  return { value: toValue(p.node, true) };
}

/** Finds the first list of records, to suggest an id field. */
function firstLists(a: unknown, b: unknown): [unknown[], unknown[]] | null {
  if (Array.isArray(a) && Array.isArray(b)) return [a, b];
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of Object.keys(a)) if (k in (b as object)) {
    const r = firstLists((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]);
    if (r) return r;
  }
  return null;
}

export default function JsonDiff() {
  const [a, setA] = useStoredText(JSON_KEY);
  const [b, setB] = useStoredText('sarva:json-b');
  const [mode, setMode] = useState<ArrayMode>('key');
  const [key, setKey] = useState('');
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);
  const files = useTextFiles(
    useCallback(
      (t: string) => {
        if (!a.trim()) setA(t);
        else setB(t);
      },
      [a, setA, setB],
    ),
  );
  const ra = useMemo(() => read(da), [da]);
  const rb = useMemo(() => read(db), [db]);
  const ready = 'value' in ra && 'value' in rb;
  const lists = ready ? firstLists(ra.value, rb.value) : null;
  const auto = lists ? guessKey(lists[0], lists[1]) : null;
  const changes = useMemo<Change[]>(() => (ready ? diffJson(ra.value, rb.value, mode, key.trim()) : []), [ra, rb, mode, key, ready]);
  const n = { add: changes.filter((c) => c.kind === 'add').length, del: changes.filter((c) => c.kind === 'del').length, change: changes.filter((c) => c.kind === 'change').length };
  const patch = () => printJson(fromValue(toPatch(changes, ready ? rb.value : null)), { indent: 2 }) + '\n';
  const report = () => changes.map((c) => `${c.kind === 'add' ? '+' : c.kind === 'del' ? '-' : '~'} ${pathText(c.path)}${c.kind === 'change' ? `: ${short(c.a)} → ${short(c.b)}` : `: ${short(c.kind === 'add' ? c.b : c.a)}`}`).join('\n');

  const box = (label: string, text: string, set: (t: string) => void, r: ReturnType<typeof read>) => (
    <Pane
      title={label}
      info={'error' in r ? <span className="text-danger">{r.error}</span> : undefined}
      right={text ? <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => set('')}><Icon d={icons.x} size={14} />Clear</button> : null}
      className="flex-1"
    >
      <textarea aria-label={label} className={`${areaCls} !min-h-[200px] font-mono text-[13px]`} placeholder="Paste JSON, or drop a file…" value={text} spellCheck={false} onChange={(e) => set(e.target.value)} />
    </Pane>
  );

  return (
    <ToolLayout
      onFiles={(f) => {
        if (f.length >= 2) {
          void Promise.all(f.slice(0, 2).map((x) => x.text())).then(([x, y]) => (setA(x), setB(y)));
        } else files.handle(f);
      }}
      overlayText="Drop one or two JSON files"
      mainLabel="Compare"
      wide
      actions={
        <>
          <AddButton label="Open file" onClick={files.intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => (setA(b), setB(a))}>
            <Icon d="M7 7h11l-3-3M17 17H6l3 3" />
            Swap
          </button>
          <CopyBtn label="Copy changes" text={report} disabled={!changes.length} />
          <button type="button" className="btn btn-primary" disabled={!changes.length} onClick={() => saveText(patch(), 'changes.patch.json', 'application/json-patch+json')}>
            <Icon d={icons.download} />
            Save JSON Patch
          </button>
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Lists" name="mode" columns={3} value={mode} onChange={setMode} options={[{ value: 'key', label: 'Match by id' }, { value: 'index', label: 'By position' }, { value: 'set', label: 'Any order' }]} />
          {mode === 'key' && <TextField label="Id field" value={key} placeholder={auto ? `${auto} (found)` : 'id'} onChange={setKey} />}
        </>
      }
    >
      {files.input}
      <div className="grid gap-3 xl:grid-cols-2" style={{ gridTemplateRows: 'minmax(200px, 38vh)' }}>
        {box('Original', a, setA, ra)}
        {box('Changed', b, setB, rb)}
      </div>
      {ready && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[13px]" role="status" data-summary>
            {changes.length ? (
              <>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">{n.add} added</span>
                <span className="rounded-md bg-danger-soft px-2 py-0.5 font-medium text-danger">{n.del} removed</span>
                <span className="rounded-md bg-warn-soft px-2 py-0.5 font-medium text-warn">{n.change} changed</span>
              </>
            ) : (
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">The same data{mode !== 'index' ? ' (key order and list order aside)' : ' (key order aside)'}</span>
            )}
          </div>
          {changes.length > 0 && (
            <ol className="card m-0 max-h-[40vh] list-none overflow-auto p-0 font-mono text-[12.5px]" aria-label="Changes">
              {changes.slice(0, 2000).map((c, i) => (
                <li key={i} data-change={c.kind} data-path={pointer(c.path)} className="flex flex-wrap items-baseline gap-x-3 border-b border-line/60 px-3 py-1.5 last:border-0">
                  <span className={`w-4 flex-none font-bold ${c.kind === 'add' ? 'text-accent-strong' : c.kind === 'del' ? 'text-danger' : 'text-warn'}`} aria-label={c.kind === 'add' ? 'Added' : c.kind === 'del' ? 'Removed' : 'Changed'}>{c.kind === 'add' ? '+' : c.kind === 'del' ? '−' : '~'}</span>
                  <span className="min-w-[30%] text-ink2">{pathText(c.path)}</span>
                  {c.kind === 'change' ? (
                    <span className="min-w-0 break-all"><span className="text-danger line-through decoration-1">{short(c.a)}</span> → <span className="text-accent-strong">{short(c.b)}</span></span>
                  ) : (
                    <span className={`min-w-0 break-all ${c.kind === 'add' ? 'text-accent-strong' : 'text-danger'}`}>{short(c.kind === 'add' ? c.b : c.a)}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </ToolLayout>
  );
}
