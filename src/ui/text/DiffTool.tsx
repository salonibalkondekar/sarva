import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { diffChars, diffLines, diffWordsWithSpace, createTwoFilesPatch, type ChangeObject } from 'diff';
import ToolLayout, { AddButton } from '../ToolLayout.tsx';
import Segmented from '../Segmented.tsx';
import { Check, Icon, icons } from '../fields.tsx';
import { FileInput, useFileIntake } from '../useFileIntake.tsx';
import { readTextFile, TEXT_ACCEPT } from '../../lib/text/read.ts';
import { areaCls, CopyBtn, Pane, quickCounts, saveText, useStoredText } from './kit.tsx';

type Unit = 'lines' | 'words' | 'chars';
type View = 'side' | 'inline';

interface Props {
  /** Markdown mode: also shows both documents rendered. */
  markdown?: boolean;
  renderPreview?: (md: string) => ReactNode;
  labelA?: string;
  labelB?: string;
}

export interface Row {
  kind: 'same' | 'change' | 'add' | 'del';
  a?: string;
  b?: string;
  an?: number;
  bn?: number;
}

const norm = (t: string, ignoreCase: boolean, ignoreSpace: boolean) => {
  let x = t;
  if (ignoreSpace) x = x.replace(/[ \t]+/g, ' ').replace(/ +$/gm, '').replace(/^ +/gm, '');
  if (ignoreCase) x = x.toLowerCase();
  return x;
};

/** Pairs removed and added lines into rows for the side-by-side view. */
export function rowsOf(a: string, b: string, ignoreCase: boolean, ignoreSpace: boolean): Row[] {
  // A missing newline at the very end should not make the last line look changed.
  if (a && !a.endsWith('\n')) a += '\n';
  if (b && !b.endsWith('\n')) b += '\n';
  const parts = diffLines(a, b, { ignoreCase, ignoreWhitespace: ignoreSpace, stripTrailingCr: true } as never) as unknown as ChangeObject<string>[];
  const rows: Row[] = [];
  let an = 1;
  let bn = 1;
  const lines = (v: string) => v.replace(/\n$/, '').split('\n');
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    if (!p.added && !p.removed) {
      const al = lines(p.value);
      for (const l of al) rows.push({ kind: 'same', a: l, b: l, an: an++, bn: bn++ });
      continue;
    }
    if (p.removed) {
      const del = lines(p.value);
      const next = parts[i + 1];
      const add = next?.added ? lines(next.value) : [];
      if (next?.added) i += 1;
      for (let k = 0; k < Math.max(del.length, add.length); k += 1) {
        const d = del[k];
        const ad = add[k];
        if (d !== undefined && ad !== undefined) rows.push({ kind: 'change', a: d, b: ad, an: an++, bn: bn++ });
        else if (d !== undefined) rows.push({ kind: 'del', a: d, an: an++ });
        else rows.push({ kind: 'add', b: ad, bn: bn++ });
      }
      continue;
    }
    for (const l of lines(p.value)) rows.push({ kind: 'add', b: l, bn: bn++ });
  }
  return rows;
}

function Inline({ a, b, side }: { a: string; b: string; side: 'a' | 'b' }) {
  const parts = diffWordsWithSpace(a, b);
  return (
    <>
      {parts.map((p, i) => {
        if (side === 'a' && p.added) return null;
        if (side === 'b' && p.removed) return null;
        if (p.added) return <ins key={i} className="rounded-sm bg-[#86efac] text-[#14532d] no-underline">{p.value}</ins>;
        if (p.removed) return <del key={i} className="rounded-sm bg-[#fca5a5] text-[#7f1d1d] no-underline">{p.value}</del>;
        return <span key={i}>{p.value}</span>;
      })}
    </>
  );
}

const ADD_BG = 'bg-[color-mix(in_srgb,#22c55e_14%,transparent)]';
const DEL_BG = 'bg-[color-mix(in_srgb,#ef4444_14%,transparent)]';

