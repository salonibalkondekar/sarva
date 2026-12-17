import { useState } from 'react';
import { Answer, CalcLayout, Inputs, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { DateIn, useLocale } from '../../ui/calc/time.tsx';
import { addDays, addMonths, dateWords, dayNum, diffYmd, readYmd, today, WEEKDAYS, weekday, ymdStr } from '../../lib/calc/dates.ts';
import { Note, n, plural, ymdWords } from './common.tsx';

export default function AgeCalculator() {
  const [s, set, reset] = useSaved<{ born: string }>('age', { born: '1995-08-15' });
  const [on, setOn] = useState(ymdStr(today()));
  const locale = useLocale();
  const b = readYmd(s.born);
  const t = readYmd(on);
  const ok = b && t && dayNum(t) >= dayNum(b);
  const age = ok ? diffYmd(b, t) : undefined;
  const days = ok ? dayNum(t) - dayNum(b) : 0;
  const totalMonths = age ? age.years * 12 + age.months : 0;
  // Next birthday: the clamped anniversary (29 Feb → 28 Feb in other years).
  let next = ok ? addMonths(b, (age!.years + 1) * 12) : undefined;
  if (ok && age!.months === 0 && age!.days === 0) next = t;
  const nextIn = next && t ? dayNum(next) - dayNum(t) : 0;
  const turning = ok ? (nextIn === 0 ? age!.years : age!.years + 1) : 0;
  const leapling = b && b.m === 2 && b.d === 29;
  const mile = (dd: number) => (b ? addDays(b, dd) : undefined);
  const milestone = (label: string, when: ReturnType<typeof mile>, key: string): [string, string, string] => {
    const d = when && t ? dayNum(when) - dayNum(t) : 0;
    return [label, when ? `${dateWords(when, locale)} (${d === 0 ? 'today' : d > 0 ? `in ${plural(d, 'day')}` : `${plural(-d, 'day')} ago`})` : '—', key];
  };
  return (
    <CalcLayout
      onReset={() => {
        reset();
        setOn(ymdStr(today()));
      }}
      copy={() => (age ? ymdWords(age) : '')}
    >
      <Inputs cols={2}>
        <DateIn label="Date of birth" value={s.born} onChange={(born) => set({ born })} today={false} error={s.born && !b ? 'Pick a real date' : undefined} />
        <DateIn label="Age on" value={on} onChange={setOn} error={b && t && dayNum(t) < dayNum(b) ? 'This is before the birth date' : undefined} />
      </Inputs>
      {ok && age && next && (
        <>
          <Answer label="Age" value={ymdWords(age)} sub={`Born on a ${WEEKDAYS[weekday(b)]}, ${dateWords(b, locale, false)}`} copy={ymdWords(age)} />
          <Stats
            items={[
              { label: 'Next birthday', value: nextIn === 0 ? 'Today!' : `in ${plural(nextIn, 'day')}`, sub: `Turns ${turning} on a ${WEEKDAYS[weekday(next)]}`, key: 'next' },
              { label: 'Months', value: n(totalMonths), key: 'months' },
              { label: 'Weeks', value: n(Math.floor(days / 7)), key: 'weeks' },
              { label: 'Days', value: n(days), key: 'days' },
            ]}
          />
          {leapling && <Note>Born on 29 February: in other years this counts the birthday on 28 February.</Note>}
          <Rows
            title="Milestones"
            rows={[
              ['Hours lived (about)', n(days * 24), 'hours'],
              milestone('10,000 days old', mile(10000), 'd10k'),
              milestone('20,000 days old', mile(20000), 'd20k'),
              milestone('1 billion seconds', mile(Math.floor(1e9 / 86400)), 'gsec'),
              milestone('Next half birthday', dayNum(addMonths(next, -6)) > dayNum(t) ? addMonths(next, -6) : addMonths(next, 6), 'half'),
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
