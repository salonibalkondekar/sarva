import { useEffect, useRef, useState, type ReactNode } from 'react';

let ctx: AudioContext | undefined;

/** Call from a click so the browser lets us play sound later. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* no audio: silent timers still work */
  }
}

/** A soft chime: `times` short notes. Made here, no sound file. */
export function chime(times = 3, pitch = 880) {
  try {
    ctx ??= new AudioContext();
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = i % 2 ? pitch * 1.25 : pitch;
      const t = t0 + i * 0.32;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    }
  } catch {
    /* fine */
  }
}

/** Tell the desktop, if the reader allowed it. */
export function notify(title: string, body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') new Notification(title, { body, silent: true });
  } catch {
    /* fine */
  }
}

/** Re-render every `every` ms while `on`. Uses the real clock, so background tabs stay right. */
export function useTick(on: boolean, every = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), every);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [on, every]);
  return now;
}

/** Show the time in the tab title while running. */
export function useTitle(text: string | null) {
  const orig = useRef<string>('');
  useEffect(() => {
    orig.current ||= document.title;
    return () => {
      document.title = orig.current;
    };
  }, []);
  useEffect(() => {
    if (orig.current) document.title = text ? `${text} · ${orig.current}` : orig.current;
  }, [text]);
}

/** Keyboard shortcuts, ignored while typing in a box. */
export function useKeys(map: Record<string, () => void>) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      const k = e.key === ' ' ? 'Space' : e.key.toLowerCase();
      const f = ref.current[k];
      if (f) {
        // Space on a focused button would click it too.
        if (k === 'Space' && t.tagName === 'BUTTON') return;
        e.preventDefault();
        f();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** 1:05:09, 05:09, or with hundredths 05:09.27. Rounds up for countdowns so 0.4 s left still shows 00:01. */
export function timeText(ms: number, opts: { cs?: boolean; up?: boolean; hours?: boolean } = {}): string {
  const neg = ms < 0;
  let a = Math.abs(ms);
  if (opts.up && !opts.cs) a = Math.ceil(a / 1000) * 1000;
  const cs = Math.floor((a % 1000) / 10);
  const s = Math.floor(a / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const body = h || opts.hours ? `${h}:${p2(m)}:${p2(sec)}` : `${p2(m)}:${p2(sec)}`;
  return `${neg ? '−' : ''}${body}${opts.cs ? `.${p2(cs)}` : ''}`;
}

/** The big clock face. */
export function Face({ children, label, sub, done }: { children: ReactNode; label?: ReactNode; sub?: ReactNode; done?: boolean }) {
  return (
    <section className={`card flex flex-col items-center gap-1 px-4 py-7 text-center ${done ? 'border-accent-strong bg-accent-soft/50' : ''}`} data-face>
      {label && <div className="text-[13px] font-medium text-ink2" data-face-label>{label}</div>}
      <div className="h-display text-[clamp(3rem,11vw,6.5rem)] leading-none font-semibold tracking-tight text-ink tabular-nums" data-clock aria-live="off">
        {children}
      </div>
      {sub && <div className="mt-1 text-[13px] text-ink2" data-face-sub>{sub}</div>}
    </section>
  );
}

/** A thin bar for how much is done. */
export function Progress({ value }: { value: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Controls({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-center gap-2" data-controls>{children}</div>;
}

export function Btn({ children, onClick, primary, label, disabled, keyHint }: { children: ReactNode; onClick: () => void; primary?: boolean; label?: string; disabled?: boolean; keyHint?: string }) {
  return (
    <button type="button" className={`btn ${primary ? 'btn-primary min-w-[8.5rem]' : 'btn-ghost'} h-11 px-5 text-[15px]`} onClick={onClick} aria-label={label} disabled={disabled} title={keyHint ? `Shortcut: ${keyHint}` : undefined}>
      {children}
    </button>
  );
}
