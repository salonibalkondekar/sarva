import { useEffect } from 'react';
import { CalcLayout, NumInput, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { today, ymdStr } from '../../lib/calc/dates.ts';
import { Btn, chime, Controls, Face, notify, Progress, timeText, unlockSound, useKeys, useTick, useTitle } from './timer-kit.tsx';

type Phase = 'work' | 'short' | 'long';
interface S {
  work: number;
  short: number;
  long: number;
  every: number;
  auto: boolean;
  sound: boolean;
  desk: boolean;
  phase: Phase;
  /** Focus sessions finished in this cycle (for the long break). */
  round: number;
  endAt: number | null;
  left: number | null;
  task: string;
  day: string;
  done: number;
  focusMin: number;
}

const NAME: Record<Phase, string> = { work: 'Focus', short: 'Short break', long: 'Long break' };

export default function PomodoroTimer() {
  const [s, set, reset] = useSaved<S>('pomodoro', { work: 25, short: 5, long: 15, every: 4, auto: false, sound: true, desk: false, phase: 'work', round: 0, endAt: null, left: null, task: '', day: '', done: 0, focusMin: 0 });
  const running = s.endAt !== null;
  const now = useTick(running, 200);
  const mins = (p: Phase) => {
    const v = p === 'work' ? s.work : p === 'short' ? s.short : s.long;
    return Number.isFinite(v) && v > 0 ? v : p === 'work' ? 25 : p === 'short' ? 5 : 15;
  };
  const full = mins(s.phase) * 60_000;
  const remaining = s.endAt !== null ? s.endAt - now : (s.left ?? full);
  const todayStr = ymdStr(today());
  const doneToday = s.day === todayStr ? s.done : 0;
  const every = Number.isFinite(s.every) && s.every >= 1 ? Math.round(s.every) : 4;

  // When a phase ends: chime, count it, and line up the next one.
  useEffect(() => {
    if (s.endAt === null || now < s.endAt) return;
    const fresh = now - s.endAt < 10_000;
    const wasWork = s.phase === 'work';
    const round = wasWork ? s.round + 1 : s.phase === 'long' ? 0 : s.round;
    const next: Phase = wasWork ? (round >= every ? 'long' : 'short') : 'work';
    if (fresh) {
      if (s.sound) chime(wasWork ? 3 : 2, wasWork ? 880 : 660);
      if (s.desk) notify(wasWork ? 'Time for a break' : 'Back to focus', wasWork ? `${NAME[next]}: ${mins(next)} minutes` : s.task || `${mins('work')} minutes of focus`);
    }
    const counted = wasWork ? { day: todayStr, done: doneToday + 1, focusMin: (s.day === todayStr ? s.focusMin : 0) + mins('work') } : {};
    set({ ...counted, phase: next, round, endAt: s.auto && fresh ? s.endAt + mins(next) * 60_000 : null, left: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, s.endAt]);

  const startPause = () => {
    unlockSound();
    if (running) set({ endAt: null, left: Math.max(0, s.endAt! - Date.now()) });
    else set({ endAt: Date.now() + (s.left ?? full), left: null });
  };
  const skip = () => {
    const wasWork = s.phase === 'work';
    const round = wasWork ? s.round + 1 : s.phase === 'long' ? 0 : s.round;
    set({ phase: wasWork ? (round >= every ? 'long' : 'short') : 'work', round, endAt: null, left: null });
  };
  const restart = () => set({ endAt: null, left: null });
  const pick = (phase: Phase) => set({ phase, endAt: null, left: null });
  useKeys({ Space: startPause, s: skip, r: restart });
  useTitle(running || s.left !== null ? `${timeText(remaining, { up: true })} ${s.phase === 'work' ? 'focus' : 'break'}` : null);

  return (
    <CalcLayout
      onReset={reset}
      copy={() => `${doneToday} focus ${doneToday === 1 ? 'session' : 'sessions'} today`}
      copyLabel="Copy today"
      panel={
        <>
          <div className="grid grid-cols-3 gap-2">
            <NumInput label="Focus" value={s.work} onChange={(work) => set({ work })} unit="min" min={1} max={180} />
            <NumInput label="Short" value={s.short} onChange={(short) => set({ short })} unit="min" min={1} max={60} />
            <NumInput label="Long" value={s.long} onChange={(long) => set({ long })} unit="min" min={1} max={120} />
          </div>
          <NumInput label="Long break after" value={s.every} onChange={(e) => set({ every: e })} unit="focus sessions" integer min={1} max={12} />
          <Check label="Start the next one by itself" checked={s.auto} onChange={(auto) => set({ auto })} />
          <Check label="Play a sound" checked={s.sound} onChange={(sound) => set({ sound })} />
          <Check
            label="Desktop notification"
            checked={s.desk}
            onChange={async (desk) => {
              if (desk && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
              set({ desk: desk && 'Notification' in window && Notification.permission === 'granted' });
            }}
          />
          <p className="m-0 text-[12.5px] text-muted">Space starts and pauses · S skips · R restarts</p>
        </>
      }
    >
      <Segmented label="Session" hideLabel name="pomo-phase" value={s.phase} onChange={pick} options={[{ value: 'work', label: 'Focus' }, { value: 'short', label: 'Short break' }, { value: 'long', label: 'Long break' }]} />
      <Face label={s.task.trim() && s.phase === 'work' ? s.task.trim() : NAME[s.phase]} sub={`${s.phase === 'work' ? `Session ${s.round + 1} of ${every}` : 'Then back to focus'}${running ? ` · ends ${new Date(s.endAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`}>
        {timeText(Math.max(0, remaining), { up: true })}
      </Face>
      <Progress value={1 - Math.max(0, remaining) / full} />
      <Controls>
        <Btn primary onClick={startPause} keyHint="Space">
          {running ? 'Pause' : s.left !== null ? 'Resume' : 'Start'}
        </Btn>
        <Btn onClick={restart} disabled={!running && s.left === null} keyHint="R">
          Restart
        </Btn>
        <Btn onClick={skip} keyHint="S">
          Skip
        </Btn>
      </Controls>
      <div className="flex items-center justify-center gap-1.5" aria-label={`${s.round} of ${every} focus sessions done this cycle`} data-dots>
        {Array.from({ length: every }, (_, i) => (
          <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < s.round ? 'bg-accent' : 'border border-line-strong'}`} />
        ))}
      </div>
      <section className="card flex flex-wrap items-end gap-3 p-3.5">
        <div className="min-w-[12rem] flex-1">
          <TextIn label="Working on" value={s.task} onChange={(task) => set({ task })} placeholder="What’s this session for?" />
        </div>
        <div className="pb-1 text-[14px] text-ink2" data-today>
          Today: <strong className="text-ink">{doneToday}</strong> {doneToday === 1 ? 'session' : 'sessions'} · {s.day === todayStr ? s.focusMin : 0} min of focus
        </div>
      </section>
    </CalcLayout>
  );
}
