import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { CalcLayout, CopyBtn, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import { CASES, MONEY, amountFigures, amountWords, applyCase, parseExact, splitAmount, type Case, type MoneyStyle, type System } from '../../lib/calc/words.ts';

interface S {
  text: string;
  code: string;
  style: MoneyStyle;
  only: boolean;
  case: Case;
  system: 'auto' | System;
}

export default function AmountInWords() {
  const [s, set, reset] = useSaved<S>('amount', { text: '125000.50', code: 'INR', style: 'words', only: true, case: 'title', system: 'auto' });
  const m = MONEY.find((x) => x.code === s.code) ?? MONEY[0];
  const system = s.system === 'auto' ? m.system : s.system;
  const p = parseExact(s.text);
  let words = '';
  let figures = '';
  let problem: string | undefined;
  try {
    if (s.text.trim() && !p) problem = 'Type an amount, like 125000.50.';
    else if (p) {
      words = applyCase(amountWords(p, m, s.style, s.only, system), s.case);
      figures = amountFigures(p, system);
    }
  } catch (e) {
    problem = (e as Error).message;
  }
  const rounded = p ? splitAmount(p).rounded : false;
  const box = `${m.symbol}${m.symbol.length > 1 ? ' ' : ''}${figures}${m.code === 'INR' ? '/-' : ''}`;

  return (
    <CalcLayout
      onReset={reset}
      copy={() => words}
      copyLabel="Copy words"
      actions={figures ? <CopyBtn label="Copy figures" text={() => box} /> : null}
      panel={
        <>
          <PickGrid label="Currency" value={s.code} onChange={(code) => set({ code })} columns={3} options={MONEY.map((x) => ({ value: x.code, label: x.code }))} />
          <Segmented label="Write as" name="style" value={s.style} onChange={(style) => set({ style })} options={[{ value: 'words', label: 'All words' }, { value: 'cheque', label: 'And 50/100' }]} />
          <Segmented label="Number system" name="system" value={s.system} onChange={(system) => set({ system })} options={[{ value: 'auto', label: 'Usual' }, { value: 'intl', label: 'Million' }, { value: 'indian', label: 'Lakh' }]} />
          <Segmented label="Capitals" name="case" value={s.case} onChange={(cs) => set({ case: cs })} options={CASES} columns={2} />
          <Check label="End with “only”" hint="Stops anything being added after" checked={s.only} onChange={(only) => set({ only })} />
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="a-in" className="text-[13px] font-medium text-ink2">Amount</label>
        <span className={`flex items-center rounded-xl border bg-surface focus-within:border-accent-strong ${problem ? 'border-danger' : 'border-line-strong'}`}>
          <span className="flex-none text-[22px] font-semibold text-muted" style={{ paddingLeft: 16 }}>{m.symbol}</span>
          <input id="a-in" className="h-14 w-full min-w-0 border-0 bg-transparent px-3 text-[24px] font-semibold tabular-nums outline-none" inputMode="decimal" autoComplete="off" value={s.text} onChange={(e) => set({ text: e.target.value })} placeholder="125000.50" />
        </span>
        {problem ? <span role="alert" className="text-[13px] font-medium text-danger" data-problem>{problem}</span> : rounded && <span className="text-[13px] text-muted">Rounded to two decimal places.</span>}
      </div>
      {words && (
        <section className="card flex flex-col gap-4 p-5" data-cheque>
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-[13px] font-medium text-ink2">As written on a cheque</h2>
            <span className="ml-auto"><CopyBtn small text={() => words} /></span>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <p className="m-0 flex-1 border-b border-dashed border-line-strong pb-1.5 font-serif text-[clamp(1.05rem,2vw,1.35rem)] leading-relaxed text-ink" data-words>
              {words}
            </p>
            <p className="m-0 flex-none rounded-lg border-2 border-ink px-3 py-1.5 text-[18px] font-semibold tabular-nums" data-figures>
              {box}
            </p>
          </div>
        </section>
      )}
    </CalcLayout>
  );
}
