import { useState } from 'react';
import { Answer, CalcLayout, Inputs, NumInput, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { DateIn, useLocale } from '../../ui/calc/time.tsx';
import { addWorkdays, countWorkdays, dateWords, dayNum, readHolidays, readYmd, today, ymdStr } from '../../lib/calc/dates.ts';
import { n, plural } from './common.tsx';

interface S {
  mode: 'count' | 'add';
  off: number[];
  holidays: string;
  withStart: boolean;
  withEnd: boolean;
  hours: number;
}

const DAYS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

export default function WorkingDays() {
  const [s, set, reset] = useSaved<S>('workdays', { mode: 'count', off: [0, 6], holidays: '', withStart: true, withEnd: true, hours: 8 });
  const t0 = today();
  const [from, setFrom] = useState(ymdStr(t0));
  const [to, setTo] = useState(ymdStr({ y: t0.y, m: 12, d: 31 }));
  const [count, setCount] = useState(10);
  const locale = useLocale();
  const hol = readHolidays(s.holidays);
  const a = readYmd(from);
  const b = readYmd(to);
  const allOff = s.off.length >= 7;

  let body;
  let copy = '';
  if (s.mode === 'count') {
    const r = a && b && !allOff ? countWorkdays(a, b, s.off, hol.days, s.withStart, s.withEnd) : undefined;
    copy = r ? plural(r.work, 'working day') : '';
    body = (
      <>
        <Inputs cols={2}>
          <DateIn label="From" value={from} onChange={setFrom} error={from && !a ? 'Pick a real date' : undefined} />
          <DateIn label="To" value={to} onChange={setTo} error={to && !b ? 'Pick a real date' : undefined} />
        </Inputs>
        {r && a && b && (
          <>
            <Answer label={r.sign < 0 ? 'Working days (To is before From)' : 'Working days'} value={n(r.work)} sub={`${dateWords(a, locale)} → ${dateWords(b, locale)}`} copy={String(r.work)} />
            <Stats
              items={[
                { label: 'Calendar days', value: n(r.total), key: 'total' },
                { label: 'Days off (weekends)', value: n(r.weekendDays), key: 'weekend' },
                { label: 'Holidays on work days', value: n(r.holidayDays), key: 'holidays' },
              ]}
            />
            {Number.isFinite(s.hours) && s.hours > 0 && <Rows rows={[[`Working hours at ${n(s.hours)} a day`, `${n(r.work * s.hours)} h`, 'hours']]} />}
          </>
        )}
      </>
    );
  } else {
    const out = a && Number.isInteger(count) ? addWorkdays(a, count, s.off, hol.days) : undefined;
    copy = out ? ymdStr(out) : '';
    body = (
      <>
        <Inputs cols={2}>
          <DateIn label="Start date" value={from} onChange={setFrom} error={from && !a ? 'Pick a real date' : undefined} />
          <NumInput label="Working days to add" value={count} onChange={setCount} integer min={-100000} max={100000} hint="Use a minus number to count back" />
        </Inputs>
        {a && out && (
          <>
            <Answer label={count >= 0 ? `${plural(count, 'working day')} after` : `${plural(-count, 'working day')} before`} value={dateWords(out, locale)} sub={`${plural(Math.abs(dayNum(out) - dayNum(a)), 'calendar day')} ${count >= 0 ? 'later' : 'earlier'} · the start date isn’t counted`} copy={ymdStr(out)} />
            <Rows rows={[['Date', ymdStr(out), 'iso']]} />
          </>
        )}
      </>
    );
  }

  return (
    <CalcLayout
      onReset={() => {
        reset();
        setFrom(ymdStr(today()));
        setTo(ymdStr({ y: today().y, m: 12, d: 31 }));
        setCount(10);
      }}
      copy={() => copy}
      panel={
        <>
          <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Days off each week</legend>
            <div className="grid grid-cols-7 gap-1">
              {DAYS.map(([d, label]) => {
                const on = s.off.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} className={`h-9 rounded-lg border text-[12.5px] font-medium ${on ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2'}`} onClick={() => set({ off: on ? s.off.filter((x) => x !== d) : [...s.off, d] })} data-off={d}>
                    {label}
                  </button>
                );
              })}
            </div>
            {allOff && <span className="mt-1 text-xs text-danger" role="alert">Leave at least one working day.</span>}
          </fieldset>
          <TextIn label="Holidays" area rows={5} value={s.holidays} onChange={(holidays) => set({ holidays })} placeholder={'2026-12-25 Christmas\n26/01/2027'} error={hol.bad.length ? `Can’t read: ${hol.bad.slice(0, 2).join(', ')}` : undefined} hint={hol.days.size ? `${plural(hol.days.size, 'date')} read` : 'One date per line'} />
          {s.mode === 'count' && (
            <>
              <Check label="Count the start date" checked={s.withStart} onChange={(withStart) => set({ withStart })} />
              <Check label="Count the end date" checked={s.withEnd} onChange={(withEnd) => set({ withEnd })} />
              <NumInput label="Hours in a working day" value={s.hours} onChange={(hours) => set({ hours })} min={0} max={24} />
            </>
          )}
        </>
      }
    >
      <Segmented label="Do" hideLabel name="wd-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'count', label: 'Count between dates' }, { value: 'add', label: 'Add working days' }]} />
      {body}
    </CalcLayout>
  );
}
