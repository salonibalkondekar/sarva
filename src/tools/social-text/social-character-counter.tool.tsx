import TextTool, { Card, CopyBtn, fmt, Stats } from '../../ui/text/kit.tsx';
import { countMentions, findTags, graphemes, PLATFORMS } from '../../lib/social/text.ts';

const bar = (used: number, max: number, over: boolean) => (
  <span className="block h-1.5 w-full rounded-full bg-surface2">
    <span className={`block h-1.5 rounded-full ${over ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${Math.min(100, (used / max) * 100)}%` }} />
  </span>
);

export default function SocialCharacterCounter() {
  return (
    <TextTool<Record<string, never>>
      storageKey="sarva:social"
      placeholder="Paste or write your post…"
      initial={{}}
      primary={({ deferred }) => <CopyBtn primary label="Copy post" disabled={!deferred} text={() => deferred} />}
      view={({ deferred }) => {
        const tags = findTags(deferred);
        const links = (deferred.match(/\bhttps?:\/\/\S+|\bwww\.\S+/gi) ?? []).length;
        const emoji = graphemes(deferred).filter((g) => /\p{Extended_Pictographic}/u.test(g)).length;
        const folds = PLATFORMS.filter((p) => p.fold);
        return (
          <>
            <Stats
              items={[
                { label: 'Characters', value: fmt(graphemes(deferred).length) },
                { label: 'Words', value: fmt(deferred.split(/\s+/).filter(Boolean).length) },
                { label: 'Hashtags', value: fmt(tags.length) },
                { label: 'Mentions', value: fmt(countMentions(deferred)) },
                { label: 'Links', value: fmt(links) },
                { label: 'Emoji', value: fmt(emoji) },
              ]}
            />
            <Card title="Limits">
              <ul className="m-0 flex list-none flex-col p-0" aria-label="Platform limits">
                {PLATFORMS.map((p) => {
                  const used = p.count(deferred);
                  const over = used > p.max;
                  const tagsOver = p.tags !== undefined && tags.length > p.tags;
                  return (
                    <li key={p.id} data-platform={p.id} data-used={used} data-over={over ? '1' : '0'} className="flex flex-col gap-1.5 border-b border-line px-4 py-2 text-sm last:border-b-0">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span>{p.name}</span>
                        <span className={`text-xs tabular-nums ${over || tagsOver ? 'font-semibold text-danger' : 'text-muted'}`}>
                          {fmt(used)} / {fmt(p.max)}
                          {over ? ` · ${fmt(used - p.max)} over` : ` · ${fmt(p.max - used)} left`}
                          {tagsOver ? ` · ${tags.length} hashtags, ${p.tags} max` : ''}
                        </span>
                      </span>
                      {bar(used, p.max, over)}
                    </li>
                  );
                })}
              </ul>
            </Card>
            {deferred.trim() && (
              <Card title="Seen before “more”">
                <ul className="m-0 flex list-none flex-col p-0" aria-label="Seen before more">
                  {folds.map((p) => {
                    const gs = graphemes(deferred.trim());
                    const cut = gs.length > p.fold!;
                    return (
                      <li key={p.id} data-fold={p.id} className="grid gap-1 border-b border-line px-4 py-2.5 text-sm last:border-b-0 sm:grid-cols-[150px_minmax(0,1fr)]">
                        <span className="text-xs font-medium text-muted">{p.name.replace(/ (caption|post|description)$/, '')} · {p.fold}</span>
                        <span className="whitespace-pre-wrap break-words">
                          {gs.slice(0, p.fold).join('')}
                          {cut && <span className="text-muted">… more</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
          </>
        );
      }}
    />
  );
}
