import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CopyBtn, useSaved } from '../../ui/calc/kit.tsx';
import { evaluate, ExprError } from '../../lib/calc/expr.ts';
import { fmtNum, plainNum } from '../../lib/calc/format.ts';
import { approx, show as showFrac } from '../../lib/calc/fraction.ts';

interface S {
  mode: 'basic' | 'full';
  angle: 'deg' | 'rad' | 'grad';
  places: 'auto' | '2' | '4' | 'sci';
  history: { expr: string; result: number }[];
  memory: number;
}

type Key = { label: string; insert?: string; act?: string; tone?: 'op' | 'fn' | 'eq' | 'clear'; aria?: string; wide?: boolean };

const NUM: Key[] = [
  { label: 'AC', act: 'clear', tone: 'clear', aria: 'Clear' },
  { label: '⌫', act: 'back', tone: 'clear', aria: 'Delete' },
  { label: '%', insert: '%', tone: 'op', aria: 'Percent' },
  { label: '÷', insert: '÷', tone: 'op', aria: 'Divide' },
  { label: '7', insert: '7' }, { label: '8', insert: '8' }, { label: '9', insert: '9' },
  { label: '×', insert: '×', tone: 'op', aria: 'Multiply' },
  { label: '4', insert: '4' }, { label: '5', insert: '5' }, { label: '6', insert: '6' },
  { label: '−', insert: '−', tone: 'op', aria: 'Minus' },
  { label: '1', insert: '1' }, { label: '2', insert: '2' }, { label: '3', insert: '3' },
  { label: '+', insert: '+', tone: 'op', aria: 'Plus' },
  { label: '±', act: 'negate', aria: 'Change sign' }, { label: '0', insert: '0' }, { label: '.', insert: '.', aria: 'Point' },
  { label: '=', act: 'equals', tone: 'eq', aria: 'Equals' },
];

const BASIC_EXTRA: Key[] = [
  { label: '(', insert: '(', tone: 'fn' }, { label: ')', insert: ')', tone: 'fn' },
  { label: '√', insert: '√(', tone: 'fn', aria: 'Square root' }, { label: 'x²', insert: '²', tone: 'fn', aria: 'Square' },
];

function fnKeys(second: boolean): Key[] {
  return [
    { label: '2nd', act: 'second', tone: 'fn', aria: 'Second functions' },
    { label: 'π', insert: 'π', tone: 'fn', aria: 'Pi' },
    { label: 'e', insert: 'e', tone: 'fn', aria: 'e' },
    { label: '(', insert: '(', tone: 'fn' },
    { label: ')', insert: ')', tone: 'fn' },
    second ? { label: 'sin⁻¹', insert: 'asin(', tone: 'fn', aria: 'Inverse sine' } : { label: 'sin', insert: 'sin(', tone: 'fn', aria: 'Sine' },
    second ? { label: 'cos⁻¹', insert: 'acos(', tone: 'fn', aria: 'Inverse cosine' } : { label: 'cos', insert: 'cos(', tone: 'fn', aria: 'Cosine' },
    second ? { label: 'tan⁻¹', insert: 'atan(', tone: 'fn', aria: 'Inverse tangent' } : { label: 'tan', insert: 'tan(', tone: 'fn', aria: 'Tangent' },
    second ? { label: 'x³', insert: '³', tone: 'fn', aria: 'Cube' } : { label: 'x²', insert: '²', tone: 'fn', aria: 'Square' },
    { label: 'xʸ', insert: '^', tone: 'fn', aria: 'Power' },
    second ? { label: 'eˣ', insert: 'e^', tone: 'fn', aria: 'e to the power' } : { label: 'ln', insert: 'ln(', tone: 'fn', aria: 'Natural log' },
    second ? { label: '10ˣ', insert: '10^', tone: 'fn', aria: 'Ten to the power' } : { label: 'log', insert: 'log(', tone: 'fn', aria: 'Log base 10' },
    second ? { label: 'ʸ√x', insert: 'root(', tone: 'fn', aria: 'Nth root' } : { label: '√', insert: '√(', tone: 'fn', aria: 'Square root' },
    second ? { label: 'sinh', insert: 'sinh(', tone: 'fn' } : { label: '∛', insert: 'cbrt(', tone: 'fn', aria: 'Cube root' },
    { label: '1/x', act: 'invert', tone: 'fn', aria: 'One over' },
    { label: 'n!', insert: '!', tone: 'fn', aria: 'Factorial' },
    { label: '|x|', insert: 'abs(', tone: 'fn', aria: 'Absolute value' },
    { label: 'EXP', insert: '×10^', tone: 'fn', aria: 'Times ten to the power' },
    second ? { label: 'nCr', insert: 'nCr(', tone: 'fn', aria: 'Combinations' } : { label: 'mod', insert: 'mod(', tone: 'fn', aria: 'Modulo' },
    { label: 'Ans', insert: 'ans', tone: 'fn', aria: 'Last answer' },
    { label: 'MC', act: 'mc', tone: 'fn', aria: 'Memory clear' },
    { label: 'MR', act: 'mr', tone: 'fn', aria: 'Memory recall' },
    { label: 'M+', act: 'm+', tone: 'fn', aria: 'Memory add' },
    { label: 'M−', act: 'm-', tone: 'fn', aria: 'Memory subtract' },
    { label: ',', insert: ',', tone: 'fn', aria: 'Comma' },
  ];
}

