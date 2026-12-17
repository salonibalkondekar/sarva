import { useMemo, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CopyBtn, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum, plainNum } from '../../lib/calc/format.ts';
import { KINDS, allowsNegative, fromBase, kindById, mixed, readMixed, toBase, type Kind, type Unit } from '../../lib/calc/units.ts';

const SLUG_KIND: Record<string, string> = {
  'length-converter': 'length',
  'weight-converter': 'weight',
  'temperature-converter': 'temperature',
  'speed-converter': 'speed',
  'area-converter': 'area',
  'volume-converter': 'volume',
  'bytes-converter': 'data',
};

const START: Record<string, [string, string]> = {
  length: ['m', '1'],
  weight: ['kg', '1'],
  temperature: ['c', '25'],
  speed: ['kmh', '100'],
  area: ['ft2', '1000'],
  volume: ['l', '1'],
  data: ['GB', '1'],
  time: ['h', '1'],
  pressure: ['atm', '1'],
  energy: ['kwh', '1'],
  power: ['kw', '1'],
  angle: ['deg', '90'],
  frequency: ['ghz', '1'],
  fuel: ['kml', '15'],
};

interface S {
  kind: string;
  /** What was typed, per kind: the unit it was typed in and the text. */
  typed: Record<string, [string, string]>;
  show: 'common' | 'all';
  sig: number;
}

function problemOf(kind: Kind, unit: Unit, v: number): string | undefined {
  if (kind.id === 'temperature' && toBase(unit, v) < -1e-9) return 'That is colder than absolute zero (−273.15 °C).';
  if (v < 0 && !allowsNegative(kind, unit)) return `${kind.name} can’t be below zero.`;
  if (kind.id === 'fuel' && v === 0) return 'Use a number above zero.';
  return undefined;
}

