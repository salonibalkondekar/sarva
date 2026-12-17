import { useState } from 'react';
import { Answer, CalcLayout, Inputs, NumInput, Rows } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { DateIn, useLocale } from '../../ui/calc/time.tsx';
import { addDays, addMonths, dateWords, dayNum, dayOfYear, isoWeek, readYmd, shortDate, today, ymdStr, type Ymd } from '../../lib/calc/dates.ts';
import { Note, plural } from './common.tsx';

const num = (v: number) => (Number.isFinite(v) ? Math.trunc(v) : 0);

export default function AddDays() {
  const [start, setStart] = useState(ymdStr(today()));
  const [dir, setDir] = useState<'add' | 'sub'>('add');
  const [years, setYears] = useState(NaN);
  const [months, setMonths] = useState(NaN);
  const [weeks, setWeeks] = useState(NaN);
  const [days, setDays] = useState(90);
  const locale = useLocale();
  const a = readYmd(start);
  const sign = dir === 'add' ? 1 : -1;
  let out: Ymd | undefined;
  let clamped = false;
  if (a) {
    const m = sign * (num(years) * 12 + num(months));
    const mid = addMonths(a, m);
    clamped = m !== 0 && mid.d !== a.d;
    out = addDays(mid, sign * (num(weeks) * 7 + num(days)));
  }
  const span = a && out ? dayNum(out) - dayNum(a) : 0;
  const quick: [string, number, number][] = [
    ['1 week', 0, 7],
    ['30 days', 0, 30],
    ['90 days', 0, 90],
    ['6 months', 6, 0],
    ['180 days', 0, 180],
    ['1 year', 12, 0],
  ];
  return (
    <CalcLayout
      onReset={() => {
        setStart(ymdStr(today()));
        setDir('add');
        setYears(NaN);
        setMonths(NaN);
        setWeeks(NaN);
        setDays(90);
      }}
      copy={() => (out ? ymdStr(out) : '')}
      copyLabel="Copy date"
    >
      <Inputs cols={2}>
        <DateIn label="Start date" value={start} onChange={setStart} error={start && !a ? 'Pick a real date' : undefined} />
        <Segmented label="Then" name="ad-dir" value={dir} onChange={setDir} options={[{ value: 'add', label: 'Add' }, { value: 'sub', label: 'Subtract' }]} />
      </Inputs>
      <Inputs cols={4}>
        <NumInput label="Years" value={years} onChange={setYears} integer min={0} max={9000} placeholder="0" />
        <NumInput label="Months" value={months} onChange={setMonths} integer min={0} max={100000} placeholder="0" />
        <NumInput label="Weeks" value={weeks} onChange={setWeeks} integer min={0} max={500000} placeholder="0" />
        <NumInput label="Days" value={days} onChange={setDays} integer min={0} max={3000000} placeholder="0" />
      </Inputs>
      {a && out && out.y > 0 && out.y < 10000 && (
        <>
          <Answer label={dir === 'add' ? 'Lands on' : 'Goes back to'} value={dateWords(out, locale)} sub={span === 0 ? 'The same day' : `${plural(Math.abs(span), 'day')} ${span > 0 ? 'later' : 'earlier'}`} copy={ymdStr(out)} />
          {clamped && <Note>The month you land in is shorter than day {a.d}, so the last day of that month is used.</Note>}
          <Rows
            rows={[
              ['Date', ymdStr(out), 'iso'],
              ['ISO week', `Week ${isoWeek(out).week} of ${isoWeek(out).year}`, 'week'],
              ['Day of the year', `${dayOfYear(out)}`, 'doy'],
            ]}
          />
          <Rows
            title={dir === 'add' ? `From ${shortDate(a, locale)}` : `Before ${shortDate(a, locale)}`}
            rows={quick.map(([label, mo, d]) => {
              const r = addDays(addMonths(a, sign * mo), sign * d);
              return [`${dir === 'add' ? '+' : '−'} ${label}`, `${shortDate(r, locale)}`, `q-${label}`] as [string, string, string];
            })}
          />
        </>
      )}
      {a && out && (out.y <= 0 || out.y >= 10000) && <Note tone="warn">That goes beyond the years 1 to 9999.</Note>}
    </CalcLayout>
  );
}
