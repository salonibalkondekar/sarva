import { useState } from 'react';
import { Answer, CalcLayout, Inputs, Rows, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { DateIn, TimeIn, useLocale, useNow } from '../../ui/calc/time.tsx';
import { addDays, dateWords, fromZoned, localZone, readYmd, relative, spell, today, ymdStr } from '../../lib/calc/dates.ts';
import { readClock } from './common.tsx';

interface S {
  numeric: 'auto' | 'always';
  style: 'long' | 'short' | 'narrow';
}

const LANGS = ['en', 'hi', 'mr', 'ta', 'bn', 'es', 'fr', 'de', 'pt', 'ar', 'ja', 'zh'];

function toMs(date: string, time: string): number | undefined {
  const d = readYmd(date);
  const t = readClock(time || '00:00');
  if (!d || t === undefined) return undefined;
  return fromZoned({ ...d, h: Math.floor(t / 3600), mi: Math.floor((t % 3600) / 60), s: t % 60 }, localZone()).ms;
}

export default function RelativeTime() {
  const [s, set, reset] = useSaved<S>('reltime', { numeric: 'auto', style: 'long' });
  const [date, setDate] = useState(ymdStr(addDays(today(), 3)));
  const [time, setTime] = useState('09:00');
  const [against, setAgainst] = useState<'now' | 'other'>('now');
  const [date2, setDate2] = useState(ymdStr(today()));
  const [time2, setTime2] = useState('09:00');
  const live = useNow(1000);
  const locale = useLocale();
  const ms = toMs(date, time);
  const base = against === 'now' ? live : toMs(date2, time2);
  const ok = ms !== undefined && base !== undefined;
  const phrase = ok ? relative(ms, base, 'en', s.numeric, s.style) : '';
  const diff = ok ? (ms - base) / 1000 : 0;
  const names = (() => {
    try {
      return new Intl.DisplayNames([locale ?? 'en'], { type: 'language' });
    } catch {
      return undefined;
    }
  })();
  const code = ok ? jsCode(ms - base, s.numeric, s.style) : '';
  return (
    <CalcLayout
      onReset={() => {
        reset();
        setDate(ymdStr(addDays(today(), 3)));
        setTime('09:00');
        setAgainst('now');
      }}
      copy={() => phrase}
      panel={
        <>
          <Segmented label="Wording" name="rt-num" value={s.numeric} onChange={(numeric) => set({ numeric })} options={[{ value: 'auto', label: 'Yesterday' }, { value: 'always', label: '1 day ago' }]} />
          <Segmented label="Length" name="rt-style" value={s.style} onChange={(style) => set({ style })} options={[{ value: 'long', label: 'Long' }, { value: 'short', label: 'Short' }, { value: 'narrow', label: 'Narrow' }]} />
        </>
      }
    >
      <Inputs cols={2}>
        <DateIn label="Date" value={date} onChange={setDate} error={date && !readYmd(date) ? 'Pick a real date' : undefined} />
        <TimeIn label="Time" value={time} onChange={setTime} now />
      </Inputs>
      <Segmented label="Compared with" name="rt-against" value={against} onChange={setAgainst} options={[{ value: 'now', label: 'Now (live)' }, { value: 'other', label: 'Another date' }]} />
      {against === 'other' && (
        <Inputs cols={2}>
          <DateIn label="Other date" value={date2} onChange={setDate2} />
          <TimeIn label="Other time" value={time2} onChange={setTime2} />
        </Inputs>
      )}
      {ok && (
        <>
          <Answer label={dateWords(readYmd(date)!, locale)} value={phrase} sub={diff === 0 ? 'The same moment' : `${spell(Math.abs(diff))} ${diff > 0 ? 'from' : 'before'} ${against === 'now' ? 'now' : 'the other date'}`} copy={phrase} />
          <Rows title="In other languages" rows={LANGS.map((l) => [names?.of(l) ?? l, relative(ms, base, l, s.numeric, s.style), `lang-${l}`])} />
          <Rows rows={[['In JavaScript', <code key="c" className="text-[12.5px]">{code}</code>, 'code']]} />
        </>
      )}
    </CalcLayout>
  );
}

function jsCode(diffMs: number, numeric: string, style: string): string {
  const a = Math.abs(diffMs) / 1000;
  const unit = a < 45 ? 'second' : a < 2700 ? 'minute' : a < 79200 ? 'hour' : a < 7 * 86400 ? 'day' : a < 26 * 86400 ? 'week' : a < 320 * 86400 ? 'month' : 'year';
  const size: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629746, year: 31556952 };
  const v = Math.round(diffMs / 1000 / size[unit]);
  const opts = [numeric === 'auto' ? "numeric: 'auto'" : '', style !== 'long' ? `style: '${style}'` : ''].filter(Boolean).join(', ');
  return `new Intl.RelativeTimeFormat('en'${opts ? `, { ${opts} }` : ''}).format(${v}, '${unit}')`;
}
