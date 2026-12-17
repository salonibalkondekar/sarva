import { Answer, CalcLayout, Inputs, NumInput, PickGrid, Rows, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

interface S {
  sex: 'f' | 'm';
  age: number;
  units: 'metric' | 'imperial';
  cm: number;
  kg: number;
  ft: number;
  inch: number;
  lb: number;
  activity: string;
  fat: number;
}

export const ACTIVITY: [string, string, number][] = [
  ['rest', 'Little or no exercise', 1.2],
  ['light', 'Light: 1–3 days a week', 1.375],
  ['moderate', 'Moderate: 3–5 days a week', 1.55],
  ['hard', 'Hard: 6–7 days a week', 1.725],
  ['athlete', 'Very hard or a physical job', 1.9],
];

/** Mifflin–St Jeor resting energy, kcal a day. */
export const mifflin = (sex: 'f' | 'm', kg: number, cm: number, age: number) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'm' ? 5 : -161);

export default function CalorieCalculator() {
  const [s, set, reset] = useSaved<S>('calories', { sex: 'f', age: 30, units: 'metric', cm: 163, kg: 60, ft: 5, inch: 4, lb: 132, activity: 'light', fat: NaN });
  const cm = s.units === 'metric' ? s.cm : ((s.ft || 0) * 12 + (s.inch || 0)) * 2.54;
  const kg = s.units === 'metric' ? s.kg : s.lb * 0.45359237;
  const ok = cm > 50 && cm < 280 && kg > 20 && kg < 500 && s.age >= 15 && s.age <= 100;
  const useFat = Number.isFinite(s.fat) && s.fat > 2 && s.fat < 70;
  const bmr = !ok ? NaN : useFat ? 370 + 21.6 * kg * (1 - s.fat / 100) : mifflin(s.sex, kg, cm, s.age);
  const factor = ACTIVITY.find(([k]) => k === s.activity)?.[2] ?? 1.375;
  const tdee = bmr * factor;
  const floor = s.sex === 'f' ? 1200 : 1500;
  const r10 = (v: number) => Math.round(v / 10) * 10;
  const perWeek = s.units === 'metric' ? ['0.25 kg', '0.5 kg', '1 kg'] : ['½ lb', '1 lb', '2 lb'];
  const steps = s.units === 'metric' ? [275, 550, 1100] : [250, 500, 1000];
  const goal = (label: string, kcal: number, key: string): [string, string, string] => [label, `${fmtNum(r10(kcal))} kcal${kcal < floor ? ' · below a safe minimum without medical advice' : ''}`, key];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (ok ? `${fmtNum(r10(tdee))} kcal a day` : '')}
      panel={
        <>
          <Segmented label="Units" name="cal-units" value={s.units} onChange={(units) => set({ units })} options={[{ value: 'metric', label: 'cm and kg' }, { value: 'imperial', label: 'ft and lb' }]} />
          <NumInput label="Body fat (optional)" value={s.fat} onChange={(fat) => set({ fat })} unit="%" min={2} max={70} placeholder="—" hint={useFat ? 'Using the Katch–McArdle formula' : 'If you know it, the estimate gets better'} />
        </>
      }
    >
      <Inputs cols={3}>
        <Segmented label="Sex" name="cal-sex" value={s.sex} onChange={(sex) => set({ sex })} options={[{ value: 'f', label: 'Female' }, { value: 'm', label: 'Male' }]} />
        <NumInput label="Age" value={s.age} onChange={(age) => set({ age })} unit="years" min={15} max={100} integer />
        {s.units === 'metric' ? (
          <>
            <NumInput label="Height" value={s.cm} onChange={(c) => set({ cm: c })} unit="cm" min={0} />
            <NumInput label="Weight" value={s.kg} onChange={(k) => set({ kg: k })} unit="kg" min={0} />
          </>
        ) : (
          <>
            <NumInput label="Height (feet)" value={s.ft} onChange={(ft) => set({ ft })} unit="ft" min={0} />
            <NumInput label="and inches" value={s.inch} onChange={(inch) => set({ inch })} unit="in" min={0} max={11.99} />
            <NumInput label="Weight" value={s.lb} onChange={(lb) => set({ lb })} unit="lb" min={0} />
          </>
        )}
      </Inputs>
      <PickGrid label="How active you are" value={s.activity} onChange={(activity) => set({ activity })} columns={1} options={ACTIVITY.map(([value, label]) => ({ value, label }))} />
      {ok && (
        <>
          <Answer label="To keep your weight" value={`${fmtNum(r10(tdee))} kcal a day`} sub={`At rest your body uses about ${fmtNum(r10(bmr))} kcal; activity adds ${fmtNum(r10(tdee - bmr))}.`} copy={String(r10(tdee))} />
          <Rows
            title="For a goal"
            rows={[
              goal(`Lose ${perWeek[0]} a week`, tdee - steps[0], 'lose1'),
              goal(`Lose ${perWeek[1]} a week`, tdee - steps[1], 'lose2'),
              goal(`Lose ${perWeek[2]} a week`, tdee - steps[2], 'lose3'),
              goal(`Gain ${perWeek[0]} a week`, tdee + steps[0], 'gain1'),
              goal(`Gain ${perWeek[1]} a week`, tdee + steps[1], 'gain2'),
            ]}
          />
          <p className="m-0 text-[12.5px] text-muted">An estimate: real needs differ by 10% or more from person to person.</p>
        </>
      )}
    </CalcLayout>
  );
}
