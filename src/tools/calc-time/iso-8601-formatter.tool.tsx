import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useLocale, ZonePick } from '../../ui/calc/time.tsx';
import { cityOf, dayOfYear, fmtOffset, formatPattern, isoIn, isoUtc, isoWeek, localZone, longDate, offsetMin, pad, readInstant, rfc2822, zoneParts } from '../../lib/calc/dates.ts';
import { CopyRows, Note } from './common.tsx';

interface S {
  text: string;
  where: 'here' | 'utc' | 'other';
  other: string;
  dayFirst: boolean;
  pattern: string;
}

export default function Iso8601Formatter() {
  const [s, set, reset] = useSaved<S>('iso8601', { text: isoIn(localZone(), Math.floor(Date.now() / 1000) * 1000), where: 'here', other: 'UTC', dayFirst: true, pattern: 'ddd, D MMM YYYY [at] HH:mm' });
  const locale = useLocale();
  const zone = s.where === 'utc' ? 'UTC' : s.where === 'other' ? s.other : localZone();
  const got = readInstant(s.text, zone, s.dayFirst);
  const ms = got?.ms;
  const p = ms !== undefined ? zoneParts(zone, ms) : undefined;
  const wk = p ? isoWeek(p) : undefined;
  const basicUtc = ms !== undefined ? isoUtc(ms, false).replace(/[-:]/g, '') : '';
  const error = s.text.trim() && !got ? 'Can’t read that date. Try 2026-12-14T16:00, 14/12/2026 4pm, 2026-W51-1 or a Unix time.' : undefined;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (ms !== undefined ? isoIn(zone, ms) : '')}
      copyLabel="Copy ISO 8601"
      panel={
        <>
          <Segmented label="Times without a zone are in" name="iso-where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'here', label: 'My zone' }, { value: 'utc', label: 'UTC' }, { value: 'other', label: 'Other' }]} />
          {s.where === 'other' && <ZonePick label="Place" value={s.other} onChange={(other) => set({ other })} />}
          <Segmented label="Dates like 03/04/2026" name="iso-df" value={s.dayFirst ? 'd' : 'm'} onChange={(v) => set({ dayFirst: v === 'd' })} options={[{ value: 'd', label: 'Day first' }, { value: 'm', label: 'Month first' }]} />
        </>
      }
    >
      <Inputs cols={1}>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextIn label="Date and time" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="2026-12-14T16:00:00+05:30" />
          </div>
          <button type="button" className={`btn btn-ghost h-12 ${error ? 'mb-[22px]' : ''}`} onClick={() => set({ text: isoIn(zone, Math.floor(Date.now() / 1000) * 1000) })}>
            Now
          </button>
        </div>
      </Inputs>
      {ms !== undefined && p && wk && got && (
        <>
          <Answer label={`Read as: ${got.kind}${got.fixed ? '' : ` in ${cityOf(zone)}`}`} value={longDate(ms, zone, locale)} sub={`${cityOf(zone)} · ${fmtOffset(offsetMin(zone, ms))}`} />
          {got.status === 'gap' && <Note tone="warn">That time is skipped when the clocks go forward in {cityOf(zone)}; this is the moment just after.</Note>}
          {got.status === 'twice' && <Note tone="warn">That time happens twice when the clocks go back in {cityOf(zone)}; this is the first.</Note>}
          {got.extra && <Note>Digits past milliseconds ({got.extra}) are dropped: browsers keep time to the millisecond.</Note>}
          <CopyRows
            title="ISO 8601"
            rows={[
              ['UTC', isoUtc(ms), 'utc'],
              [`With offset (${cityOf(zone)})`, isoIn(zone, ms), 'offset'],
              ['With milliseconds', isoUtc(ms, true), 'ms'],
              ['Date only', isoIn(zone, ms).slice(0, 10), 'date'],
              ['Basic (no dashes)', basicUtc, 'basic'],
              ['Week date', `${wk.year}-W${pad(wk.week)}-${wk.day}`, 'week'],
              ['Ordinal date', `${p.y}-${pad(dayOfYear(p), 3)}`, 'ordinal'],
            ]}
          />
          <CopyRows
            title="Other standard forms"
            rows={[
              ['RFC 3339', isoIn(zone, ms).replace('T', ' '), 'rfc3339'],
              ['RFC 2822 (email)', rfc2822(ms, zone), 'rfc2822'],
              ['HTTP date', new Date(ms).toUTCString(), 'http'],
              ['Unix seconds', String(Math.floor(ms / 1000)), 'unix'],
              ['Unix milliseconds', String(Math.floor(ms)), 'unix-ms'],
            ]}
          />
          <Inputs cols={1}>
            <TextIn label="Your own pattern" value={s.pattern} onChange={(pattern) => set({ pattern })} mono hint="YYYY MM DD · HH mm ss · MMM month · ddd day · hh A for 12-hour · Z offset · [text] as written" />
          </Inputs>
          <CopyRows rows={[['Result', formatPattern(ms, zone, s.pattern, locale), 'pattern']]} />
        </>
      )}
    </CalcLayout>
  );
}
