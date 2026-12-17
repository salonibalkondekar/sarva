import { useEffect, useState } from 'react';

interface Ref { slug: string; name: string; desc: string; icon: string; hue: number }

/** The Recent or Favourites list, read from this browser's storage. */
export default function SavedTools({ kind, tools, base }: { kind: 'recent' | 'favourites'; tools: Ref[]; base: string }) {
  const key = kind === 'recent' ? 'sarva-recent' : 'sarva-favourites';
  const [slugs, setSlugs] = useState<string[] | null>(null);
  useEffect(() => {
    try {
      setSlugs(JSON.parse(localStorage.getItem(key) || '[]'));
    } catch {
      setSlugs([]);
    }
  }, [key]);
  if (!slugs) return null;
  const list = slugs.map((s) => tools.find((t) => t.slug === s)).filter((t): t is Ref => !!t);
  if (!list.length)
    return (
      <div className="card flex flex-col items-start gap-2 p-6" data-empty>
        <p className="h-display m-0 text-lg font-semibold">{kind === 'recent' ? 'Nothing opened yet' : 'No favourites yet'}</p>
        <p className="m-0 text-[15px] text-muted">
          {kind === 'recent' ? 'Tools you open will show up here, newest first.' : 'Press the star next to a tool’s name to keep it here.'}
        </p>
      </div>
    );
  const clear = () => {
    localStorage.removeItem(key);
    setSlugs([]);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3" data-list>
        {list.map((t) => (
          <a key={t.slug} href={`${base}/tools/${t.slug}/`} style={{ ['--h' as string]: t.hue }} className="card flex items-start gap-3 p-4 text-ink no-underline hover:border-line-strong">
            <span className="cat-tile flex h-9 w-9 flex-none items-center justify-center rounded-lg" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-[15px] font-semibold">{t.name}</span>
              <span className="text-[13px] leading-snug text-muted">{t.desc}</span>
            </span>
          </a>
        ))}
      </div>
      <button type="button" className="self-start border-0 bg-transparent p-0 text-sm text-muted underline hover:text-ink" onClick={clear}>
        {kind === 'recent' ? 'Clear this list' : 'Remove all favourites'}
      </button>
    </div>
  );
}
