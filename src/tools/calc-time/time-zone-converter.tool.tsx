import { useState } from 'react';
import { CalcLayout, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon } from '../../ui/fields.tsx';
import { ZonePick } from '../../ui/calc/time.tsx';
import { cityOf, dayNum, fmtOffset, fromZoned, localZone, offsetMin, pad, readYmd, tidyZone, ymdStr, zoneName, zoneParts } from '../../lib/calc/dates.ts';
import { Note, clockText, readClock } from './common.tsx';

interface S {
  zones: string[];
  twelve: boolean;
}

const START = ['UTC', 'Europe/London', 'America/New_York', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore'];
const uniq = (z: string[]) => [...new Set(z.map(tidyZone))];

export default function TimeZoneConverter() {
  const here = tidyZone(localZone());
  const [s, set, reset] = useSaved<S>('tzconv', { zones: uniq([here, ...START]), twelve: false });
  const [ms, setMs] = useState(() => Math.floor(Date.now() / 60000) * 60000);
  const [note, setNote] = useState<{ zone: string; text: string } | null>(null);
  const base = s.zones[0];
  const baseDay = base ? dayNum(zoneParts(base, ms)) : 0;

  const setWall = (zone: string, date: string, time: string) => {
    const d = readYmd(date);
    const t = readClock(time);
    if (!d || t === undefined) return;
    const r = fromZoned({ ...d, h: Math.floor(t / 3600), mi: Math.floor((t % 3600) / 60), s: t % 60 }, zone);
    setMs(r.ms);
    setNote(r.status === 'gap' ? { zone, text: `${time} doesn’t happen in ${cityOf(zone)} that day: the clocks jump forward, so this shows the moment just after.` } : r.status === 'twice' ? { zone, text: `${time} happens twice in ${cityOf(zone)} that day as the clocks go back; this is the first one.` } : null);
  };

  const line = (z: string) => {
    const p = zoneParts(z, ms);
    return `${cityOf(z)}: ${ymdStr(p)} ${clockText(p.h * 3600 + p.mi * 60, { twelve: s.twelve })} (${fmtOffset(offsetMin(z, ms))})`;
  };

  return (
    <CalcLayout
      onReset={() => {
        reset();
        setMs(Math.floor(Date.now() / 60000) * 60000);
        setNote(null);
      }}
      copy={() => s.zones.map(line).join('\n')}
      copyLabel="Copy times"
      actions={
        <button type="button" className="btn btn-ghost" onClick={() => setMs(Math.floor(Date.now() / 60000) * 60000)}>
          Now
        </button>
      }
      panel={<Segmented label="Clock" name="tz-12" value={s.twelve ? '12' : '24'} onChange={(v) => set({ twelve: v === '12' })} options={[{ value: '24', label: '24-hour' }, { value: '12', label: '12-hour' }]} />}
    >
      <section className="card divide-y divide-line overflow-visible" data-zones>
        {s.zones.map((z, i) => {
          const p = zoneParts(z, ms);
          const off = offsetMin(z, ms);
          const shift = dayNum(p) - baseDay;
          const date = ymdStr(p);
          const time = `${pad(p.h)}:${pad(p.mi)}`;
          return (
            <div key={z} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5" data-tz={z}>
              <div className="min-w-[9.5rem] flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-[15px] font-semibold text-ink">{cityOf(z)}</span>
                  {i === 0 && <span className="text-[11px] font-medium text-muted">first row</span>}
                </div>
                <div className="truncate text-[12px] text-muted" title={zoneName(z, ms)}>
                  {fmtOffset(off)} · {zoneName(z, ms)}
                </div>
              </div>
              <input type="date" aria-label={`${cityOf(z)} date`} className="h-9 w-[9.5rem] rounded-lg border border-line-strong bg-surface px-2 text-[14px] text-ink tabular-nums" value={date} onChange={(e) => setWall(z, e.target.value, time)} />
              <input type="time" aria-label={`${cityOf(z)} time`} className="h-9 w-[7.5rem] rounded-lg border border-line-strong bg-surface px-2 text-[14px] text-ink tabular-nums" value={time} onChange={(e) => setWall(z, date, e.target.value)} />
              <span className="w-[5.5rem] text-[12.5px] text-ink2 tabular-nums" data-shift>
                {s.twelve ? clockText(p.h * 3600 + p.mi * 60, { twelve: true }) : ''}
                {shift !== 0 && <span className="block text-[11.5px] text-muted">{shift > 0 ? `+${shift} day` : `${shift} day`}</span>}
              </span>
              <span className="ml-auto flex gap-0.5">
                {i > 0 && (
                  <button type="button" className="icon-quiet h-8 w-8" aria-label={`Move ${cityOf(z)} to the top`} title="Make first" onClick={() => set({ zones: [z, ...s.zones.filter((x) => x !== z)] })}>
                    <Icon d="M12 19V5M5 12l7-7 7 7" size={15} />
                  </button>
                )}
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${cityOf(z)}`} disabled={s.zones.length <= 1} onClick={() => set({ zones: s.zones.filter((x) => x !== z) })}>
                  <Icon d="M6 6l12 12M18 6L6 18" size={15} />
                </button>
              </span>
            </div>
          );
        })}
        <div className="px-3.5 py-2.5">
          <ZonePick label="Add a place" value="" onChange={(z) => set({ zones: uniq([...s.zones, z]) })} placeholder="Add a city, country or zone…" />
        </div>
      </section>
      {note && s.zones.includes(note.zone) && <Note tone="warn">{note.text}</Note>}
    </CalcLayout>
  );
}