const TONE: Record<string, string> = {
  op: 'bg-surface2 text-ink font-semibold',
  fn: 'bg-surface2/60 text-ink2 text-[13px]',
  eq: 'bg-accent text-[var(--on-accent)] font-semibold',
  clear: 'bg-surface2 text-danger font-semibold',
};

export default function ScientificCalculator({ slug = 'scientific-calculator' }: { slug?: string }) {
  const [s, set, reset] = useSaved<S>(`sci:${slug}`, { mode: slug === 'scientific-calculator-pro' ? 'full' : 'basic', angle: 'deg', places: 'auto', history: [], memory: 0 });
  const [expr, setExpr] = useState('');
  const [second, setSecond] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const ans = s.history[0]?.result ?? 0;

  const calc = (e: string): number | ExprError => {
    try {
      return evaluate(e, { angle: s.angle, ans });
    } catch (x) {
      return x instanceof ExprError ? x : new ExprError((x as Error).message);
    }
  };
  const preview = expr.trim() ? calc(expr) : null;
  const value = typeof preview === 'number' ? preview : null;
  const show = (v: number) => (s.places === 'sci' ? fmtNum(v, { sci: 'always', sig: 10 }) : s.places === 'auto' ? fmtNum(v, { sig: 12 }) : fmtNum(v, { fixed: Number(s.places) }));
  const fracHint = value !== null && !Number.isInteger(value) ? approx(value) : undefined;

  const put = (text: string) => {
    const el = input.current;
    const operator = /^[+−×÷^%²³!,)]/.test(text) || text === '×10^';
    let base = expr;
    let at = el?.selectionStart ?? base.length;
    let end = el?.selectionEnd ?? base.length;
    if (fresh) {
      base = operator ? expr : '';
      at = end = base.length;
    }
    const next = base.slice(0, at) + text + base.slice(end);
    setExpr(next);
    setFresh(false);
    setErr(null);
    caret.current = at + text.length;
  };
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = input.current;
    if (caret.current === null || !el) return;
    el.focus();
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [expr]);

  const equals = () => {
    if (!expr.trim()) return;
    const r = calc(expr);
    if (typeof r !== 'number') {
      setErr(r.message);
      return;
    }
    set((p) => ({ history: [{ expr, result: r }, ...p.history.filter((h) => h.expr !== expr)].slice(0, 50) }));
    setExpr(plainNum(r));
    setFresh(true);
  };

  const act = (a: string) => {
    if (a === 'clear') {
      setExpr('');
      setErr(null);
    } else if (a === 'back') {
      setFresh(false);
      setExpr((e) => e.slice(0, -1));
    } else if (a === 'equals') equals();
    else if (a === 'second') setSecond((v) => !v);
    else if (a === 'negate') setExpr((e) => (e.trim() ? (/^-\(.*\)$/.test(e) ? e.slice(2, -1) : `-(${e})`) : '-'));
    else if (a === 'invert') setExpr((e) => (e.trim() ? `1/(${e})` : '1/'));
    else if (a === 'mc') set({ memory: 0 });
    else if (a === 'mr') put(plainNum(s.memory));
    else if (a === 'm+' && value !== null) set((p) => ({ memory: p.memory + value }));
    else if (a === 'm-' && value !== null) set((p) => ({ memory: p.memory - value }));
  };

  useEffect(() => input.current?.focus(), []);

  const press = (k: Key) => (k.act ? act(k.act) : put(k.insert!));
  const keyCls = 'h-12 rounded-xl border-0 text-[17px] transition-colors hover:brightness-95 active:scale-[0.98] select-none';
  const pad = (keys: Key[], cols: number) => (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {keys.map((k, i) => (
        <button key={`${k.label}-${i}`} type="button" aria-label={k.aria ?? k.label} aria-pressed={k.act === 'second' ? second : undefined} className={`${keyCls} ${k.act === 'second' && second ? 'bg-accent-soft text-ink font-semibold' : k.tone ? TONE[k.tone] : 'bg-surface text-ink border border-line'}`} onClick={() => press(k)}>
          {k.label}
        </button>
      ))}
    </div>
  );

  return (
    <CalcLayout
      wide
      copy={() => (value !== null ? plainNum(value) : '')}
      copyLabel="Copy answer"
      onReset={reset}
      panel={
        <>
          <Segmented label="Keys" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'basic', label: 'Basic' }, { value: 'full', label: 'Scientific' }]} />
          <Segmented label="Angles" name="angle" value={s.angle} onChange={(angle) => set({ angle })} options={[{ value: 'deg', label: 'Deg' }, { value: 'rad', label: 'Rad' }, { value: 'grad', label: 'Grad' }]} />
          <Segmented label="Answer" name="places" value={s.places} onChange={(places) => set({ places })} options={[{ value: 'auto', label: 'Auto' }, { value: '2', label: '0.00' }, { value: '4', label: '0.0000' }, { value: 'sci', label: '× 10ⁿ' }]} columns={2} />
          <section className="flex min-h-0 flex-col gap-1" data-history>
            <div className="flex items-center">
              <h2 className="m-0 mr-auto text-[13px] font-medium text-ink2">History</h2>
              {s.history.length > 0 && <button type="button" className="border-0 bg-transparent p-0 text-[12px] font-medium text-accent-strong" onClick={() => set({ history: [] })}>Clear</button>}
            </div>
            {s.history.length === 0 ? (
              <p className="m-0 text-[12px] text-muted">Sums you work out appear here. They stay on this device.</p>
            ) : (
              <ul className="m-0 flex max-h-[300px] list-none flex-col gap-0.5 overflow-auto p-0">
                {s.history.map((h, i) => (
                  <li key={i} className="flex flex-col items-end rounded-lg px-2 py-1 hover:bg-surface2" data-entry>
                    <button type="button" className="max-w-full truncate border-0 bg-transparent p-0 text-[12px] text-muted" title="Use this sum again" onClick={() => { setExpr(h.expr); setFresh(false); }}>{h.expr}</button>
                    <button type="button" className="border-0 bg-transparent p-0 text-[15px] font-semibold tabular-nums text-ink" title="Put this answer in" onClick={() => put(plainNum(h.result))}>= {show(h.result)}</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      }
    >
      <section className="card flex flex-col gap-1 p-4" data-display>
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <span>{s.angle}</span>
          {s.memory !== 0 && <span data-memory>M = {show(s.memory)}</span>}
          {second && <span className="text-accent-strong">2nd</span>}
        </div>
        <input
          ref={input}
          aria-label="Sum"
          className="h-display h-12 w-full border-0 bg-transparent text-right text-[28px] tabular-nums text-ink outline-none"
          value={expr}
          spellCheck={false}
          autoComplete="off"
          placeholder="0"
          onChange={(e) => {
            setExpr(e.target.value);
            setFresh(false);
            setErr(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === '=') {
              e.preventDefault();
              equals();
            } else if (e.key === 'Escape') act('clear');
            else if (fresh && /^[0-9.a-z(]$/i.test(e.key) && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              put(e.key);
            }
          }}
        />
        <div className="flex min-h-8 items-center justify-end gap-2">
          {err ? (
            <span role="alert" className="text-[14px] font-medium text-danger" data-error>{err}</span>
          ) : value !== null && !fresh ? (
            <span className="h-display text-[22px] font-semibold tabular-nums text-ink2" data-preview>= {show(value)}</span>
          ) : preview instanceof ExprError && expr.trim() ? (
            <span className="text-[13px] text-muted">{preview.message}</span>
          ) : null}
          {fracHint && <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[12px] text-ink2" data-fraction>= {showFrac(fracHint)}</span>}
          {value !== null && <CopyBtn small label="" text={() => plainNum(value)} />}
        </div>
      </section>
      {s.mode === 'full' ? (
        <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr]">
          {pad(fnKeys(second), 5)}
          {pad(NUM, 4)}
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-1.5">
          {pad(BASIC_EXTRA, 4)}
          {pad(NUM, 4)}
        </div>
      )}
    </CalcLayout>
  );
}
