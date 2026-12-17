import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import type { ToolProps } from '../ToolHost.tsx';
import { cleanText, cleanUrl, trimUrl, URL_IN_TEXT, type CleanOpts } from '../../lib/dev/urls.ts';

type S = CleanOpts;

function removedCounts(text: string, s: S): [string, number][] {
  const m = new Map<string, number>();
  for (const raw of text.match(URL_IN_TEXT) ?? []) {
    try {
      for (const k of cleanUrl(trimUrl(raw)[0], s).removed) m.set(k, (m.get(k) ?? 0) + 1);
    } catch {
      /* skip */
    }
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}

export default function UrlCleaner({ slug }: ToolProps) {
  const utm = slug === 'utm-cleaner';
  return (
    <TextTool<S>
      mono
      inputLabel="Links or text"
      resultLabel="Clean"
      placeholder="Paste a link, or a whole message with links in it…"
      initial={{ only: utm ? 'utm' : 'all', unwrap: !utm, hash: false, www: false, sort: false, amazon: !utm, extra: '' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = cleanText(t, s);
        if (!r.links) return { text: t, info: 'No web addresses found' };
        return { text: r.text, info: `${r.links} link${r.links > 1 ? 's' : ''} · ${r.removed} thing${r.removed === 1 ? '' : 's'} removed` };
      }}
      view={({ deferred, s }) => {
        const counts = removedCounts(deferred, s);
        if (!counts.length) return null;
        return (
          <div className="card flex flex-wrap items-center gap-1.5 p-3 text-[12.5px]" data-removed>
            <span className="mr-1 font-medium text-ink2">Removed</span>
            {counts.map(([k, n]) => (
              <span key={k} className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-ink2" data-chip={k}>
                {k}
                {n > 1 ? ` ×${n}` : ''}
              </span>
            ))}
          </div>
        );
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Remove" name="uc-only" value={s.only} onChange={(only) => set({ only })} options={[{ value: 'utm', label: 'utm_ tags' }, { value: 'all', label: 'All trackers' }]} />
          <Check label="Unwrap redirect links" checked={s.unwrap} onChange={(unwrap) => set({ unwrap })} />
          <Check label="Shorten Amazon links" checked={s.amazon} onChange={(amazon) => set({ amazon })} />
          <Check label="Drop the #part" checked={s.hash} onChange={(hash) => set({ hash })} />
          <Check label="Drop www." checked={s.www} onChange={(www) => set({ www })} />
          <Check label="Sort what’s left A–Z" checked={s.sort} onChange={(sort) => set({ sort })} />
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Also remove
            <input className="field font-mono text-[13px]" value={s.extra} spellCheck={false} placeholder="ref, source" onChange={(e) => set({ extra: e.target.value })} />
          </label>
        </>
      )}
    />
  );
}
