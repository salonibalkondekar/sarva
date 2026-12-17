import { useState } from 'react';
import { CalcLayout, Inputs, NumInput, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { makeRng } from '../../lib/calc/random.ts';
import { GoBtn, useKeys } from './common.tsx';

interface S {
  mode: 'dice' | 'coin';
  notation: string;
  coins: number;
}
interface Roll {
  groups: { sides: number; rolls: number[]; sign: 1 | -1 }[];
  add: number;
  total: number;
  text: string;
}

/** "2d6+3", "d20", "3d8 - 1d4 + 2", "4dF" is not supported. Returns an error message for anything else. */
export function readDice(t: string): { groups: { n: number; sides: number; sign: 1 | -1 }[]; add: number } | string {
  const src = t.replace(/\s+/g, '').toLowerCase().replace(/−/g, '-');
  if (!src) return 'Type dice like 2d6+3';
  const re = /([+-]?)(\d*)d(\d+|%)|([+-]?)(\d+)/gy;
  const groups: { n: number; sides: number; sign: 1 | -1 }[] = [];
  let add = 0;
  let m: RegExpExecArray | null;
  let used = 0;
  while ((m = re.exec(src))) {
    used = re.lastIndex;
    if (m[3]) {
      const n = m[2] ? Number(m[2]) : 1;
      const sides = m[3] === '%' ? 100 : Number(m[3]);
      if (n < 1 || n > 500) return 'Roll between 1 and 500 dice at a time';
      if (sides < 2 || sides > 1000) return 'Dice have 2 to 1,000 sides';
      groups.push({ n, sides, sign: m[1] === '-' ? -1 : 1 });
    } else add += (m[4] === '-' ? -1 : 1) * Number(m[5]);
  }
  if (used !== src.length || !groups.length) return 'Type dice like 2d6+3, d20 or 3d8-2';
  return { groups, add };
}

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]],
};

function Die({ sides, value }: { sides: number; value: number }) {
  if (sides === 6)
    return (
      <svg viewBox="0 0 30 30" className="h-14 w-14" role="img" aria-label={`${value}`} data-die={value}>
        <rect x="1" y="1" width="28" height="28" rx="6" className="fill-[var(--surface)] stroke-[var(--border-strong)]" strokeWidth="1.5" />
        {PIPS[value].map(([r, c], i) => (
          <circle key={i} cx={8 + c * 7} cy={8 + r * 7} r="2.6" className="fill-[var(--text)]" />
        ))}
      </svg>
    );
  return (
    <span className="flex h-14 min-w-14 items-center justify-center rounded-xl border-[1.5px] border-line-strong bg-surface px-2 text-[20px] font-semibold tabular-nums" data-die={value}>
      {value}
    </span>
  );
}

