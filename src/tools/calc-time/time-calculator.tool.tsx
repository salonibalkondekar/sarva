import { Answer, CalcLayout, Inputs, NumInput, Rows, TextIn, useCurrency, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { TimeIn } from '../../ui/calc/time.tsx';
import { clock, readDuration, spell } from '../../lib/calc/dates.ts';
import { fmtNum, money } from '../../lib/calc/format.ts';
import { clockText, readClock } from './common.tsx';

type Mode = 'sum' | 'clock' | 'between';
interface S {
  mode: Mode;
  lines: string;
  plain: 'h' | 'm';
  rate: number;
  start: string;
  dir: 'add' | 'sub';
  amount: string;
  from: string;
  to: string;
  breakMin: number;
  twelve: boolean;
}

const dayWord = (d: number) => (d === 0 ? '' : d === 1 ? 'next day' : d === -1 ? 'day before' : d > 0 ? `${d} days later` : `${-d} days before`);

export default function TimeCalculator() {
  const [s, set, reset] = useSaved<S>('timecalc', { mode: 'sum', lines: '1:45\n2:30\n0:50\n-0:15', plain: 'm', rate: NaN, start: '09:30', dir: 'add', amount: '7h 45m', from: '09:00', to: '17:30', breakMin: 30, twelve: false });
  const [cur] = useCurrency();
  let body;
  let copy = '';

  if (s.mode === 'sum') {
    const items = s.lines.split('\n').map((l) => l.trim()).filter(Boolean);
    const read = items.map((l) => ({ l, v: readDuration(l, s.plain) }));
    const bad = read.filter((r) => r.v === undefined).map((r) => r.l);
    const total = read.reduce((a, r) => a + (r.v ?? 0), 0);
    const hours = total / 3600;
    copy = clock(total, total % 60 !== 0);
    body = (
      <>
        <Inputs cols={2}>
          <TextIn label="Times, one per line" area rows={6} value={s.lines} onChange={(lines) => set({ lines })} mono error={bad.length ? `Can’t read: ${bad.slice(0, 3).join(', ')}` : undefined} placeholder={'1:45\n2h 30m\n-0:15'} hint="1:45 is 1 h 45 min. 2h 30m works too; − takes away." />
          <div className="flex flex-col gap-3">
            <NumInput label="Pay per hour (optional)" money={cur} value={s.rate} onChange={(rate) => set({ rate })} min={0} placeholder="—" />
          </div>
        </Inputs>
        <Answer label={`Total of ${items.length - bad.length} ${items.length - bad.length === 1 ? 'time' : 'times'}`} value={clock(total, total % 60 !== 0)} sub={spell(total)} copy={copy} />
        <Rows
          rows={[
            ['In hours', `${fmtNum(hours, { sig: 8 })} h`, 'hours'],
            ['In minutes', `${fmtNum(total / 60, { sig: 10 })} min`, 'minutes'],
            ['In seconds', `${fmtNum(total)} s`, 'seconds'],
            ...(Math.abs(total) >= 86400 ? ([['In days and hours', spell(total, true), 'days']] as [string, string, string][]) : []),
            ...(Number.isFinite(s.rate) && s.rate > 0 ? ([['Pay', money(hours * s.rate, cur, 2), 'pay']] as [string, string, string][]) : []),
          ]}
        />
      </>
    );
  } else if (s.mode === 'clock') {
    const start = readClock(s.start);
    const amt = readDuration(s.amount, 'm');
    const ok = start !== undefined && amt !== undefined;
    const end = ok ? start + (s.dir === 'add' ? amt : -amt) : 0;
    const days = Math.floor(end / 86400);
    const withSec = ok && (end % 60 !== 0 || start % 60 !== 0);
    copy = ok ? clockText(end, { seconds: withSec, twelve: s.twelve }) : '';
    body = (
      <>
        <Inputs cols={3}>
          <TimeIn label="Start time" value={s.start} onChange={(start) => set({ start })} now />
          <Segmented label="Then" name="tc-dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'add', label: 'Add' }, { value: 'sub', label: 'Take away' }]} />
          <TextIn label="How long" value={s.amount} onChange={(amount) => set({ amount })} error={s.amount.trim() && amt === undefined ? 'Try 2:15, 2h 15m or 135' : undefined} hint="2:15, 2h 15m, or minutes" />
        </Inputs>
        {ok && (
          <Answer label="The clock shows" value={copy} sub={[dayWord(days), s.twelve ? clockText(end, { seconds: withSec }) : clockText(end, { seconds: withSec, twelve: true })].filter(Boolean).join(' · ')} copy={copy}>
            {days !== 0 && <span className="sr-only" data-days>{days}</span>}
          </Answer>
        )}
      </>
    );
  } else {
    const a = readClock(s.from);
    const b = readClock(s.to);
    const ok = a !== undefined && b !== undefined;
    const overnight = ok && b < a;
    const raw = ok ? b - a + (overnight ? 86400 : 0) : 0;
    const br = Number.isFinite(s.breakMin) ? s.breakMin * 60 : 0;
    const total = Math.max(0, raw - br);
    copy = clock(total, false);
    body = (
      <>
        <Inputs cols={3}>
          <TimeIn label="From" value={s.from} onChange={(from) => set({ from })} now />
          <TimeIn label="To" value={s.to} onChange={(to) => set({ to })} now />
          <NumInput label="Break" value={s.breakMin} onChange={(breakMin) => set({ breakMin })} unit="min" min={0} placeholder="0" />
        </Inputs>
        {ok && (
          <>
            <Answer label={br ? 'Time worked, less the break' : 'Time between'} value={clock(total, total % 60 !== 0)} sub={`${spell(total)}${overnight ? ' · runs past midnight' : ''}`} copy={copy} />
            <Rows
              rows={[
                ['In hours', `${fmtNum(total / 3600, { sig: 8 })} h`, 'hours'],
                ['In minutes', `${fmtNum(total / 60)} min`, 'minutes'],
                ...(br ? ([['Before the break', clock(raw, false), 'raw']] as [string, string, string][]) : []),
              ]}
            />
          </>
        )}
      </>
    );
  }

  return (
    <CalcLayout
      onReset={reset}
      copy={() => copy}
      panel={
        s.mode !== 'between' && (
        <>
          {s.mode === 'sum' && <Segmented label="Plain numbers are" name="tc-plain" value={s.plain} onChange={(plain) => set({ plain })} options={[{ value: 'm', label: 'Minutes' }, { value: 'h', label: 'Hours' }]} />}
          {s.mode === 'clock' && <Segmented label="Clock" name="tc-12" value={s.twelve ? '12' : '24'} onChange={(v) => set({ twelve: v === '12' })} options={[{ value: '24', label: '24-hour' }, { value: '12', label: '12-hour' }]} />}
        </>
        )
      }
    >
      <Segmented label="Do" hideLabel name="tc-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'sum', label: 'Add up times' }, { value: 'clock', label: 'Clock ± time' }, { value: 'between', label: 'Between times' }]} />
      {body}
    </CalcLayout>
  );
}
