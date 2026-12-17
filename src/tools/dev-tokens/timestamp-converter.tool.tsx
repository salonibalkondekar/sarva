import { Answer, CalcLayout, CopyBtn, Inputs, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useLocale, useNow, ZonePick } from '../../ui/calc/time.tsx';
import { localZone, longDate, relative } from '../../lib/calc/dates.ts';
import { allForms, READ_AS, readStamp, type ReadAs } from '../../lib/dev/stamps.ts';

interface S {
  text: string;
  as: ReadAs;
  where: 'here' | 'utc' | 'other';
  other: string;
  dayFirst: boolean;
}

export default function TimestampConverter() {
  const [s, set, reset] = useSaved<S>('dev-stamp', { text: String(Math.floor(Date.now() / 1000)), as: 'auto', where: 'utc', other: 'Asia/Kolkata', dayFirst: true });
  const now = useNow(1000);
  const locale = useLocale();
  const zone = s.where === 'utc' ? 'UTC' : s.where === 'other' ? s.other : localZone();
  const got = readStamp(s.text, s.as, zone, s.dayFirst);
  const ms = got ? Number(got.ns / 1_000_000n) : undefined;
  const rows = got ? allForms(got.ns, zone) : [];
  const error = s.text.trim() && !got ? 'Not a timestamp, date or time-based ID we can read. Try 1765792800, 2026-12-15T10:00:00Z or an ObjectId.' : undefined;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => rows.find((r) => r.id === 'iso')?.value ?? ''}
      copyLabel="Copy ISO 8601"
      panel={
        <>
          <PickGrid label="Read numbers as" columns={3} value={s.as} onChange={(as) => set({ as })} options={READ_AS} />
          <Segmented label="Show times in" name="ts-where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'utc', label: 'UTC' }, { value: 'here', label: 'My zone' }, { value: 'other', label: 'Other' }]} />
          {s.where === 'other' && <ZonePick label="Place" value={s.other} onChange={(other) => set({ other })} />}
          <Segmented label="Dates like 03/04/2026" name="ts-df" value={s.dayFirst ? 'd' : 'm'} onChange={(v) => set({ dayFirst: v === 'd' })} options={[{ value: 'd', label: 'Day first' }, { value: 'm', label: 'Month first' }]} />
        </>
      }
    >
      <Inputs cols={1}>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextIn label="Timestamp, date or ID" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="1765792800, 2026-12-15T10:00Z, an ObjectId or ULID" />
          </div>
          <button type="button" className={`btn btn-ghost h-12 ${error ? 'mb-[22px]' : ''}`} onClick={() => set({ text: String(Math.floor(Date.now() / 1000)), as: 'auto' })}>
            Now
          </button>
        </div>
      </Inputs>
      {got && ms !== undefined && (
        <>
          <Answer label={`Read as ${got.kind}`} value={longDate(ms, zone, locale)} sub={`${relative(ms, now, locale)} · ${zone === 'UTC' ? 'UTC' : zone}`} />
          <section className="card overflow-hidden" data-forms>
            <table className="w-full border-collapse text-[14px]">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-b-0" data-form={r.id}>
                    <th scope="row" className="w-48 px-3.5 py-2 text-left font-normal whitespace-nowrap text-ink2">{r.label}</th>
                    <td className="px-2 py-2 font-mono text-[13px] text-ink [overflow-wrap:anywhere]" data-v>{r.value}</td>
                    <td className="w-16 px-2 py-1 text-right">
                      <CopyBtn small label="Copy" text={() => r.value} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </CalcLayout>
  );
}