export default function DiceRoller() {
  const [s, set, reset] = useSaved<S>('dice', { mode: 'dice', notation: '2d6', coins: 1 });
  const [roll, setRoll] = useState<Roll | null>(null);
  const [flips, setFlips] = useState<boolean[] | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [tally, setTally] = useState({ heads: 0, tails: 0 });
  const parsed = readDice(s.notation);
  const coins = Number.isFinite(s.coins) ? Math.max(1, Math.min(1000, Math.round(s.coins))) : 1;

  const go = () => {
    const rng = makeRng();
    if (s.mode === 'coin') {
      const f = Array.from({ length: coins }, () => rng.int(0, 1) === 1);
      const h = f.filter(Boolean).length;
      setFlips(f);
      setTally((t) => ({ heads: t.heads + h, tails: t.tails + f.length - h }));
      setLog((l) => [coins === 1 ? (f[0] ? 'Heads' : 'Tails') : `${h} heads, ${coins - h} tails`, ...l].slice(0, 30));
      return;
    }
    if (typeof parsed === 'string') return;
    const groups = parsed.groups.map((g) => ({ sides: g.sides, sign: g.sign, rolls: Array.from({ length: g.n }, () => rng.int(1, g.sides)) }));
    const total = groups.reduce((a, g) => a + g.sign * g.rolls.reduce((x, y) => x + y, 0), 0) + parsed.add;
    const text = `${s.notation.replace(/\s+/g, '')} → ${total}`;
    setRoll({ groups, add: parsed.add, total, text });
    setLog((l) => [text, ...l].slice(0, 30));
  };
  useKeys({ Space: go });
  const quick = (n: string) => set({ notation: n });

  return (
    <CalcLayout onReset={() => (reset(), setRoll(null), setFlips(null), setLog([]), setTally({ heads: 0, tails: 0 }))} copy={() => (s.mode === 'coin' ? (log[0] ?? '') : (roll?.text ?? ''))}>
      <Segmented label="Roll" hideLabel name="dice-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'dice', label: 'Dice' }, { value: 'coin', label: 'Coin flip' }]} />
      {s.mode === 'dice' ? (
        <>
          <Inputs cols={1}>
            <TextIn label="Dice" value={s.notation} onChange={(notation) => set({ notation })} big mono error={typeof parsed === 'string' && s.notation.trim() ? parsed : undefined} hint="2d6 is two six-sided dice. Add or take away: 1d20+5, 3d8-2" />
          </Inputs>
          <div className="flex flex-wrap justify-center gap-1.5" data-quick>
            {['d4', 'd6', '2d6', 'd8', 'd10', 'd12', 'd20', 'd100'].map((d) => (
              <button key={d} type="button" aria-pressed={s.notation === d} className={`h-9 min-w-14 rounded-lg border px-3 text-[13px] font-medium ${s.notation === d ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => quick(d)}>
                {d}
              </button>
            ))}
          </div>
          <GoBtn onClick={go}>Roll</GoBtn>
          {roll && (
            <section className="card flex flex-col items-center gap-3 py-6" data-result>
              <div className="flex max-w-full flex-wrap justify-center gap-2" data-dice>
                {roll.groups.flatMap((g, gi) => g.rolls.slice(0, 60).map((v, i) => <Die key={`${gi}-${i}`} sides={g.sides} value={v} />))}
              </div>
              <div className="h-display text-[clamp(2.4rem,7vw,4rem)] leading-none font-semibold tabular-nums" data-total>
                {roll.total}
              </div>
              {(roll.groups.length > 1 || roll.add !== 0 || roll.groups[0].rolls.length > 1) && (
                <div className="text-[13px] text-ink2" data-sum>
                  {roll.groups.map((g, i) => `${i ? (g.sign < 0 ? ' − ' : ' + ') : g.sign < 0 ? '−' : ''}(${g.rolls.join(' + ')})`).join('')}
                  {roll.add ? ` ${roll.add < 0 ? '−' : '+'} ${Math.abs(roll.add)}` : ''}
                </div>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <Inputs cols={1}>
            <NumInput label="Coins" value={s.coins} onChange={(c) => set({ coins: c })} integer min={1} max={1000} />
          </Inputs>
          <GoBtn onClick={go}>{coins > 1 ? 'Flip coins' : 'Flip'}</GoBtn>
          {flips && (
            <section className="card flex flex-col items-center gap-3 py-6" data-result>
              <div className="flex max-w-full flex-wrap justify-center gap-2">
                {flips.slice(0, 100).map((h, i) => (
                  <span key={i} className={`flex h-14 w-14 items-center justify-center rounded-full border-2 text-[13px] font-semibold ${h ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface2 text-ink2'}`} data-coin={h ? 'H' : 'T'}>
                    {h ? 'Heads' : 'Tails'}
                  </span>
                ))}
              </div>
              {flips.length > 1 && <div className="text-[14px] text-ink2">{flips.filter(Boolean).length} heads · {flips.filter((x) => !x).length} tails</div>}
            </section>
          )}
          {tally.heads + tally.tails > 0 && <p className="m-0 text-center text-[13px] text-ink2" data-tally>All flips so far: {tally.heads} heads, {tally.tails} tails</p>}
        </>
      )}
      {log.length > 1 && (
        <p className="m-0 text-center text-[13px] text-muted" data-log>
          Earlier: {log.slice(1, 10).join(' · ')}
        </p>
      )}
    </CalcLayout>
  );
}
