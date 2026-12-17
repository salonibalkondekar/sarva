import { Answer, CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

type Mode = 'print' | 'pixels' | 'screen';
type Unit = 'in' | 'cm' | 'mm';
interface S {
  mode: Mode;
  unit: Unit;
  pw: number;
  ph: number;
  dpi: number;
  sw: number;
  sh: number;
  sw2: number;
  sh2: number;
  diag: number;
}

const PER_IN: Record<Unit, number> = { in: 1, cm: 2.54, mm: 25.4 };
const PAPER: [string, number, number][] = [['6 × 4 in', 6, 4], ['7 × 5 in', 7, 5], ['10 × 8 in', 10, 8], ['A5', 8.27, 5.83], ['A4', 11.69, 8.27], ['A3', 16.54, 11.69], ['Passport 2 × 2 in', 2, 2]];

const quality = (dpi: number): [string, 'good' | 'bad' | undefined] => (dpi >= 300 ? ['Sharp, photo quality', 'good'] : dpi >= 200 ? ['Good for most prints', undefined] : dpi >= 150 ? ['Fine from arm’s length', undefined] : ['Will look soft or blocky', 'bad']);

export default function DpiCalculator() {
  const [s, set, reset] = useSaved<S>('dpi', { mode: 'print', unit: 'cm', pw: 4000, ph: 3000, dpi: 300, sw: 15, sh: 10, sw2: 2560, sh2: 1440, diag: 27 });
  const k = PER_IN[s.unit];
  const u = (inches: number) => `${fmtNum(inches * k, { places: s.unit === 'mm' ? 0 : 1 })} ${s.unit}`;
  let body;
  let copy = '';
  if (s.mode === 'print') {
    const ok = s.pw > 0 && s.ph > 0 && s.dpi > 0;
    const wi = s.pw / s.dpi;
    const hi = s.ph / s.dpi;
    copy = ok ? `${u(wi)} × ${u(hi)}` : '';
    body = (
      <>
        <Inputs cols={3}>
          <NumInput label="Width" value={s.pw} onChange={(pw) => set({ pw })} unit="px" min={0} />
          <NumInput label="Height" value={s.ph} onChange={(ph) => set({ ph })} unit="px" min={0} />
          <NumInput label="Print resolution" value={s.dpi} onChange={(dpi) => set({ dpi })} unit="DPI" min={1} max={10000} />
        </Inputs>
        {ok && (
          <>
            <Answer label={`Prints at ${fmtNum(s.dpi)} DPI as`} value={copy} sub={`${fmtNum(wi, { places: 2 })} × ${fmtNum(hi, { places: 2 })} in · ${fmtNum(wi * 2.54, { places: 1 })} × ${fmtNum(hi * 2.54, { places: 1 })} cm`} copy={copy} />
            <Rows
              title="Largest sharp print at other resolutions"
              rows={[150, 200, 240, 300].map((d) => [`${d} DPI`, `${u(s.pw / d)} × ${u(s.ph / d)}`, `at-${d}`])}
            />
          </>
        )}
      </>
    );
  } else if (s.mode === 'pixels') {
    const ok = s.sw > 0 && s.sh > 0 && s.dpi > 0;
    const pw = Math.ceil((s.sw / k) * s.dpi);
    const ph = Math.ceil((s.sh / k) * s.dpi);
    copy = ok ? `${pw} × ${ph} px` : '';
    body = (
      <>
        <Inputs cols={3}>
          <NumInput label="Print width" value={s.sw} onChange={(sw) => set({ sw })} unit={s.unit} min={0} />
          <NumInput label="Print height" value={s.sh} onChange={(sh) => set({ sh })} unit={s.unit} min={0} />
          <NumInput label="Print resolution" value={s.dpi} onChange={(dpi) => set({ dpi })} unit="DPI" min={1} max={10000} />
        </Inputs>
        <div className="flex flex-wrap gap-1.5" data-papers>
          {PAPER.map(([name, a, b]) => (
            <button key={name} type="button" className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink" onClick={() => set({ sw: Number((a * k).toFixed(2)), sh: Number((b * k).toFixed(2)) })}>
              {name}
            </button>
          ))}
        </div>
        {ok && (
          <>
            <Answer label="Pixels you need" value={`${fmtNum(pw)} × ${fmtNum(ph)}`} sub={`${fmtNum((pw * ph) / 1e6, { sig: 3 })} megapixels`} copy={copy} />
          </>
        )}
      </>
    );
  } else {
    const ok = s.sw2 > 0 && s.sh2 > 0 && s.diag > 0;
    const diagPx = Math.hypot(s.sw2, s.sh2);
    const ppi = diagPx / s.diag;
    const wIn = (s.diag * s.sw2) / diagPx;
    const hIn = (s.diag * s.sh2) / diagPx;
    copy = ok ? `${fmtNum(ppi, { places: 1 })} PPI` : '';
    body = (
      <>
        <Inputs cols={3}>
          <NumInput label="Screen width" value={s.sw2} onChange={(sw2) => set({ sw2 })} unit="px" min={0} />
          <NumInput label="Screen height" value={s.sh2} onChange={(sh2) => set({ sh2 })} unit="px" min={0} />
          <NumInput label="Diagonal" value={s.diag} onChange={(diag) => set({ diag })} unit="in" min={0} />
        </Inputs>
        {ok && (
          <>
            <Answer label="Pixel density" value={copy} sub={`Each pixel is ${fmtNum(25.4 / ppi, { places: 3 })} mm across`} copy={copy} />
            <Stats
              items={[
                { label: 'Screen width', value: u(wIn), key: 'w' },
                { label: 'Screen height', value: u(hIn), key: 'h' },
                { label: 'Area', value: `${fmtNum(wIn * hIn * (s.unit === 'in' ? 1 : s.unit === 'cm' ? 6.4516 : 645.16), { places: 0 })} ${s.unit}²`, key: 'area' },
              ]}
            />
          </>
        )}
      </>
    );
  }
  const q = s.mode === 'print' && s.dpi > 0 ? quality(s.dpi) : null;
  return (
    <CalcLayout onReset={reset} copy={() => copy} panel={<Segmented label="Sizes in" name="dpi-unit" value={s.unit} onChange={(unit) => set({ unit })} options={[{ value: 'cm', label: 'cm' }, { value: 'mm', label: 'mm' }, { value: 'in', label: 'inches' }]} />}>
      <Segmented label="Work out" hideLabel name="dpi-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'print', label: 'Print size' }, { value: 'pixels', label: 'Pixels needed' }, { value: 'screen', label: 'Screen PPI' }]} />
      {body}
      {q && <p className={`m-0 text-[14px] ${q[1] === 'bad' ? 'text-danger' : q[1] === 'good' ? 'text-accent-strong' : 'text-ink2'}`} data-quality>{fmtNum(s.dpi)} DPI: {q[0]}</p>}
    </CalcLayout>
  );
}
