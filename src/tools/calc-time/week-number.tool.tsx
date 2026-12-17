import { useState } from 'react';
import { Answer, CalcLayout, Inputs, NumInput, Rows, Schedule, Stats } from '../../ui/calc/kit.tsx';
import { DateIn, useLocale } from '../../ui/calc/time.tsx';
import { addDays, dateWords, dayOfYear, isLeap, isoWeek, isoWeekStart, quarter, readYmd, shortDate, sundayWeek, today, weeksInYear, ymdStr } from '../../lib/calc/dates.ts';

export default function WeekNumber() {
  const [date, setDate] = useState(ymdStr(today()));
  const [year, setYear] = useState(today().y);
  const [week, setWeek] = useState(isoWeek(today()).week);
  const locale = useLocale();
  const a = readYmd(date);
  const w = a ? isoWeek(a) : undefined;
  const mon = w ? isoWeekStart(w.year, w.week) : undefined;
  const yearOk = Number.isInteger(year) && year >= 1 && year <= 9999;
  const maxWeek = yearOk ? weeksInYear(year) : 53;
  const weekOk = yearOk && Number.isInteger(week) && week >= 1 && week <= maxWeek;
  const fMon = weekOk ? isoWeekStart(year, week) : undefined;
  const range = (m: ReturnType<typeof isoWeekStart>) => `${shortDate(m, locale)} – ${shortDate(addDays(m, 6), locale)}`;
  const listYear = yearOk ? year : today().y;
  const weeks = Array.from({ length: weeksInYear(listYear) }, (_, i) => {
    const m = isoWeekStart(listYear, i + 1);
    return { week: i + 1, mon: m, sun: addDays(m, 6) };
  });
  return (
    <CalcLayout
      onReset={() => {
        setDate(ymdStr(today()));
        setYear(today().y);
        setWeek(isoWeek(today()).week);
      }}
      copy={() => (w ? `${w.year}-W${String(w.week).padStart(2, '0')}` : '')}
      copyLabel="Copy week"
    >
      <Inputs cols={1}>
        <DateIn label="Date" value={date} onChange={setDate} error={date && !a ? 'Pick a real date' : undefined} />
      </Inputs>
      {a && w && mon && (
        <>
          <Answer label={dateWords(a, locale)} value={`Week ${w.week}`} sub={`${w.year}-W${String(w.week).padStart(2, '0')}-${w.day} · Monday to Sunday: ${range(mon)}${w.year !== a.y ? ` · counts as ${w.year}’s week` : ''}`} />
          <Stats
            items={[
              { label: 'ISO week (Mon start)', value: String(w.week), key: 'iso' },
              { label: 'US week (Sun start)', value: String(sundayWeek(a)), key: 'us' },
              { label: 'Day of the year', value: `${dayOfYear(a)} of ${isLeap(a.y) ? 366 : 365}`, key: 'doy' },
              { label: 'Quarter', value: `Q${quarter(a)}`, key: 'q' },
            ]}
          />
        </>
      )}
      <Inputs cols={2}>
        <NumInput label="Find week: year" value={year} onChange={setYear} integer min={1} max={9999} />
        <NumInput label="Week number" value={week} onChange={setWeek} integer min={1} max={maxWeek} hint={yearOk ? `${year} has ${maxWeek} weeks` : undefined} />
      </Inputs>
      {fMon && <Rows rows={[[`Week ${week} of ${year}`, range(fMon), 'find']]} />}
      <Schedule
        title={`Weeks of ${listYear}`}
        name={`weeks-${listYear}`}
        head={['Week', 'Monday', 'Sunday']}
        rows={weeks.map((r) => [String(r.week), shortDate(r.mon, locale), shortDate(r.sun, locale)])}
        csvHead={['Week', 'Monday', 'Sunday']}
        csv={() => weeks.map((r) => [r.week, ymdStr(r.mon), ymdStr(r.sun)])}
      />
    </CalcLayout>
  );
}
