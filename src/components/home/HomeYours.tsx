import { useEffect, useState } from 'react';

interface Ref { slug: string; name: string; icon: string; hue: number }
const read = (k: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(k) || '[]');
  } catch {
    return [];
  }
};

const Chip = ({ t, base }: { t: Ref; base: string }) => (
  <a href={`${base}/tools/${t.slug}/`} style={{ ['--h' as string]: t.hue }} className="card lift flex items-center gap-2.5 py-1.5 pl-1.5 pr-3.5 text-[15px] font-semibold text-ink no-underline">
    <span className="cat-tile flex h-8 w-8 flex-none items-center justify-center rounded-md" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
    </span>
    {t.name}
  </a>
);

/** Home page: the tools you opened lately and the ones you starred, from this browser only. */
export default function HomeYours({ tools, base }: { tools: Ref[]; base: string }) {
  const [lists, setLists] = useState<{ recent: Ref[]; fav: Ref[] } | null>(null);
  useEffect(() => {
    const pick = (slugs: string[]) => slugs.map((s) => tools.find((t) => t.slug === s)).filter((t): t is Ref => !!t);
    setLists({ recent: pick(read('sarva-recent')).slice(0, 8), fav: pick(read('sarva-favourites')) });
  }, [tools]);
  if (!lists) return <div className="min-h-[220px]" />;
  const head = (title: string, to: string) => (
    <div className="flex items-center gap-4">
      <h2 className="h-hero m-0 text-[34px]">{title}</h2>
      <span className="h-px flex-1 bg-line-strong" aria-hidden="true" />
      <a href={`${base}${to}`} className="text-sm font-semibold text-ink no-underline hover:underline">All →</a>
    </div>
  );
  const empty = (title: string, body: string, icon: string) => (
    <div className="hatch flex min-h-[170px] flex-col justify-center gap-2 rounded-2xl border border-dashed border-line-strong p-7" style={{ ['--h' as string]: 40 }}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
      <p className="h-display m-0 text-[20px] font-bold">{title}</p>
      <p className="m-0 max-w-[460px] text-[15px] text-ink2">{body}</p>
    </div>
  );
  return (
    <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]" data-yours>
      <section className="flex flex-col gap-4">
        {head('Recently opened', '/recent/')}
        {lists.recent.length ? <div className="flex flex-wrap gap-2.5">{lists.recent.map((t) => <Chip key={t.slug} t={t} base={base} />)}</div> : empty('Nothing here yet', 'Tools you open show up here, so you can pick up where you left off. Only the tool names are kept, in this browser.', 'M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z')}
      </section>
      <section className="flex flex-col gap-4">
        {head('Your favourites', '/favourites/')}
        {lists.fav.length ? <div className="flex flex-wrap gap-2.5">{lists.fav.map((t) => <Chip key={t.slug} t={t} base={base} />)}</div> : empty('Star the ones you love', 'Press the star next to any tool’s name and it stays here.', 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z')}
      </section>
    </div>
  );
}
