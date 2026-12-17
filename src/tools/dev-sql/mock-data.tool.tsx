import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import type { ToolProps } from '../ToolHost.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, NumberField } from '../../ui/fields.tsx';
import { CopyBtn, Pane, SaveBtn } from '../../ui/text/kit.tsx';
import { ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { refreshIcon } from '../security/gen.tsx';
import { DELIMITERS, toCsv, type Delimiter } from '../../lib/data/csv.ts';
import { field, generate, KIND_GROUPS, kindOf, KINDS, newSeed, toObjects, type Field, type KindId } from '../../lib/dev/mock.ts';
import { SQL_START, SqlPanel, toSql, type SqlS } from './common.tsx';

type Format = 'json' | 'jsonl' | 'csv' | 'sql';

interface S extends SqlS {
  fields: Field[];
  count: number;
  seed: string;
  format: Format;
  indent: '2' | '4' | '0';
  nest: boolean;
  delimiter: Delimiter;
  header: boolean;
}

const FORMAT_FOR: Record<string, Format> = { 'mock-json-generator': 'json', 'mock-csv-generator': 'csv', 'mock-data-generator': 'json' };
const FIELDS: Field[] = [field('id', 'row'), field('name', 'full'), field('email', 'email'), field('company', 'company'), field('city', 'city'), field('signed_up', 'date'), { ...field('plan', 'pick'), a: 'free, pro, team' }, field('active', 'bool')];
const PREVIEW = 200;

const inCls = 'h-8 min-w-0 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-ink outline-none focus:border-accent-strong';

function KindPalette({ value, onPick }: { value: KindId; onPick: (k: KindId) => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface2 p-2.5" data-palette>
      {KIND_GROUPS.map((g) => (
        <div key={g} role="group" aria-label={g} className="flex flex-wrap items-center gap-1">
          <span className="w-16 flex-none text-[11.5px] font-medium text-muted">{g}</span>
          {KINDS.filter((k) => k.group === g).map((k) => (
            <button key={k.id} type="button" aria-pressed={k.id === value} className={`h-7 rounded-full border px-2.5 text-[12.5px] whitespace-nowrap ${k.id === value ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => onPick(k.id)}>
              {k.name}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function MockData({ slug }: ToolProps) {
  const start: S = { ...SQL_START, table: 'people', fields: FIELDS, count: 50, seed: 'sarva', format: FORMAT_FOR[slug] ?? 'json', indent: '2', nest: true, delimiter: ',', header: true };
  const [s, set, reset] = useSaved<S>(`dev-mock-${slug}`, start);
  const [open, setOpen] = useState<number | null>(null);
  const count = Math.max(1, Math.min(100_000, Math.round(s.count) || 1));
  const names = s.fields.map((f, i) => f.name.trim() || `field_${i + 1}`);
  const rows = useMemo(() => generate(s.fields, count, s.seed), [s.fields, count, s.seed]);
  const out = useMemo(() => {
    if (s.format === 'csv') return { text: toCsv(s.header ? [names, ...rows] : rows, { delimiter: s.delimiter }), info: '' };
    if (s.format === 'sql') {
      const r = toSql(names, rows, s);
      return { text: r.text, info: r.info };
    }
    const objs = toObjects(names, rows, s.nest);
    if (s.format === 'jsonl') return { text: objs.map((o) => JSON.stringify(o)).join('\n') + '\n', info: '' };
    return { text: JSON.stringify(objs, null, s.indent === '0' ? undefined : Number(s.indent)) + '\n', info: '' };
  }, [rows, s, names.join('\u0000')]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => {
    if (count <= PREVIEW) return out.text;
    if (s.format === 'json' && s.indent !== '0') {
      // cut after the PREVIEW-th object
      const objs = toObjects(names, rows.slice(0, PREVIEW), s.nest);
      return JSON.stringify(objs, null, Number(s.indent)).replace(/\n]$/, ',\n  …\n]');
    }
    return out.text.split('\n').slice(0, PREVIEW + (s.format === 'csv' && s.header ? 1 : 0)).join('\n') + '\n…';
  }, [out, count]); // eslint-disable-line react-hooks/exhaustive-deps

  const ext = s.format === 'jsonl' ? 'jsonl' : s.format;
  const setField = (i: number, p: Partial<Field>) => set((o) => ({ fields: o.fields.map((f, j) => (j === i ? { ...f, ...p } : f)) }));
  const pickKind = (i: number, k: KindId) => {
    const f = field(s.fields[i].name, k);
    setField(i, { kind: k, a: f.a, b: f.b });
    setOpen(null);
  };
  const add = () => {
    set((o) => ({ fields: [...o.fields, field(`field_${o.fields.length + 1}`, 'word')] }));
    setOpen(s.fields.length);
  };
  const remove = (i: number) => {
    set((o) => ({ fields: o.fields.filter((_, j) => j !== i) }));
    setOpen(null);
  };
  const move = (i: number, by: -1 | 1) => set((o) => {
    const f = [...o.fields];
    const j = i + by;
    if (j < 0 || j >= f.length) return {};
    [f[i], f[j]] = [f[j], f[i]];
    return { fields: f };
  });

  return (
    <ToolLayout
      mainLabel="Fields"
      actions={
        <>
          <ResetBtn onClick={() => (reset(), setOpen(null))} />
          <SaveBtn text={() => out.text} name={`mock-data.${ext}`} label={`Save .${ext}`} disabled={!s.fields.length} />
          <CopyBtn primary label="Copy" text={() => out.text} disabled={!s.fields.length} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Format" name="mock-format" columns={2} value={s.format} onChange={(format) => set({ format })} options={[{ value: 'json', label: 'JSON' }, { value: 'jsonl', label: 'JSON Lines' }, { value: 'csv', label: 'CSV' }, { value: 'sql', label: 'SQL' }]} />
          <NumberField label="Rows" value={s.count} min={1} max={100000} onChange={(c) => set({ count: c })} />
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            <label htmlFor="mock-seed">Seed</label>
            <div className="flex gap-2">
              <input id="mock-seed" className="field h-9 min-w-0 flex-1 font-mono" value={s.seed} spellCheck={false} onChange={(e) => set({ seed: e.target.value })} />
              <button type="button" className="btn h-9 border-line-strong" onClick={() => set({ seed: newSeed() })}>
                <Icon d={refreshIcon} size={14} />
                New data
              </button>
            </div>
          </div>
          {s.format === 'json' && <Segmented label="Indent" name="mock-indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: '0', label: 'None' }]} />}
          {(s.format === 'json' || s.format === 'jsonl') && <Check label="Nest dotted names (address.city)" checked={s.nest} onChange={(nest) => set({ nest })} />}
          {s.format === 'csv' && (
            <>
              <Segmented label="Separator" name="mock-delim" columns={2} value={s.delimiter} onChange={(delimiter) => set({ delimiter })} options={DELIMITERS} />
              <Check label="Heading row" checked={s.header} onChange={(header) => set({ header })} />
            </>
          )}
          {s.format === 'sql' && <SqlPanel s={s} set={set} headers={names} />}
        </>
      }
    >
      <section className="card flex flex-col" data-fields>
        <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
          {s.fields.map((f, i) => {
            const k = kindOf(f.kind);
            return (
              <li key={i} className="flex flex-col gap-2 px-3 py-1.5" data-field={i}>
                <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input className={`${inCls} w-32 flex-none font-mono`} value={f.name} aria-label={`Field ${i + 1} name`} spellCheck={false} onChange={(e) => setField(i, { name: e.target.value })} />
                  <button type="button" aria-expanded={open === i} aria-label={`Field ${i + 1} kind: ${k.name}`} className={`h-8 w-36 flex-none truncate rounded-md border px-2.5 text-left text-[13px] ${open === i ? 'border-accent-strong bg-accent-soft' : 'border-line-strong bg-surface hover:border-accent-strong'}`} onClick={() => setOpen(open === i ? null : i)} data-kind={f.kind}>
                    {k.name}
                  </button>
                  {k.a && (
                    <label className="flex min-w-[130px] flex-1 items-center gap-1.5 text-[12px] whitespace-nowrap text-muted sm:min-w-0">
                      {k.a[0]}
                      <input className={`${inCls} w-full`} value={f.a} aria-label={`${f.name || `Field ${i + 1}`} ${k.a[0]}`} spellCheck={false} onChange={(e) => setField(i, { a: e.target.value })} />
                    </label>
                  )}
                  {k.b && (
                    <label className="flex min-w-[130px] flex-1 items-center gap-1.5 text-[12px] whitespace-nowrap text-muted sm:min-w-0">
                      {k.b[0]}
                      <input className={`${inCls} w-full`} value={f.b} aria-label={`${f.name || `Field ${i + 1}`} ${k.b[0]}`} spellCheck={false} onChange={(e) => setField(i, { b: e.target.value })} />
                    </label>
                  )}
                  {!k.a && <span className="flex-1" />}
                  <label className="flex flex-none items-center gap-1.5 text-[12px] whitespace-nowrap text-muted" title="Share of rows left empty">
                    Empty %
                    <input className={`${inCls} w-14`} type="number" min={0} max={100} value={f.empty} aria-label={`${f.name || `Field ${i + 1}`} empty percent`} onChange={(e) => setField(i, { empty: Math.max(0, Math.min(100, e.target.valueAsNumber || 0)) })} />
                  </label>
                  <span className="flex flex-none items-center">
                    <button type="button" className="rounded p-1.5 text-muted hover:bg-surface2 hover:text-ink disabled:opacity-30" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <Icon d="M12 19V5M6 11l6-6 6 6" size={13} />
                    </button>
                    <button type="button" className="rounded p-1.5 text-muted hover:bg-surface2 hover:text-ink" aria-label={`Remove ${f.name || `field ${i + 1}`}`} onClick={() => remove(i)}>
                      <Icon d={icons.x} size={13} />
                    </button>
                  </span>
                </div>
                {open === i && <KindPalette value={f.kind} onPick={(kk) => pickKind(i, kk)} />}
              </li>
            );
          })}
        </ul>
        <button type="button" className="flex items-center gap-1.5 border-t border-line px-3 py-2 text-[13px] text-ink2 hover:bg-surface2 hover:text-ink" onClick={add}>
          <Icon d={icons.plus} size={14} /> Add field
        </button>
      </section>
      <Pane title={s.format === 'jsonl' ? 'JSON Lines' : s.format.toUpperCase()} info={[`${count.toLocaleString()} rows`, count > PREVIEW ? `showing ${PREVIEW}; Copy and Save have all` : '', out.info].filter(Boolean).join(' · ')} className="min-h-[220px] flex-1">
        <pre className="m-0 flex-1 overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-ink" data-output>
          {s.fields.length ? preview : <span className="text-muted">Add a field to start.</span>}
        </pre>
      </Pane>
    </ToolLayout>
  );
}
