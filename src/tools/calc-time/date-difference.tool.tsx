import { useState } from 'react';
import { Answer, CalcLayout, Inputs, Rows, Stats } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { DateIn, useLocale } from '../../ui/calc/time.tsx';
import { addDays, countWorkdays, dateWords, dayNum, diffYmd, readYmd, today, ymdStr } from '../../lib/calc/dates.ts';
import { n, plural, ymdWords } from './common.tsx';

export default function DateDifference() {
  const start = today();
  const [from, setFrom] = useState(ymdStr(start));
  const [to, setTo] = useState(ymdStr({ y: start.y + 1, m: 1, d: 1 }));
  const [withEnd, setWithEnd] = useState(false);
  const locale = useLocale();
  const a = readYmd(from);
  const b0 = readYmd(to);
  const ok = a && b0;
  const later = ok && dayNum(b0) < dayNum(a);
  // Counting the end date adds one day in the direction of travel.
  const b = ok ? (withEnd ? addDays(b0, later ? -1 : 1) : b0) : undefined;
  const days = ok ? dayNum(b!) - dayNum(a) : 0;
  const ad = Math.abs(days);
  const ymd = ok ? diffYmd(a, b!) : undefined;
  const totalMonths = ymd ? ymd.years * 12 + ymd.months : 0;
  const work = ok ? countWorkdays(a, b0, [0, 6], new Set(), true, withEnd).work : 0;
  const text = ymd ? ymdWords(ymd) : '';
  return (
    <CalcLayout
      onReset={() => {
        setFrom(ymdStr(today()));
        setTo(ymdStr({ y: today().y + 1, m: 1, d: 1 }));
        setWithEnd(false);
      }}
      copy={() => `${text} (${plural(ad, 'day')})`}
      panel={<Check label="Count the end date too" checked={withEnd} onChange={setWithEnd} hint="Adds one day, the way hotel nights and leave days differ." />}
    >
      <Inputs cols={2}>
        <DateIn label="From" value={from} onChange={setFrom} error={from && !a ? 'Pick a real date' : undefined} />
        <DateIn label="To" value={to} onChange={setTo} error={to && !b0 ? 'Pick a real date' : undefined} />
      </Inputs>
      {ok && ymd && (
        <>
          <Answer label={later ? 'To is before From, by' : 'Between them'} value={text} sub={`${dateWords(a, locale)} → ${dateWords(b0, locale)}`} copy={text} />
          <Stats
            items={[
              { label: 'Days', value: n(ad), key: 'days' },
              { label: 'Weeks', value: ad % 7 ? `${n(Math.floor(ad / 7))} w ${ad % 7} d` : `${n(ad / 7)} w`, key: 'weeks' },
              { label: 'Months', value: ymd.days ? `${n(totalMonths)} m ${ymd.days} d` : `${n(totalMonths)} m`, key: 'months' },
              { label: 'Weekdays (Mon–Fri)', value: n(Math.abs(work)), key: 'work' },
            ]}
          />
          <Rows
            rows={[
              ['Hours', n(ad * 24), 'hours'],
              ['Minutes', n(ad * 1440), 'minutes'],
              ['Seconds', n(ad * 86400), 'seconds'],
              ['As years', `${n(Number((ad / 365.2425).toFixed(4)))} years`, 'years'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
