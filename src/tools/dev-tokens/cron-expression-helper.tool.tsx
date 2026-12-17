import { useMemo } from 'react';
import { Answer, CalcLayout, Inputs, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useLocale, useNow, ZonePick } from '../../ui/calc/time.tsx';
import { localZone, relative } from '../../lib/calc/dates.ts';
import { CronError, describe, fieldWords, nextRuns, parseCron, type FieldId } from '../../lib/dev/cron.ts';

interface S {
  expr: string;
  where: 'here' | 'utc' | 'other';
  other: string;
  count: '5' | '10' | '25';
}

const PRESETS = [
  { value: '* * * * *', label: 'Every minute' },
  { value: '*/5 * * * *', label: 'Every 5 min' },
  { value: '0 * * * *', label: 'Every hour' },
  { value: '0 0 * * *', label: 'Daily, midnight' },
  { value: '0 9 * * 1-5', label: 'Weekdays 09:00' },
  { value: '0 9 * * 1', label: 'Mondays 09:00' },
  { value: '0 0 1 * *', label: 'Monthly, 1st' },
  { value: '0 0 1 1 *', label: 'Yearly, 1 Jan' },
];

export default function CronExpressionHelper() {
  const [s, set, reset] = useSaved<S>('dev-cron', { expr: '*/15 9-17 * * 1-5', where: 'here', other: 'UTC', count: '10' });
  const now = useNow(30_000);
  const locale = useLocale();
  const zone = s.where === 'utc' ? 'UTC' : s.where === 'other' ? s.other : localZone();
  const res = useMemo(() => {
    try {
      const c = parseCron(s.expr);
      return { c, text: describe(c), runs: nextRuns(c, now, zone, Number(s.count)), error: '', field: undefined as FieldId | undefined };
    } catch (e) {
      return { c: null, text: '', runs: [], error: e instanceof Error ? e.message : String(e), field: e instanceof CronError ? e.field : undefined };
    }
  }, [s.expr, s.count, zone, Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const fmt = new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', ...(res.c?.hasSeconds ? { second: '2-digit' } : {}) });
  return (
    <CalcLayout
      onReset={reset}
      copy={() => res.c?.expr ?? ''}
      copyLabel="Copy expression"
      panel={
        <>
          <PickGrid label="Start from" value={PRESETS.some((p) => p.value === s.expr.trim()) ? s.expr.trim() : ''} onChange={(expr) => set({ expr })} options={PRESETS} />
          <Segmented label="Show times in" name="cron-where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'here', label: 'My zone' }, { value: 'utc', label: 'UTC' }, { value: 'other', label: 'Other' }]} />
          {s.where === 'other' && <ZonePick label="Place" value={s.other} onChange={(other) => set({ other })} />}
          <Segmented label="Next runs" name="cron-count" value={s.count} onChange={(count) => set({ count })} options={[{ value: '5', label: '5' }, { value: '10', label: '10' }, { value: '25', label: '25' }]} />
        </>
      }
    >
      <Inputs cols={1}>
        <TextIn label="Cron expression" value={s.expr} onChange={(expr) => set({ expr })} big mono error={res.error || undefined} placeholder="*/5 * * * *" />
      </Inputs>
      {res.c && (
        <>
          <Answer label={res.c.macro ? `${res.c.macro} means ${res.c.expr}` : 'Runs'} value={<span className="text-[clamp(1.2rem,2.2vw,1.6rem)]">{res.text}</span>} sub={res.c.command ? <>Then runs <code className="font-mono text-[12.5px]">{res.c.command}</code></> : undefined} />
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${res.c.fields.length}, minmax(0, 1fr))` }} data-fields>
            {res.c.fields.map((f) => (
              <div key={f.spec.id} className="card flex min-w-0 flex-col gap-1 p-2.5" data-field={f.spec.id}>
                <code className="truncate font-mono text-[17px] font-semibold text-accent-strong">{f.raw}</code>
                <span className="truncate text-[11px] font-medium text-muted">{f.spec.label}</span>
                <span className="text-[12.5px] text-ink2">{fieldWords(f)}</span>
              </div>
            ))}
          </div>
          <section className="card overflow-hidden" data-runs>
            <div className="flex items-center border-b border-line px-3.5 py-2">
              <h2 className="m-0 text-[13px] font-semibold">Next runs</h2>
              <span className="ml-auto text-xs text-muted">{zone}</span>
            </div>
            {res.runs.length ? (
              <ol className="m-0 list-none divide-y divide-line p-0">
                {res.runs.map((r, i) => (
                  <li key={r.ms} className="flex items-baseline gap-3 px-3.5 py-1.5 text-[14px]" data-run>
                    <span className="w-6 text-right text-xs tabular-nums text-muted">{i + 1}</span>
                    <span className="tabular-nums">{fmt.format(new Date(r.ms))}</span>
                    {r.note && <span className="text-xs text-[var(--warn)]">{r.note}</span>}
                    <span className="ml-auto text-xs text-muted">{relative(r.ms, now, locale)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="m-0 px-3.5 py-3 text-sm text-muted" data-never>This schedule never comes round (check the day and month).</p>
            )}
          </section>
        </>
      )}
    </CalcLayout>
  );
}
