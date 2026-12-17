import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useLocale, useNow, ZonePick } from '../../ui/calc/time.tsx';
import { cityOf, dayOfYear, fmtOffset, isoIn, isoUtc, isoWeek, localZone, longDate, offsetMin, readInstant, readUnix, relative, zoneName, zoneParts } from '../../lib/calc/dates.ts';
import { CopyRows, Note } from './common.tsx';

type Unit = 'auto' | 's' | 'ms' | 'us' | 'ns';
interface S {
  text: string;
  unit: Unit;
  where: 'here' | 'utc' | 'other';
  other: string;
  dayFirst: boolean;
}

const UNIT_NAME = { s: 'seconds', ms: 'milliseconds', us: 'microseconds', ns: 'nanoseconds' };

export default function UnixTimestamp() {
  const [s, set, reset] = useSaved<S>('unix', { text: String(Math.floor(Date.now() / 1000)), unit: 'auto', where: 'here', other: 'America/New_York', dayFirst: true });
  const now = useNow(1000);
  const locale = useLocale();
  const zone = s.where === 'utc' ? 'UTC' : s.where === 'other' ? s.other : localZone();
  const numeric = /^\s*[-−]?[\d,_ ]+(\.\d+)?\s*$/.test(s.text);
  const asUnix = numeric ? readUnix(s.text, s.unit) : undefined;
  const got = asUnix ? { ms: asUnix.ms, kind: `Unix time in ${UNIT_NAME[asUnix.unit]}`, fixed: true } : readInstant(s.text, zone, s.dayFirst);
  const ms = got?.ms;
  const secs = ms !== undefined ? Math.floor(ms / 1000) : 0;
  const p = ms !== undefined ? zoneParts(zone, ms) : undefined;
  const wk = p ? isoWeek(p) : undefined;
  const error = s.text.trim() && !got ? 'Not a timestamp or a date we can read. Try 1797244200, 2026-12-14 16:00 or 14/12/2026.' : undefined;
  const nowS = Math.floor(now / 1000);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (ms === undefined ? '' : numeric ? isoIn(zone, ms) : String(secs))}
      copyLabel={numeric ? 'Copy date' : 'Copy timestamp'}
      panel={
        <>
          <Segmented label="Show times in" name="unix-where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'here', label: 'My zone' }, { value: 'utc', label: 'UTC' }, { value: 'other', label: 'Other' }]} />
          {s.where === 'other' && <ZonePick label="Place" value={s.other} onChange={(other) => set({ other })} />}
          <Segmented label="Numbers are in" name="unix-unit" value={s.unit} onChange={(unit) => set({ unit })} columns={5} options={[{ value: 'auto', label: 'Auto' }, { value: 's', label: 's' }, { value: 'ms', label: 'ms' }, { value: 'us', label: 'µs' }, { value: 'ns', label: 'ns' }]} />
          <Segmented label="Dates like 03/04/2026" name="unix-df" value={s.dayFirst ? 'd' : 'm'} onChange={(v) => set({ dayFirst: v === 'd' })} options={[{ value: 'd', label: 'Day first' }, { value: 'm', label: 'Month first' }]} />
        </>
      }
    >
      <Inputs cols={1}>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextIn label="Timestamp or date" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="1797244200 or 2026-12-14 16:00" />
          </div>
          <button type="button" className={`btn btn-ghost h-12 ${error ? 'mb-[22px]' : ''}`} onClick={() => set({ text: String(Math.floor(Date.now() / 1000)) })}>
            Now
          </button>
        </div>
      </Inputs>
      {ms !== undefined && p && wk && (
        <>
          <Answer
            label={got!.kind}
            value={numeric ? longDate(ms, zone, locale) : String(secs)}
            sub={
              numeric
                ? `${cityOf(zone)} · ${fmtOffset(offsetMin(zone, ms))} · ${zoneName(zone, ms)} · ${relative(ms, now, 'en')}`
                : `Unix time in seconds · ${relative(ms, now, 'en')}`
            }
          />
          {numeric && Math.abs(secs) > 2147483647 && <Note tone="warn">This is past 19 January 2038 (or before 1901): too big for systems that keep time in 32-bit numbers.</Note>}
          {got && 'status' in got && got.status === 'gap' && <Note tone="warn">That time is skipped when the clocks go forward in {cityOf(zone)}; this is the moment just after.</Note>}
          {got && 'status' in got && got.status === 'twice' && <Note tone="warn">That time happens twice when the clocks go back in {cityOf(zone)}; this is the first.</Note>}
          <CopyRows
            rows={[
              ['Unix seconds', String(secs), 'unix-s'],
              ['Milliseconds', String(Math.floor(ms)), 'unix-ms'],
              ['ISO 8601 (UTC)', isoUtc(ms), 'iso-utc'],
              [`ISO 8601 (${cityOf(zone)})`, isoIn(zone, ms), 'iso-zone'],
              ['UTC, written out', new Date(ms).toUTCString(), 'http'],
              [`In ${cityOf(zone)}`, longDate(ms, zone, locale), 'long'],
              ['Week and day', `Week ${wk.week} of ${wk.year}, day ${dayOfYear(p)} of the year`, 'week'],
            ]}
          />
        </>
      )}
      <CopyRows
        title="Right now"
        rows={[
          ['Seconds', String(nowS), 'now-s'],
          ['Milliseconds', String(now), 'now-ms'],
        ]}
      />
    </CalcLayout>
  );
}
