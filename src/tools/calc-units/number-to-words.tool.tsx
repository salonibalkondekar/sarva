import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { Answer, CalcLayout, Rows, useSaved } from '../../ui/calc/kit.tsx';
import { CASES, applyCase, intWords, numberWords, ordinalSuffix, ordinalWords, parseExact, type Case, type System } from '../../lib/calc/words.ts';
import { toRoman } from '../../lib/calc/roman.ts';

interface S {
  text: string;
  system: System;
  case: Case;
  and: boolean;
  hyphen: boolean;
}


export default function NumberToWords() {
  const [s, set, reset] = useSaved<S>('words', { text: '1234567', system: 'intl', case: 'sentence', and: false, hyphen: true });
  const p = parseExact(s.text);
  let words = '';
  let problem: string | undefined;
  const o = { system: s.system, and: s.and, hyphen: s.hyphen };
  try {
    if (s.text.trim() && !p) problem = 'Type a number, like 1234567 or 12.5.';
    else if (p) words = numberWords(p, o);
  } catch (e) {
    problem = (e as Error).message;
  }
  const c = (t: string) => applyCase(t, s.case);
  const whole = p && !p.frac && !p.neg;
  const other: System = s.system === 'indian' ? 'intl' : 'indian';
  const rows: [string, string, string][] = [];
  if (p && words) {
    if (whole) {
      rows.push(['Ordinal', c(ordinalWords(intWords(p.int, o))), 'ordinal']);
      rows.push(['Ordinal number', ordinalSuffix(p.int).replace(/^\d+/, (d) => new Intl.NumberFormat(s.system === 'indian' ? 'en-IN' : 'en-US').format(BigInt(d))), 'ordinal-num']);
    }
    if (p.int >= 100000n) rows.push([other === 'indian' ? 'Indian system' : 'International system', c(numberWords(p, { ...o, system: other })), 'other']);
    if (whole && p.int >= 1n && p.int <= 3999n) rows.push(['Roman numeral', toRoman(Number(p.int)).text, 'roman']);
    const digits = p.int.toString();
    rows.push(['Figures', `${p.neg ? '−' : ''}${new Intl.NumberFormat(s.system === 'indian' ? 'en-IN' : 'en-US').format(p.int)}${p.frac ? `.${p.frac}` : ''}`, 'figures']);
    if (digits.length > 15) rows.push(['Digits', digits.length.toLocaleString(), 'digits']);
  }

  return (
    <CalcLayout
      onReset={reset}
      copy={() => c(words)}
      copyLabel="Copy words"
      panel={
        <>
          <Segmented label="Number system" name="system" value={s.system} onChange={(system) => set({ system })} options={[{ value: 'intl', label: 'Million' }, { value: 'indian', label: 'Lakh, crore' }]} />
          <Segmented label="Capitals" name="case" value={s.case} onChange={(cs) => set({ case: cs })} options={CASES} columns={2} />
          <Check label="Say “and”" hint="one hundred and five" checked={s.and} onChange={(and) => set({ and })} />
          <Check label="Hyphens" hint="twenty-one" checked={s.hyphen} onChange={(hyphen) => set({ hyphen })} />
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="n-in" className="text-[13px] font-medium text-ink2">Number</label>
        <input id="n-in" className={`h-14 w-full rounded-xl border bg-surface px-4 text-[24px] font-semibold tabular-nums outline-none focus:border-accent-strong ${problem ? 'border-danger' : 'border-line-strong'}`} inputMode="decimal" autoComplete="off" value={s.text} onChange={(e) => set({ text: e.target.value })} placeholder="1234567" />
        {problem && <span role="alert" className="text-[13px] font-medium text-danger" data-problem>{problem}</span>}
      </div>
      {words && <Answer label="In words" value={<span className="text-[clamp(1.15rem,2.2vw,1.6rem)] leading-snug">{c(words)}</span>} copy={c(words)} />}
      {rows.length > 0 && <Rows rows={rows} />}
    </CalcLayout>
  );
}