export function SideBySide({ rows, onlyChanges }: { rows: Row[]; onlyChanges: boolean }) {
  // With "only changes", keep two lines of context around each change.
  const keep = new Set<number>();
  if (onlyChanges) rows.forEach((r, i) => r.kind !== 'same' && [-2, -1, 0, 1, 2].forEach((d) => keep.add(i + d)));
  const out: ReactNode[] = [];
  let gap = false;
  rows.forEach((r, i) => {
    if (onlyChanges && !keep.has(i)) {
      if (!gap) out.push(<tr key={`g${i}`}><td colSpan={4} className="bg-surface2 px-3 py-0.5 text-center text-xs text-muted">⋯</td></tr>);
      gap = true;
      return;
    }
    gap = false;
    const aBg = r.kind === 'del' || r.kind === 'change' ? DEL_BG : '';
    const bBg = r.kind === 'add' || r.kind === 'change' ? ADD_BG : '';
    out.push(
      <tr key={i} data-kind={r.kind} className="align-top">
        <td className={`w-10 select-none border-r border-line px-2 text-right text-xs text-muted ${aBg}`}>{r.an ?? ''}</td>
        <td className={`whitespace-pre-wrap break-words px-2 ${aBg}`}>{r.kind === 'change' ? <Inline a={r.a!} b={r.b!} side="a" /> : r.a}</td>
        <td className={`w-10 select-none border-x border-line px-2 text-right text-xs text-muted ${bBg}`}>{r.bn ?? ''}</td>
        <td className={`whitespace-pre-wrap break-words px-2 ${bBg}`}>{r.kind === 'change' ? <Inline a={r.a!} b={r.b!} side="b" /> : r.b}</td>
      </tr>,
    );
  });
  return (
    <table className="w-full table-fixed border-collapse font-mono text-[13px] leading-relaxed" aria-label="Differences side by side">
      <colgroup><col className="w-10" /><col /><col className="w-10" /><col /></colgroup>
      <tbody>{out}</tbody>
    </table>
  );
}

function InlineView({ parts }: { parts: ChangeObject<string>[] }) {
  return (
    <div className="whitespace-pre-wrap break-words p-3.5 font-mono text-[13px] leading-relaxed" aria-label="Differences in one text">
      {parts.map((p, i) =>
        p.added ? <ins key={i} className="rounded-sm bg-[#bbf7d0] text-[#14532d] no-underline">{p.value}</ins> : p.removed ? <del key={i} className="rounded-sm bg-[#fecaca] text-[#7f1d1d]">{p.value}</del> : <span key={i}>{p.value}</span>,
      )}
    </div>
  );
}

