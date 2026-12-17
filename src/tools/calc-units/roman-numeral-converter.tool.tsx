import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CopyBtn, useSaved } from '../../ui/calc/kit.tsx';
import { fromRoman, toRoman, type RomanPart } from '../../lib/calc/roman.ts';

interface S {
  side: 'number' | 'roman';
  text: string;
  lower: boolean;
}

export default function RomanNumeralConverter() {
  const [s, set, reset] = useSaved<S>('roman', { side: 'number', text: String(new Date().getFullYear()), lower: false });
  let num = '';
  let roman = '';
  let parts: RomanPart[] = [];
  let problem: string | undefined;
  try {
    if (!s.text.trim()) {
      /* empty */
    } else if (s.side === 'number') {
      const n = Number(s.text.replace(/[,\s]/g, ''));
      if (!/^\d[\d,\s]*$/.test(s.text.trim())) problem = 'Type a whole number, like 2026.';
      else {
        const r = toRoman(n);
        roman = r.text;
        parts = r.parts;
        num = s.text;
      }
    } else {
      const r = fromRoman(s.text);
      num = r.value.toLocaleString();
      parts = r.parts;
      roman = s.text;
    }
  } catch (e) {
    problem = (e as Error).message;
  }
  const romanOut = s.lower ? roman.toLowerCase() : roman.toUpperCase();
  const field = 'h-14 w-full min-w-0 rounded-xl border bg-surface px-4 text-[26px] font-semibold tabular-nums outline-none focus:border-accent-strong';

  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.side === 'number' ? romanOut : num.replace(/,/g, ''))}
      copyLabel={s.side === 'number' ? 'Copy numeral' : 'Copy number'}
      actions={
        <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => set({ side: 'number', text: String(new Date().getFullYear()) })}>
          This year
        </button>
      }
      panel={<Segmented label="Letters" name="lower" value={s.lower ? 'lower' : 'upper'} onChange={(v) => set({ lower: v === 'lower' })} options={[{ value: 'upper', label: 'MMXXVI' }, { value: 'lower', label: 'mmxxvi' }]} />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="r-num" className="text-[13px] font-medium text-ink2">Number</label>
          <input id="r-num" className={`${field} ${s.side === 'number' ? 'border-accent-strong' : 'border-line-strong'}`} inputMode="numeric" autoComplete="off" value={s.side === 'number' ? s.text : num} onChange={(e) => set({ side: 'number', text: e.target.value })} placeholder="2026" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="r-rom" className="text-[13px] font-medium text-ink2">Roman numeral</label>
          <input id="r-rom" className={`${field} font-serif tracking-wide ${s.side === 'roman' ? 'border-accent-strong' : 'border-line-strong'}`} autoComplete="off" spellCheck={false} value={s.side === 'roman' ? s.text : romanOut} onChange={(e) => set({ side: 'roman', text: e.target.value })} placeholder="MMXXVI" />
        </div>
      </div>
      {problem && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger" data-problem>{problem}</p>}
      {parts.length > 0 && !problem && (
        <section className="card overflow-hidden" data-parts>
          <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
            <h2 className="m-0 text-[13px] font-semibold">How it adds up</h2>
            <span className="ml-auto"><CopyBtn small text={() => romanOut} /></span>
          </div>
          <div className="flex flex-wrap items-stretch gap-2 p-3.5">
            {parts.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                {i > 0 && <span className="text-muted">+</span>}
                <div className="flex min-w-14 flex-col items-center rounded-lg bg-surface2 px-3 py-2" data-part={p.letters}>
                  <span className="font-serif text-[20px] font-semibold tracking-wide">{s.lower ? p.letters.toLowerCase() : p.letters}</span>
                  <span className="text-[12px] tabular-nums text-ink2">{p.value.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
          {/̅/.test(roman) && <p className="m-0 border-t border-line px-3.5 py-2 text-[12px] text-muted">A bar over a letter means a thousand times its value.</p>}
        </section>
      )}
    </CalcLayout>
  );
}
