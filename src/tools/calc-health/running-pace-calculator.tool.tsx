import { Answer, CalcLayout, Inputs, NumInput, Rows, Schedule, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

type Find = 'pace' | 'time' | 'distance';
interface S {
  find: Find;
  unit: 'km' | 'mi';
  dist: number;
  time: string;
  pace: string;
}

const KM_PER_MI = 1.609344;
export const RACES: [string, number][] = [['5K', 5], ['10K', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]];

/** "25:30" (min:sec), "1:52:10" (h:min:sec) or plain minutes → seconds. */
export function readRunTime(t: string): number | undefined {
  const s = t.trim();
  if (!s) return undefined;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) * 60;
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (!m) return undefined;
  const [h, mi, se] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if ((m[1] !== undefined && mi >= 60) || se >= 60) return undefined;
  return h * 3600 + mi * 60 + se;
}

export function hms(sec: number): string {
  const r = Math.round(sec);
  const h = Math.floor(r / 3600);
  const m = Math.floor((r % 3600) / 60);
  const s = r % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

export default function RunningPaceCalculator() {
  const [s, set, reset] = useSaved<S>('pace', { find: 'pace', unit: 'km', dist: 10, time: '55:00', pace: '5:30' });
  const time = readRunTime(s.time);
  const pace = readRunTime(s.pace);
  let dist = s.dist;
  let total = time;
  let per = pace;
  if (s.find === 'pace' && time && dist > 0) per = time / dist;
  if (s.find === 'time' && pace && dist > 0) total = pace * dist;
  if (s.find === 'distance' && time && pace) dist = time / pace;
  const ok = !!total && !!per && dist > 0 && (s.find !== 'pace' || !!time) && (s.find !== 'time' || !!pace) && (s.find !== 'distance' || (!!time && !!pace));
  const sec = s.find === 'time' ? per! * dist : (total ?? 0);
  const u = s.unit;
  const other = u === 'km' ? 'mi' : 'km';
  const perOther = per ? (u === 'km' ? per * KM_PER_MI : per / KM_PER_MI) : 0;
  const speed = per ? 3600 / per : 0;
  const distKm = u === 'km' ? dist : dist * KM_PER_MI;
  const answer = s.find === 'pace' ? `${hms(per!)} /${u}` : s.find === 'time' ? hms(sec) : `${fmtNum(dist, { places: 2 })} ${u}`;
  const splits = ok ? Array.from({ length: Math.min(200, Math.ceil(dist)) }, (_, i) => Math.min(i + 1, dist)) : [];
  return (
    <CalcLayout onReset={reset} copy={() => (ok ? answer : '')} panel={<Segmented label="Distance in" name="pace-unit" value={s.unit} onChange={(unit) => set({ unit, dist: Number((unit === 'km' ? s.dist * KM_PER_MI : s.dist / KM_PER_MI).toFixed(3)) })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'miles' }]} />}>
      <Segmented label="Work out" hideLabel name="pace-find" value={s.find} onChange={(find) => set({ find })} options={[{ value: 'pace', label: 'Pace' }, { value: 'time', label: 'Finish time' }, { value: 'distance', label: 'Distance' }]} />
      <Inputs cols={2}>
        {s.find !== 'distance' && <NumInput label="Distance" value={s.dist} onChange={(d) => set({ dist: d })} unit={u} min={0} />}
        {s.find !== 'time' && <TextIn label="Time" value={s.time} onChange={(t) => set({ time: t })} mono error={s.time.trim() && !time ? 'Try 55:00 or 1:52:30' : undefined} hint="mm:ss or h:mm:ss" />}
        {s.find !== 'pace' && <TextIn label={`Pace per ${u}`} value={s.pace} onChange={(p) => set({ pace: p })} mono error={s.pace.trim() && !pace ? 'Try 5:30' : undefined} hint="min:sec" />}
      </Inputs>
      {s.find !== 'distance' && (
        <div className="flex flex-wrap gap-1.5" data-races>
          {RACES.map(([name, km]) => (
            <button key={name} type="button" className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink" onClick={() => set({ dist: Number((u === 'km' ? km : km / KM_PER_MI).toFixed(4)) })}>
              {name}
            </button>
          ))}
        </div>
      )}
      {ok && (
        <>
          <Answer label={s.find === 'pace' ? 'Pace' : s.find === 'time' ? 'Finish time' : 'Distance'} value={answer} sub={`${hms(perOther)} /${other} · ${fmtNum(speed, { places: 2 })} ${u}/h · ${fmtNum(u === 'km' ? speed / KM_PER_MI : speed * KM_PER_MI, { places: 2 })} ${other}/h`} copy={answer} />
          <Rows
            title="Same effort at other races (estimate)"
            rows={RACES.map(([name, km]) => [name, hms(sec * (km / distKm) ** 1.06), `race-${name}`])}
          />
          {dist > 1 && dist <= 200 && (
            <Schedule
              title="Splits at even pace"
              name="splits"
              head={[u === 'km' ? 'Km' : 'Mile', 'Time']}
              rows={splits.map((d) => [Number.isInteger(d) ? String(d) : fmtNum(d, { places: 2 }), hms(per! * d)])}
              csv={() => splits.map((d) => [d, Math.round(per! * d)])}
              csvHead={[u === 'km' ? 'Km' : 'Mile', 'Seconds']}
            />
          )}
        </>
      )}
    </CalcLayout>
  );
}
