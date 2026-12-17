import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { CalcLayout, CopyBtn, Rows, useSaved } from '../../ui/calc/kit.tsx';

interface S {
  from: number;
  text: string;
  custom: number;
  width: 0 | 8 | 16 | 32 | 64;
  group: boolean;
  upper: boolean;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const NAMES: Record<number, string> = { 2: 'Binary', 8: 'Octal', 10: 'Decimal', 16: 'Hexadecimal' };
const PREFIX: Record<number, string> = { 2: '0b', 8: '0o', 16: '0x' };

/** Reads digits in a base, allowing 0x/0b/0o, spaces, underscores and a leading minus. */
function parseIn(text: string, base: number): bigint | string {
  let s = text.trim().toLowerCase().replace(/[\s_]/g, '').replace(/^−/, '-');
  if (!s) return '';
  const neg = s.startsWith('-');
  if (neg || s.startsWith('+')) s = s.slice(1);
  if (base === 16 && s.startsWith('0x')) s = s.slice(2);
  else if (base === 2 && s.startsWith('0b')) s = s.slice(2);
  else if (base === 8 && s.startsWith('0o')) s = s.slice(2);
  if (s.includes('.') || s.includes(',')) return 'Whole numbers only.';
  if (!s) return 'Type some digits.';
  let v = 0n;
  const B = BigInt(base);
  for (const c of s) {
    const d = DIGITS.indexOf(c);
    if (d < 0 || d >= base) return `“${c}” isn’t a digit in base ${base}${base <= 10 ? ` (use 0–${base - 1})` : ` (use 0–9 and a–${DIGITS[base - 1]})`}.`;
    v = v * B + BigInt(d);
  }
  return neg ? -v : v;
}

function group(s: string, n: number, sep: string): string {
  const neg = s.startsWith('-');
  const body = neg ? s.slice(1) : s;
  const out = body.replace(new RegExp(`\\B(?=(.{${n}})+(?!.))`, 'g'), sep);
  return (neg ? '-' : '') + out;
}

export default function NumberBaseConverter() {
  const [s, set, reset] = useSaved<S>('base', { from: 10, text: '255', custom: 36, width: 0, group: true, upper: true });
  const bases = [2, 8, 10, 16, s.custom].filter((b, i, a) => a.indexOf(b) === i);
  const parsed = parseIn(s.text, s.from);
  let value: bigint | undefined = typeof parsed === 'bigint' ? parsed : undefined;
  let problem = typeof parsed === 'string' && parsed ? parsed : undefined;
  const W = BigInt(s.width);
  const span = s.width ? 1n << W : 0n;
  if (value !== undefined && s.width) {
    if (s.from !== 10 && value >= 0n) {
      if (value >= span) problem = `Too big for ${s.width} bits.`;
      else if (value >= span >> 1n) value -= span; // top bit set: a negative number in two's complement
    } else if (value < -(span >> 1n) || value >= span) problem = `Doesn’t fit in ${s.width} bits (${-(span >> 1n)} to ${span - 1n}).`;
    if (problem) value = undefined;
  }

  const show = (b: number): string => {
    if (value === undefined) return '';
    if (b === 10) return value.toString();
    let v = value;
    if (s.width && v < 0n) v += span;
    let t = v.toString(b);
    if (s.width && b === 2) t = t.padStart(s.width, '0');
    if (s.width && b === 16) t = t.padStart(s.width / 4, '0');
    return s.upper ? t.toUpperCase() : t;
  };
  const pretty = (b: number, t: string) => (!s.group || !t ? t : b === 2 ? group(t, 4, ' ') : b === 16 ? group(t, 4, ' ') : b === 10 ? group(t, 3, ',') : t);
  const abs = value === undefined ? 0n : value < 0n ? -value : value;
  const bits = value === undefined ? 0 : value === 0n ? 1 : abs.toString(2).length + (value < 0n ? 1 : 0);

  return (
    <CalcLayout
      onReset={reset}
      copy={() => bases.map((b) => `${NAMES[b] ?? `Base ${b}`}: ${show(b)}`).join('\n')}
      copyLabel="Copy all"
      panel={
        <>
          <Segmented label="Fixed size (two’s complement)" name="width" value={s.width} onChange={(width) => set({ width })} options={[{ value: 0, label: 'Any' }, { value: 8, label: '8' }, { value: 16, label: '16' }, { value: 32, label: '32' }, { value: 64, label: '64' }]} />
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            <label htmlFor="custom-base">Other base</label>
            <input id="custom-base" className="field w-24" type="number" min={2} max={36} value={s.custom} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 2 && v <= 36) set({ custom: Math.round(v) }); }} />
          </div>
          <Check label="Group digits" hint="1111 0000, FF00 1234, 1,000,000" checked={s.group} onChange={(g) => set({ group: g })} />
          <Check label="Capital letters (FF)" checked={s.upper} onChange={(upper) => set({ upper })} />
        </>
      }
    >
      <section className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
          <h2 className="m-0 text-[14px] font-semibold">Number</h2>
          <span className="text-[13px] text-muted">Type in any row</span>
          {problem && <span role="alert" className="ml-auto text-[13px] font-medium text-danger" data-problem>{problem}</span>}
        </div>
        <ul className="m-0 list-none divide-y divide-line p-0">
          {bases.map((b) => {
            const active = b === s.from;
            const t = show(b);
            return (
              <li key={b} className={`group flex items-center gap-3 px-3.5 py-1.5 ${active ? 'bg-accent-soft/60' : ''}`} data-base={b}>
                <label htmlFor={`b-${b}`} className="w-32 flex-none text-[14px] text-ink2">
                  {NAMES[b] ?? `Base ${b}`}
                  <span className="ml-1.5 text-[12px] text-muted">{PREFIX[b] ?? `(${b})`}</span>
                </label>
                <input
                  id={`b-${b}`}
                  className={`h-9 min-w-0 flex-1 rounded-lg border bg-surface px-2.5 font-mono text-[14px] outline-none focus:border-accent-strong ${active ? 'border-accent-strong font-semibold' : 'border-transparent hover:border-line-strong'}`}
                  autoComplete="off"
                  spellCheck={false}
                  value={active ? s.text : pretty(b, t)}
                  onFocus={() => !active && t && set({ from: b, text: pretty(b, t) })}
                  onChange={(e) => set({ from: b, text: e.target.value })}
                />
                <span className="w-7 flex-none opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{t && <CopyBtn small label="" text={() => t} />}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {value !== undefined && (
        <Rows
          title="About this number"
          rows={[
            ['Bits needed', `${bits.toLocaleString()}${value < 0n ? ' (with sign)' : ''}`, 'bits'],
            ['Bytes', Math.ceil(bits / 8).toLocaleString(), 'bytes'],
            ...(s.width && value < 0n ? ([[`Unsigned ${s.width}-bit`, (value + span).toString(), 'unsigned']] as [string, string, string][]) : []),
            ...(abs > 0n && (abs & (abs - 1n)) === 0n ? ([['Power of two', `2${String(abs.toString(2).length - 1).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`, 'pow2']] as [string, string, string][]) : []),
            ...(value >= 32n && value < 127n ? ([['Character', `“${String.fromCharCode(Number(value))}”`, 'char']] as [string, string, string][]) : []),
          ]}
        />
      )}
    </CalcLayout>
  );
}
