import { useState } from 'react';
import { Answer, CalcLayout, Inputs, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { DateIn, TimeIn } from '../../ui/calc/time.tsx';
import { addDays, clock, diffYmd, fromZoned, isoDuration, localZone, offsetMin, readDuration, readYmd, spell, today, ymdStr } from '../../lib/calc/dates.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { CopyRows, Note, readClock, ymdWords } from './common.tsx';

interface S {
  mode: 'between' | 'convert';
  text: string;
  plain: 'h' | 'm' | 's';
}

const num = (v: number, sig = 10) => fmtNum(v, { sig });

function at(date: string, time: string) {
  const d = readYmd(date);
  const t = readClock(time || '00:00');
  if (!d || t === undefined) return undefined;
  return { d, ms: fromZoned({ ...d, h: Math.floor(t / 3600), mi: Math.floor((t % 3600) / 60), s: t % 60 }, localZone()).ms };
}

export default function DurationCalculator() {
  const [s, set, reset] = useSaved<S>('duration', { mode: 'between', text: '100000 s', plain: 's' });
  const [d1, setD1] = useState(ymdStr(today()));
  const [t1, setT1] = useState('09:00');
  const [d2, setD2] = useState(ymdStr(addDays(today(), 2)));
  const [t2, setT2] = useState('17:30');

  let sec: number | undefined;
  let extra = null;
  if (s.mode === 'between') {
    const a = at(d1, t1);
    const b = at(d2, t2);
    if (a && b) {
      sec = (b.ms - a.ms) / 1000;
      const zone = localZone();
      const dst = offsetMin(zone, b.ms) - offsetMin(zone, a.ms);
      const cal = diffYmd(a.d, b.d);
      extra = (
        <>
          {dst !== 0 && <Note>The clocks change in between, so this is {Math.abs(dst)} minutes {dst > 0 ? 'shorter' : 'longer'} than the clock times suggest.</Note>}
          {Math.abs(sec) >= 86400 * 28 && <CopyRows rows={[['On the calendar', ymdWords(cal), 'calendar']]} />}
        </>
      );
    }
  } else {
    sec = readDuration(s.text, s.plain);
  }
  const ok = sec !== undefined && Number.isFinite(sec);
  const a = Math.abs(sec ?? 0);
  return (
    <CalcLayout
      onReset={() => {
        reset();
        setD1(ymdStr(today()));
        setT1('09:00');
        setD2(ymdStr(addDays(today(), 2)));
        setT2('17:30');
      }}
      copy={() => (ok ? spell(sec!) : '')}
      panel={s.mode === 'convert' ? <Segmented label="Plain numbers are" name="dur-plain" value={s.plain} onChange={(plain) => set({ plain })} options={[{ value: 's', label: 'Seconds' }, { value: 'm', label: 'Minutes' }, { value: 'h', label: 'Hours' }]} /> : undefined}
    >
      <Segmented label="Do" hideLabel name="dur-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'between', label: 'Between two moments' }, { value: 'convert', label: 'Convert a duration' }]} />
      {s.mode === 'between' ? (
        <Inputs cols={4}>
          <DateIn label="Start date" value={d1} onChange={setD1} />
          <TimeIn label="Start time" value={t1} onChange={setT1} now />
          <DateIn label="End date" value={d2} onChange={setD2} />
          <TimeIn label="End time" value={t2} onChange={setT2} now />
        </Inputs>
      ) : (
        <Inputs cols={1}>
          <TextIn label="Duration" value={s.text} onChange={(text) => set({ text })} big mono error={s.text.trim() && sec === undefined ? 'Try 100000 s, 2d 4h, 1:30:00 or PT36H' : undefined} hint="2d 4h 30m · 1:30:00 · 1.5 hours · PT36H" />
        </Inputs>
      )}
      {ok && (
        <>
          <Answer label={sec! < 0 ? 'Duration (end is before start)' : 'Duration'} value={spell(sec!)} sub={clock(sec!, a % 60 !== 0 || a < 60)} copy={spell(sec!)} />
          <Stats
            items={[
              { label: 'Days', value: num(a / 86400, 6), key: 'days' },
              { label: 'Hours', value: num(a / 3600), key: 'hours' },
              { label: 'Minutes', value: num(a / 60), key: 'minutes' },
              { label: 'Seconds', value: num(a, 15), key: 'seconds' },
            ]}
          />
          {extra}
          <CopyRows
            rows={[
              ['ISO 8601 duration', isoDuration(sec!), 'iso'],
              ['Clock form', clock(sec!), 'clock'],
              ['Short form', spell(sec!, true), 'short'],
              ['With weeks', spell(sec!, false, true), 'weeks'],
              ['Milliseconds', fmtNum(Math.round(a * 1000)), 'ms'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
