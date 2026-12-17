import { useState } from 'react';
import { CalcLayout, NumInput, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon } from '../../ui/fields.tsx';
import { useLocale, useNow, ZonePick } from '../../ui/calc/time.tsx';
import { cityOf, DAY, dayNum, fmtGap, fmtOffset, localZone, offsetMin, tidyZone, zoneName, zoneParts } from '../../lib/calc/dates.ts';
import { clockText } from './common.tsx';

interface S {
  zones: string[];
  twelve: boolean;
  seconds: boolean;
  workFrom: number;
  workTo: number;
}

const START = ['Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
const uniq = (z: string[]) => [...new Set(z.map(tidyZone))];

export default function WorldClock() {
  const here = tidyZone(localZone());
  const [s, set, reset] = useSaved<S>('worldclock', { zones: uniq(START).filter((z) => z !== here), twelve: false, seconds: true, workFrom: 9, workTo: 18 });
  const now = useNow(1000);
  const locale = useLocale();
  const [pick, setPick] = useState<number | null>(null);
  const hereOff = offsetMin(here, now);
  const hereP = zoneParts(here, now);
  const all = [here, ...s.zones.filter((z) => z !== here)];
  // The planner: each hour of my day, as a moment.
  const midnight = dayNum(hereP) * DAY - hereOff * 60000;
  const hours = Array.from({ length: 24 }, (_, h) => midnight + h * 3600000);
  const curHour = hereP.h;
  const wf = Number.isFinite(s.workFrom) ? s.workFrom : 9;
  const wt = Number.isFinite(s.workTo) ? s.workTo : 18;
  const working = (h: number) => (wf <= wt ? h >= wf && h < wt : h >= wf || h < wt);
  const col = pick ?? curHour;
  const fmt = (z: string, ms: number, sec = false) => {
    const p = zoneParts(z, ms);
    return clockText(p.h * 3600 + p.mi * 60 + p.s, { twelve: s.twelve, seconds: sec });
  };
  const dayLabel = (z: string, ms: number) => new Intl.DateTimeFormat(locale, { timeZone: z, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(ms));

  return (
    <CalcLayout
      wide
      onReset={reset}
      copy={() => all.map((z) => `${cityOf(z)}: ${fmt(z, now)} ${dayLabel(z, now)} (${fmtOffset(offsetMin(z, now))})`).join('\n')}
      copyLabel="Copy times"
      panel={
        <>
          <Segmented label="Clock" name="wc-12" value={s.twelve ? '12' : '24'} onChange={(v) => set({ twelve: v === '12' })} options={[{ value: '24', label: '24-hour' }, { value: '12', label: '12-hour' }]} />
          <Check label="Show seconds" checked={s.seconds} onChange={(seconds) => set({ seconds })} />
          <div className="grid grid-cols-2 gap-2">
            <NumInput label="Work starts" value={s.workFrom} onChange={(workFrom) => set({ workFrom })} integer min={0} max={23} unit=":00" />
            <NumInput label="Work ends" value={s.workTo} onChange={(workTo) => set({ workTo })} integer min={0} max={24} unit=":00" />
          </div>
        </>
      }
    >
      <section className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }} data-clocks>
        {all.map((z, i) => {
          const p = zoneParts(z, now);
          const gap = offsetMin(z, now) - hereOff;
          const day = p.h >= 6 && p.h < 18;
          return (
            <div key={z} className={`card relative flex min-w-0 flex-col gap-0.5 p-3.5 ${i === 0 ? 'border-accent-strong/40 bg-accent-soft/40' : ''}`} data-clock={z}>
              <div className="flex items-center gap-1.5">
                <span className={`inline-block h-2 w-2 flex-none rounded-full ${day ? 'bg-[var(--warn)]' : 'bg-[var(--muted)]'}`} title={day ? 'Daytime' : 'Night'} aria-hidden="true" />
                <span className="truncate text-[14px] font-semibold text-ink">{i === 0 ? `${cityOf(z)} (you)` : cityOf(z)}</span>
                {i > 0 && (
                  <button type="button" className="icon-quiet ml-auto -mr-1.5 h-7 w-7" aria-label={`Remove ${cityOf(z)}`} onClick={() => set({ zones: s.zones.filter((x) => x !== z) })}>
                    <Icon d="M6 6l12 12M18 6L6 18" size={14} />
                  </button>
                )}
              </div>
              <span className="h-display text-[clamp(1.6rem,2.6vw,2rem)] font-semibold leading-tight text-ink tabular-nums" data-time>
                {fmt(z, now, s.seconds)}
              </span>
              <span className="text-[12.5px] text-ink2">{dayLabel(z, now)}</span>
              <span className="truncate text-[12px] text-muted" title={zoneName(z, now)}>
                {i === 0 ? fmtOffset(offsetMin(z, now)) : `${fmtGap(gap)} · ${fmtOffset(offsetMin(z, now))}`}
              </span>
            </div>
          );
        })}
      </section>
      <ZonePick label="Add a clock" hideLabel value="" onChange={(z) => z !== here && set({ zones: uniq([...s.zones, z]) })} placeholder="Add a clock: city, country or zone…" />

      <section className="card overflow-hidden" data-planner>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-3.5 py-2">
          <h2 className="m-0 text-[13px] font-semibold">Find a time that suits everyone</h2>
          <span className="text-[12.5px] text-ink2" data-picked>
            At {fmt(here, hours[col])} for you: {all.slice(1).map((z) => `${cityOf(z)} ${fmt(z, hours[col])}`).join(' · ')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px] tabular-nums">
            <tbody>
              {all.map((z, i) => (
                <tr key={z}>
                  <th scope="row" className="sticky left-0 z-[1] w-[7.5rem] min-w-[7.5rem] bg-surface px-3 py-1 text-left text-[12.5px] font-medium text-ink2">
                    <span className="block truncate">{cityOf(z)}</span>
                  </th>
                  {hours.map((ms, h) => {
                    const p = zoneParts(z, ms);
                    const w = working(p.h);
                    return (
                      <td key={h} className="p-[1px]">
                        <button
                          type="button"
                          className={`h-7 w-full min-w-[30px] rounded text-center ${col === h ? 'outline-2 outline-[var(--accent-strong)]' : ''} ${w ? 'bg-accent-soft text-ink' : 'text-muted'} ${h === curHour && i === 0 ? 'font-semibold' : ''}`}
                          onClick={() => setPick(h === pick ? null : h)}
                          aria-label={`${cityOf(z)} ${fmt(z, ms)}`}
                          aria-pressed={col === h}
                          tabIndex={i === 0 ? 0 : -1}
                        >
                          {s.twelve ? `${p.h % 12 || 12}${p.h < 12 ? 'a' : 'p'}` : p.h}
                          {p.mi ? <sup className="text-[8px]">{p.mi}</sup> : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </CalcLayout>
  );
}
