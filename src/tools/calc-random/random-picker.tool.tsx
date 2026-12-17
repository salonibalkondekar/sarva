import { useState } from 'react';
import { CalcLayout, Inputs, NumInput, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { makeRng, shuffle } from '../../lib/calc/random.ts';
import { GoBtn, SeedIn, useKeys } from './common.tsx';

type Do = 'pick' | 'teams' | 'order';
interface S {
  items: string;
  mode: Do;
  count: number;
  teams: number;
  removePicked: boolean;
  seed: string;
}

export default function RandomPicker() {
  const [s, set, reset] = useSaved<S>('picker', { items: 'Asha\nRavi\nMeera\nKabir\nZoya\nArjun\nPriya\nDev', mode: 'pick', count: 1, teams: 2, removePicked: false, seed: '' });
  const [out, setOut] = useState<string[][] | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const items = s.items.split('\n').map((x) => x.trim()).filter(Boolean);
  const count = Number.isFinite(s.count) ? Math.max(1, Math.round(s.count)) : 1;
  const teams = Number.isFinite(s.teams) ? Math.max(2, Math.round(s.teams)) : 2;
  const problem = items.length === 0 ? 'Add some names or items, one per line.' : s.mode === 'pick' && count > items.length ? `There are only ${items.length} to pick from.` : s.mode === 'teams' && teams > items.length ? `Not enough for ${teams} teams.` : null;

  const go = () => {
    if (problem) return;
    const rng = makeRng(s.seed ? `${s.seed}:${history.length}` : undefined);
    const mixed = shuffle(items, rng);
    if (s.mode === 'pick') {
      const won = mixed.slice(0, count);
      setOut([won]);
      setHistory((h) => [...won, ...h].slice(0, 100));
      if (s.removePicked) {
        const left = [...items];
        for (const x of won) left.splice(left.indexOf(x), 1);
        set({ items: left.join('\n') });
      }
    } else if (s.mode === 'teams') {
      const g: string[][] = Array.from({ length: teams }, () => []);
      mixed.forEach((x, i) => g[i % teams].push(x));
      setOut(g);
    } else setOut([mixed]);
  };
  useKeys({ Space: go });

  return (
    <CalcLayout
      onReset={() => (reset(), setOut(null), setHistory([]))}
      copy={() => (out ? (s.mode === 'teams' ? out.map((g, i) => `Team ${i + 1}: ${g.join(', ')}`).join('\n') : out[0].join('\n')) : '')}
      panel={
        <>
          {s.mode === 'pick' && <Check label="Take picked ones off the list" checked={s.removePicked} onChange={(removePicked) => set({ removePicked })} hint="For draws where nobody wins twice" />}
          <SeedIn value={s.seed} onChange={(seed) => set({ seed })} />
        </>
      }
    >
      <Segmented label="Do" hideLabel name="pk-mode" value={s.mode} onChange={(mode) => (set({ mode }), setOut(null))} options={[{ value: 'pick', label: 'Pick a winner' }, { value: 'teams', label: 'Make teams' }, { value: 'order', label: 'Shuffle the order' }]} />
      <Inputs cols={2}>
        <TextIn label={`List (${items.length})`} area rows={7} value={s.items} onChange={(v) => set({ items: v })} placeholder={'One per line'} />
        <div className="flex flex-col gap-3">
          {s.mode === 'pick' && <NumInput label="How many to pick" value={s.count} onChange={(c) => set({ count: c })} integer min={1} max={10000} />}
          {s.mode === 'teams' && <NumInput label="Number of teams" value={s.teams} onChange={(t) => set({ teams: t })} integer min={2} max={1000} />}
        </div>
      </Inputs>
      {problem ? <p className="m-0 text-[14px] text-ink2" role="status">{problem}</p> : <GoBtn onClick={go}>{s.mode === 'pick' ? (count > 1 ? `Pick ${count}` : 'Pick one') : s.mode === 'teams' ? 'Make teams' : 'Shuffle'}</GoBtn>}
      {out && s.mode === 'pick' && (
        <section className="card flex flex-col items-center gap-2 py-6" data-result>
          {out[0].map((x) => (
            <span key={x} className="h-display text-[clamp(1.6rem,5vw,2.8rem)] leading-tight font-semibold" data-picked>
              {x}
            </span>
          ))}
        </section>
      )}
      {out && s.mode === 'teams' && (
        <section className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }} data-result>
          {out.map((g, i) => (
            <div key={i} className="card p-3" data-team={i + 1}>
              <h2 className="m-0 mb-1.5 text-[13px] font-semibold text-ink2">Team {i + 1} · {g.length}</h2>
              <ul className="m-0 list-none p-0 text-[15px]">
                {g.map((x) => (
                  <li key={x} className="py-0.5">{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {out && s.mode === 'order' && (
        <ol className="card m-0 grid gap-x-4 p-3 pl-9 text-[15px]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }} data-result>
          {out[0].map((x) => (
            <li key={x} className="py-0.5" data-ordered>{x}</li>
          ))}
        </ol>
      )}
      {history.length > 1 && s.mode === 'pick' && <p className="m-0 text-[13px] text-ink2" data-history>Picked so far: {history.slice(0, 20).join(', ')}</p>}
    </CalcLayout>
  );
}
