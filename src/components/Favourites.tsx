import { useEffect, useState } from 'react';

interface Ref { slug: string; name: string }

/** Home page list of the tools starred on their pages. Hidden when there are none. */
export default function Favourites({ tools, base }: { tools: Ref[]; base: string }) {
  const [slugs, setSlugs] = useState<string[]>([]);
  useEffect(() => {
    try {
      setSlugs(JSON.parse(localStorage.getItem('sarva-favourites') || '[]'));
    } catch {
      setSlugs([]);
    }
  }, []);
  const list = slugs.map((s) => tools.find((t) => t.slug === s)).filter((t): t is Ref => !!t);
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="h-display m-0 text-[22px] font-semibold">Your favourites</h2>
      <div className="flex flex-wrap gap-2">
        {list.map((t) => (
          <a key={t.slug} href={`${base}/tools/${t.slug}/`} className="card flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-ink no-underline hover:border-accent-strong">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-accent-strong" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" /></svg>
            {t.name}
          </a>
        ))}
      </div>
    </section>
  );
}
