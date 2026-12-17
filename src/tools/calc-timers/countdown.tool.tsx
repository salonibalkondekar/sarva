import { useEffect, useState } from 'react';
import { CalcLayout, Inputs, NumInput, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon } from '../../ui/fields.tsx';
import { DateIn, TimeIn, useLocale } from '../../ui/calc/time.tsx';
import { dateWords, fromZoned, localZone, readYmd, spell, today } from '../../lib/calc/dates.ts';
import { Btn, chime, Controls, Face, notify, Progress, timeText, unlockSound, useKeys, useTick, useTitle } from './timer-kit.tsx';

interface Ev {
  id: string;
  name: string;
  date: string;
  time: string;
}
interface S {
  mode: 'timer' | 'date';
  dur: number;
  endAt: number | null;
  left: number | null;
  rang: number | null;
  sound: boolean;
  desk: boolean;
  events: Ev[];
  pick: string;
}

const PRESETS = [60, 180, 300, 600, 900, 1500, 1800, 3600];
const presetLabel = (s: number) => (s >= 3600 ? `${s / 3600} h` : `${s / 60} min`);

function evMs(e: Ev): number | undefined {
  const d = readYmd(e.date);
  const t = /^(\d{2}):(\d{2})/.exec(e.time || '00:00');
  if (!d || !t) return undefined;
  return fromZoned({ ...d, h: Number(t[1]), mi: Number(t[2]), s: 0 }, localZone()).ms;
}

function untilText(ms: number): { big: string; days: number } {
  const a = Math.abs(ms);
  const days = Math.floor(a / 86_400_000);
  return { big: `${days ? `${days}d ` : ''}${timeText(a - days * 86_400_000, { hours: true, up: ms > 0 })}`, days };
}