export default function DiffTool({ markdown, renderPreview, labelA = 'Original', labelB = 'Changed' }: Props) {
  const [a, setA] = useStoredText(markdown ? 'sarva:md-a' : 'sarva:text');
  const [b, setB] = useStoredText(markdown ? 'sarva:md-b' : 'sarva:text-b');
  const [unit, setUnit] = useState<Unit>('words');
  const [view, setView] = useState<View>('side');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreSpace, setIgnoreSpace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [preview, setPreview] = useState(false);
  const [target, setTarget] = useState<'a' | 'b'>('a');
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);

  const intake = useFileIntake(async (files) => {
    const texts = await Promise.all(files.slice(0, 2).map((f) => readTextFile(f).catch(() => '')));
    if (texts.length === 2) {
      setA(texts[0]);
      setB(texts[1]);
    } else if (target === 'a') setA(texts[0]);
    else setB(texts[0]);
  });

  const rows = useMemo(() => rowsOf(da, db, ignoreCase, ignoreSpace), [da, db, ignoreCase, ignoreSpace]);
  const inlineParts = useMemo(() => {
    const x = norm(da, ignoreCase && unit !== 'lines', ignoreSpace && unit !== 'lines');
    const y = norm(db, ignoreCase && unit !== 'lines', ignoreSpace && unit !== 'lines');
    if (unit === 'lines') return diffLines(da, db, { ignoreCase, ignoreWhitespace: ignoreSpace } as never) as unknown as ChangeObject<string>[];
    // When ignoring case or spacing, compare the tidied texts but show them as written.
    return unit === 'chars' ? diffChars(x === da ? da : x, y === db ? db : y) : diffWordsWithSpace(x === da ? da : x, y === db ? db : y);
  }, [da, db, unit, ignoreCase, ignoreSpace]);
  const changed = rows.filter((r) => r.kind !== 'same');
  const added = rows.filter((r) => r.kind === 'add' || r.kind === 'change').length;
  const removed = rows.filter((r) => r.kind === 'del' || r.kind === 'change').length;
  const same = da === db || (!changed.length && (da || db));
  const patch = () => createTwoFilesPatch(labelA.toLowerCase(), labelB.toLowerCase(), a, b, '', '', { context: 3 });

  const box = (which: 'a' | 'b') => {
    const v = which === 'a' ? a : b;
    const set = which === 'a' ? setA : setB;
    return (
      <Pane
        title={which === 'a' ? labelA : labelB}
        info={v ? quickCounts(v) : undefined}
        right={
          <>
            <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => { setTarget(which); intake.open(); }}>
              <Icon d={icons.file} size={14} />
              Open
            </button>
            {v && (
              <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => set('')}>
                <Icon d={icons.x} size={14} />
                Clear
              </button>
            )}
          </>
        }
      >
        <textarea aria-label={which === 'a' ? labelA : labelB} className={`${areaCls} min-h-[200px] font-mono text-[13px]`} placeholder={which === 'a' ? 'Paste the original text…' : 'Paste the changed text…'} value={v} spellCheck={false} onChange={(e) => set(e.target.value)} />
      </Pane>
    );
  };

  return (
    <ToolLayout
      onFiles={intake.onFiles}
      overlayText="Drop one or two files"
      mainLabel="Compare"
      actions={
        <>
          <AddButton label="Open two files" onClick={() => { setTarget('a'); intake.open(); }} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!a && !b} onClick={() => { setA(b); setB(a); }}>
            <Icon d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
            Swap
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!changed.length} onClick={() => saveText(patch(), markdown ? 'changes.md.diff' : 'changes.diff')}>
            <Icon d={icons.download} />
            Save .diff
          </button>
          <CopyBtn primary label="Copy changes" disabled={!changed.length} text={patch} />
        </>
      }
      panelTitle="Compare"
      panel={
        <>
          <Segmented label="Show" name="view" value={view} onChange={setView} options={[{ value: 'side', label: 'Side by side' }, { value: 'inline', label: 'In one text' }]} />
          {view === 'inline' && <Segmented label="Compare by" name="unit" value={unit} onChange={setUnit} options={[{ value: 'lines', label: 'Lines' }, { value: 'words', label: 'Words' }, { value: 'chars', label: 'Letters' }]} />}
          <Check label="Ignore upper and lower case" checked={ignoreCase} onChange={setIgnoreCase} />
          <Check label="Ignore spacing" hint="Extra spaces and indents" checked={ignoreSpace} onChange={setIgnoreSpace} />
          {view === 'side' && <Check label="Only changed lines" hint="With two lines around each change" checked={onlyChanges} onChange={setOnlyChanges} />}
          {markdown && <Check label="Show both documents formatted" checked={preview} onChange={setPreview} />}
        </>
      }
    >
      <FileInput intake={intake} accept={TEXT_ACCEPT} />
      <div className="grid gap-3 xl:grid-cols-2">
        {box('a')}
        {box('b')}
      </div>
      {markdown && preview && renderPreview && (a || b) && (
        <div className="grid gap-3 xl:grid-cols-2">
          <Pane title={`${labelA}, formatted`}>{renderPreview(da)}</Pane>
          <Pane title={`${labelB}, formatted`}>{renderPreview(db)}</Pane>
        </div>
      )}
      <Pane
        title="Differences"
        info={!a && !b ? undefined : same ? 'No differences' : `${added} line${added === 1 ? '' : 's'} added or changed · ${removed} removed or changed`}
        className="min-h-[200px]"
      >
        {!a && !b ? (
          <p className="m-0 p-3.5 text-sm text-muted">Paste two versions above to see what changed.</p>
        ) : same ? (
          <p className="m-0 p-3.5 text-sm font-medium text-accent-strong" role="status">The two texts are the same{ignoreCase || ignoreSpace ? ' (with the differences you chose to ignore)' : ''}.</p>
        ) : view === 'side' ? (
          <div className="max-h-[640px] overflow-auto"><SideBySide rows={rows} onlyChanges={onlyChanges} /></div>
        ) : (
          <div className="max-h-[640px] overflow-auto"><InlineView parts={inlineParts} /></div>
        )}
      </Pane>
    </ToolLayout>
  );
}