export default function UnitConverter({ slug = 'unit-converter' }: { slug?: string }) {
  const fixed = SLUG_KIND[slug];
  const [s, set, reset] = useSaved<S>(`units:${slug}`, { kind: fixed ?? 'length', typed: {}, show: 'common', sig: 10 });
  const kind = kindById(fixed ?? s.kind);
  const [unitId, text] = s.typed[kind.id] ?? START[kind.id];
  const unit = kind.units.find((x) => x.id === unitId) ?? kind.units[0];
  const [mixedText, setMixedText] = useState<{ label: string; text: string } | null>(null);

  const value = readNumber(text) ?? readMixed(kind, text, unit.id);
  const problem = text.trim() === '' ? undefined : value === undefined ? 'Not a number.' : problemOf(kind, unit, value);
  const base = value !== undefined && !problem ? toBase(unit, value) : undefined;

  const shown = s.show === 'all' || fixed === 'temperature' ? kind.units : kind.units.filter((x) => x.common || x.id === unit.id);
  const hiddenCount = kind.units.length - shown.length;
  const fmt = (x: number) => fmtNum(x, { sig: s.sig });
  const valueIn = (x: Unit) => (base === undefined ? undefined : fromBase(x, base));
  const type = (id: string, t: string) => set((p) => ({ typed: { ...p.typed, [kind.id]: [id, t] } }));

  const groups = useMemo(() => {
    const g: { name?: string; units: Unit[] }[] = [];
    for (const x of shown) {
      const last = g[g.length - 1];
      if (last && last.name === x.group) last.units.push(x);
      else g.push({ name: x.group, units: [x] });
    }
    return g;
  }, [shown]);

  const tableText = () =>
    shown
      .map((x) => {
        const v = valueIn(x);
        return v === undefined ? '' : `${plainNum(v, s.sig)} ${x.sym}`;
      })
      .filter(Boolean)
      .join('\n');

  const mixes = base !== undefined ? mixed(kind, base) : [];

  return (
    <CalcLayout
      onReset={reset}
      copy={tableText}
      copyLabel="Copy all"
      panel={
        <>
          {!fixed && <PickGrid label="Measure" value={kind.id} onChange={(k) => set({ kind: k })} options={KINDS.map((k) => ({ value: k.id, label: k.name }))} />}
          {fixed !== 'temperature' && <Segmented label="Units" name="show" value={s.show} onChange={(show) => set({ show })} options={[{ value: 'common', label: 'Common' }, { value: 'all', label: `All ${kind.units.length}` }]} />}
          <Segmented label="Digits" name="sig" value={s.sig} onChange={(sig) => set({ sig })} options={[{ value: 4, label: '4' }, { value: 6, label: '6' }, { value: 10, label: '10' }, { value: 15, label: 'Most' }]} />
        </>
      }
    >
      <section className="card overflow-hidden" data-units={kind.id}>
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
          <h2 className="m-0 text-[14px] font-semibold">{kind.name}</h2>
          <span className="text-[13px] text-muted">Type in any row</span>
          {problem && <span role="alert" className="ml-auto text-[13px] font-medium text-danger" data-problem>{problem}</span>}
        </div>
        {groups.map((g, gi) => (
          <div key={g.name ?? gi}>
            {g.name && groups.length > 1 && <h3 className="m-0 bg-surface2 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.name}</h3>}
            <ul className="m-0 list-none divide-y divide-line p-0">
              {g.units.map((x) => {
                const active = x.id === unit.id;
                const v = valueIn(x);
                const display = active ? text : v === undefined ? '' : plainNum(v, s.sig);
                return (
                  <li key={x.id} className={`group flex items-center gap-3 px-3.5 py-1.5 ${active ? 'bg-accent-soft/60' : ''}`} data-unit={x.id}>
                    <label htmlFor={`u-${x.id}`} className="w-[44%] min-w-0 truncate text-[14px] text-ink2 sm:w-[38%]">
                      {x.name}
                    </label>
                    <input
                      id={`u-${x.id}`}
                      className={`h-9 min-w-0 flex-1 rounded-lg border bg-surface px-2.5 text-right text-[15px] tabular-nums outline-none focus:border-accent-strong ${active ? 'border-accent-strong font-semibold' : 'border-transparent hover:border-line-strong'}`}
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={display}
                      title={v !== undefined && !active ? fmt(v) : undefined}
                      onFocus={(e) => {
                        if (!active && v !== undefined) {
                          type(x.id, plainNum(v, s.sig));
                          requestAnimationFrame(() => e.target.select());
                        }
                      }}
                      onChange={(e) => type(x.id, e.target.value)}
                    />
                    <span className="w-14 flex-none text-[13px] text-muted">{x.sym}</span>
                    <span className="w-7 flex-none opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{v !== undefined && <CopyBtn small label="" text={() => `${plainNum(v, s.sig)} ${x.sym}`} />}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {hiddenCount > 0 && (
          <button type="button" className="block w-full border-0 border-t border-line bg-transparent px-3.5 py-2 text-left text-[13px] font-medium text-accent-strong hover:bg-surface2" onClick={() => set({ show: 'all' })}>
            Show {hiddenCount} more units
          </button>
        )}
      </section>
      {mixes.length > 0 && (
        <section className="card divide-y divide-line overflow-hidden" data-mixed>
          {mixes.map((m) => (
            <div key={m.label} className="flex items-center gap-3 px-3.5 py-1.5">
              <label htmlFor={`m-${m.label}`} className="w-[44%] min-w-0 truncate text-[14px] text-ink2 sm:w-[38%]">{m.label}</label>
              <input
                id={`m-${m.label}`}
                className="h-9 min-w-0 flex-1 rounded-lg border border-transparent bg-surface px-2.5 text-right text-[15px] tabular-nums outline-none hover:border-line-strong focus:border-accent-strong"
                value={mixedText?.label === m.label ? mixedText.text : m.text}
                spellCheck={false}
                onFocus={() => setMixedText({ label: m.label, text: m.text })}
                onBlur={() => setMixedText(null)}
                onChange={(e) => {
                  setMixedText({ label: m.label, text: e.target.value });
                  const target = m.label.startsWith('Feet') ? 'ft' : m.label.startsWith('Stone') ? 'st' : 'lb';
                  const n = readMixed(kind, e.target.value, target);
                  if (n !== undefined) type(target, plainNum(n, 15));
                }}
              />
              <span className="w-[84px] flex-none" />
            </div>
          ))}
        </section>
      )}
    </CalcLayout>
  );
}