export default function Countdown({ slug = 'countdown-timer' }: { slug?: string }) {
  const y = today().y;
  const [s, set, reset] = useSaved<S>(`countdown:${slug}`, {
    mode: slug === 'countdown' ? 'date' : 'timer',
    dur: 300,
    endAt: null,
    left: null,
    rang: null,
    sound: true,
    desk: false,
    events: [{ id: 'ny', name: 'New Year', date: `${y + 1}-01-01`, time: '00:00' }],
    pick: 'ny',
  });
  const running = s.mode === 'timer' && s.endAt !== null;
  const now = useTick(running || s.mode === 'date', running ? 100 : 250);
  const locale = useLocale();

  // ── Timer ──
  const remaining = s.endAt !== null ? s.endAt - now : (s.left ?? s.dur * 1000);
  const finished = s.endAt !== null && remaining <= 0;
  useEffect(() => {
    if (!finished || s.rang === s.endAt) return;
    // Ring only when the end is fresh (not when coming back to an old timer days later).
    if (now - s.endAt! < 10_000) {
      if (s.sound) chime(4);
      if (s.desk) notify('Time’s up', `Your ${presetLabel(s.dur)} timer has finished.`);
    }
    set({ rang: s.endAt });
  }, [finished, now, s.endAt, s.rang, s.sound, s.desk, s.dur, set]);

  const startPause = () => {
    unlockSound();
    if (finished) return set({ endAt: null, left: null, rang: null });
    if (s.endAt !== null) set({ endAt: null, left: Math.max(0, s.endAt - Date.now()) });
    else if (s.dur > 0 || (s.left ?? 0) > 0) set({ endAt: Date.now() + (s.left ?? s.dur * 1000), left: null, rang: null });
  };
  const stop = () => set({ endAt: null, left: null, rang: null });
  const addMin = () => (s.endAt !== null && !finished ? set({ endAt: s.endAt + 60_000 }) : s.left !== null ? set({ left: s.left + 60_000 }) : set({ dur: s.dur + 60 }));
  const setDur = (sec: number) => set({ dur: Math.max(0, Math.round(sec)), endAt: null, left: null, rang: null });
  const idle = s.endAt === null && s.left === null;
  const h = Math.floor(s.dur / 3600);
  const m = Math.floor((s.dur % 3600) / 60);
  const sec = s.dur % 60;

  // ── To a date ──
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('00:00');
  const ev = s.events.find((e) => e.id === s.pick) ?? s.events[0];
  const evAt = ev ? evMs(ev) : undefined;
  const evLeft = evAt !== undefined ? evAt - now : 0;

  useKeys(s.mode === 'timer' ? { Space: startPause, r: stop } : {});
  useTitle(s.mode === 'timer' && !idle ? (finished ? 'Time’s up' : timeText(remaining, { up: true })) : null);

  const panel =
    s.mode === 'timer' ? (
      <>
        <Check label="Play a sound at the end" checked={s.sound} onChange={(sound) => set({ sound })} />
        <Check
          label="Desktop notification"
          checked={s.desk}
          onChange={async (desk) => {
            if (desk && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
            set({ desk: desk && 'Notification' in window && Notification.permission === 'granted' });
          }}
          hint="Shows when the tab is in the background"
        />
        <p className="m-0 text-[12.5px] text-muted">Space starts and pauses · R resets</p>
      </>
    ) : undefined;

  return (
    <CalcLayout
      onReset={reset}
      panel={panel}
      copy={() => (s.mode === 'timer' ? timeText(remaining, { up: true }) : ev && evAt !== undefined ? `${spell(Math.abs(evLeft) / 1000)} ${evLeft >= 0 ? 'until' : 'since'} ${ev.name}` : '')}
    >
      <Segmented label="Count down" hideLabel name="cd-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'timer', label: 'Timer' }, { value: 'date', label: 'To a date' }]} />
      {s.mode === 'timer' ? (
        <>
          <Face label={finished ? 'Time’s up' : s.endAt !== null ? 'Running' : s.left !== null ? 'Paused' : 'Ready'} done={finished} sub={!idle && !finished ? `Ends at ${new Date(s.endAt ?? Date.now() + remaining).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` : undefined}>
            {timeText(Math.max(0, remaining), { up: true })}
          </Face>
          <Progress value={idle ? 0 : 1 - Math.max(0, remaining) / Math.max(1, s.dur * 1000)} />
          <Controls>
            <Btn primary onClick={startPause} keyHint="Space">
              {finished ? 'Done' : s.endAt !== null ? 'Pause' : s.left !== null ? 'Resume' : 'Start'}
            </Btn>
            <Btn onClick={stop} disabled={idle} keyHint="R">
              Reset
            </Btn>
            <Btn onClick={addMin} label="Add one minute">
              + 1 min
            </Btn>
          </Controls>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(72px, 1fr))' }} data-presets>
            {PRESETS.map((p) => (
              <button key={p} type="button" aria-pressed={idle && s.dur === p} className={`h-9 rounded-lg border text-[13px] font-medium ${idle && s.dur === p ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setDur(p)}>
                {presetLabel(p)}
              </button>
            ))}
          </div>
          <Inputs cols={3}>
            <NumInput label="Hours" value={h} onChange={(v) => Number.isFinite(v) && setDur(v * 3600 + m * 60 + sec)} integer min={0} max={99} />
            <NumInput label="Minutes" value={m} onChange={(v) => Number.isFinite(v) && setDur(h * 3600 + v * 60 + sec)} integer min={0} max={59} />
            <NumInput label="Seconds" value={sec} onChange={(v) => Number.isFinite(v) && setDur(h * 3600 + m * 60 + v)} integer min={0} max={59} />
          </Inputs>
        </>
      ) : (
        <>
          {ev && evAt !== undefined && (
            <Face label={evLeft >= 0 ? `Until ${ev.name}` : `Since ${ev.name}`} sub={dateWords(readYmd(ev.date)!, locale) + (ev.time && ev.time !== '00:00' ? `, ${ev.time}` : '')} done={evLeft <= 0 && evLeft > -86_400_000}>
              {untilText(evLeft).big}
            </Face>
          )}
          {ev && evAt !== undefined && (
            <section className="grid grid-cols-4 gap-2 text-center" data-units>
              {[
                ['Days', Math.floor(Math.abs(evLeft) / 86_400_000)],
                ['Hours', Math.floor(Math.abs(evLeft) / 3_600_000)],
                ['Minutes', Math.floor(Math.abs(evLeft) / 60_000)],
                ['Seconds', Math.floor(Math.abs(evLeft) / 1000)],
              ].map(([k, v]) => (
                <div key={k} className="card min-w-0 p-2.5" data-unit={k}>
                  <div className="text-[12px] text-ink2">{k} in all</div>
                  <div className="truncate text-[15px] font-semibold tabular-nums">{(v as number).toLocaleString(locale)}</div>
                </div>
              ))}
            </section>
          )}
          <section className="card divide-y divide-line overflow-hidden" data-events>
            {s.events.map((e) => {
              const at = evMs(e);
              const l = at !== undefined ? at - now : 0;
              return (
                <div key={e.id} className={`flex items-center gap-2 px-3.5 py-2 ${e.id === ev?.id ? 'bg-accent-soft/40' : ''}`} data-event={e.name}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => set({ pick: e.id })} aria-pressed={e.id === ev?.id}>
                    <span className="block truncate text-[14px] font-medium text-ink">{e.name}</span>
                    <span className="block text-[12px] text-muted">{readYmd(e.date) ? dateWords(readYmd(e.date)!, locale, false) : e.date}</span>
                  </button>
                  <span className="text-[13px] text-ink2 tabular-nums">{at === undefined ? '—' : l >= 0 ? `in ${untilText(l).big}` : `${untilText(l).big} ago`}</span>
                  <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${e.name}`} onClick={() => set({ events: s.events.filter((x) => x.id !== e.id) })}>
                    <Icon d="M6 6l12 12M18 6L6 18" size={14} />
                  </button>
                </div>
              );
            })}
            <form
              className="grid items-end gap-2 px-3.5 py-3"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!readYmd(date)) return;
                const id = Math.random().toString(36).slice(2, 8);
                set({ events: [...s.events, { id, name: name.trim() || 'My event', date, time: time || '00:00' }], pick: id });
                setName('');
                setDate('');
              }}
            >
              <TextIn label="Event" value={name} onChange={setName} placeholder="Diwali, launch day…" />
              <DateIn label="Date" value={date} onChange={setDate} />
              <TimeIn label="Time" value={time} onChange={setTime} />
              <button type="submit" className="btn btn-primary h-9" disabled={!readYmd(date)}>
                Add countdown
              </button>
            </form>
          </section>
        </>
      )}
    </CalcLayout>
  );
}
