import { Answer, CalcLayout, Inputs, NumInput, Rows, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

interface S {
  units: 'metric' | 'imperial';
  scale: 'who' | 'asian';
  cm: number;
  kg: number;
  ft: number;
  inch: number;
  st: number;
  lb: number;
}

/** Cut-offs: WHO for adults, and the lower ones used for South Asian and East Asian adults. */
export const BANDS = {
  who: [[18.5, 'Underweight'], [25, 'Healthy weight'], [30, 'Overweight'], [35, 'Obese (class 1)'], [40, 'Obese (class 2)'], [Infinity, 'Obese (class 3)']] as [number, string][],
  asian: [[18.5, 'Underweight'], [23, 'Healthy weight'], [25, 'Overweight'], [Infinity, 'Obese']] as [number, string][],
};

export const bmiBand = (bmi: number, scale: 'who' | 'asian') => BANDS[scale].find(([lim]) => bmi < lim)![1];

export default function BmiCalculator() {
  const [s, set, reset] = useSaved<S>('bmi', { units: 'metric', scale: 'who', cm: 170, kg: 68, ft: 5, inch: 7, st: 10, lb: 10 });
  const metres = s.units === 'metric' ? s.cm / 100 : ((s.ft || 0) * 12 + (s.inch || 0)) * 0.0254;
  const kg = s.units === 'metric' ? s.kg : ((s.st || 0) * 14 + (s.lb || 0)) * 0.45359237;
  const ok = metres > 0.5 && metres < 2.8 && kg > 2 && kg < 700;
  const bmi = ok ? kg / (metres * metres) : NaN;
  const band = ok ? bmiBand(bmi, s.scale) : '';
  const healthyTop = s.scale === 'who' ? 24.9 : 22.9;
  const lo = 18.5 * metres * metres;
  const hi = healthyTop * metres * metres;
  const w = (k: number) => (s.units === 'metric' ? `${fmtNum(k, { places: 1 })} kg` : `${fmtNum(k / 0.45359237, { places: 0 })} lb`);
  const tone = !ok ? undefined : band === 'Healthy weight' ? 'good' : band === 'Underweight' || band === 'Overweight' ? 'warn' : 'bad';
  // The bar: 15 to 40 across.
  const pos = ok ? Math.max(0, Math.min(1, (bmi - 15) / 25)) : 0;
  const cuts = BANDS[s.scale].slice(0, -1).map(([v]) => v);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (ok ? `BMI ${fmtNum(bmi, { places: 1 })} (${band})` : '')}
      panel={
        <>
          <Segmented label="Units" name="bmi-units" value={s.units} onChange={(units) => set({ units })} options={[{ value: 'metric', label: 'cm and kg' }, { value: 'imperial', label: 'ft and st/lb' }]} />
          <Segmented label="Cut-offs" name="bmi-scale" value={s.scale} onChange={(scale) => set({ scale })} options={[{ value: 'who', label: 'WHO' }, { value: 'asian', label: 'Asian' }]} />
        </>
      }
    >
      {s.units === 'metric' ? (
        <Inputs cols={2}>
          <NumInput label="Height" value={s.cm} onChange={(cm) => set({ cm })} unit="cm" min={0} />
          <NumInput label="Weight" value={s.kg} onChange={(kg) => set({ kg })} unit="kg" min={0} />
        </Inputs>
      ) : (
        <Inputs cols={4}>
          <NumInput label="Height (feet)" value={s.ft} onChange={(ft) => set({ ft })} unit="ft" min={0} />
          <NumInput label="and inches" value={s.inch} onChange={(inch) => set({ inch })} unit="in" min={0} max={11.99} />
          <NumInput label="Weight (stone)" value={s.st} onChange={(st) => set({ st })} unit="st" min={0} />
          <NumInput label="and pounds" value={s.lb} onChange={(lb) => set({ lb })} unit="lb" min={0} />
        </Inputs>
      )}
      {ok && (
        <>
          <Answer label="Body mass index" value={fmtNum(bmi, { places: 1 })} sub={band} tone={tone as 'good' | 'warn' | 'bad'} copy={fmtNum(bmi, { places: 1 })}>
            <div className="relative mt-3 h-2.5 overflow-hidden rounded-full" aria-hidden="true" data-bar>
              <div className="absolute inset-0 flex">
                {[15, ...cuts, 40].slice(0, -1).map((a, i, arr) => {
                  const b = [15, ...cuts, 40][i + 1];
                  const lab = BANDS[s.scale][i][1];
                  return <div key={a} style={{ width: `${((Math.min(b, 40) - Math.max(a, 15)) / 25) * 100}%`, background: lab === 'Healthy weight' ? 'var(--accent)' : lab === 'Underweight' || lab === 'Overweight' ? 'var(--warn)' : 'var(--danger, #d33)', opacity: lab === 'Healthy weight' ? 0.9 : 0.55 }} className={i < arr.length - 1 ? 'border-r-2 border-[var(--surface)]' : ''} />;
                })}
              </div>
            </div>
            <div className="relative h-3" aria-hidden="true">
              <span className="absolute -top-0.5 h-0 w-0 -translate-x-1/2 border-x-[6px] border-b-[8px] border-x-transparent border-b-[var(--text)]" style={{ left: `${pos * 100}%` }} />
            </div>
          </Answer>
          <Rows
            rows={[
              ['Healthy weight for your height', `${w(lo)} to ${w(hi)}`, 'range'],
              [bmi < 18.5 ? 'To reach a healthy BMI' : bmi > healthyTop ? 'To reach a healthy BMI' : 'Room either side', bmi < 18.5 ? `gain ${w(lo - kg)}` : bmi > healthyTop ? `lose ${w(kg - hi)}` : `${w(kg - lo)} below · ${w(hi - kg)} above`, 'to-go'],
              ['BMI Prime', fmtNum(bmi / (s.scale === 'who' ? 25 : 23), { places: 2 }), 'prime'],
            ]}
          />
          <p className="m-0 text-[12.5px] text-muted">For adults. BMI doesn’t tell muscle from fat; children, pregnancy and athletes need other measures.</p>
        </>
      )}
    </CalcLayout>
  );
}
