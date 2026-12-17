import TextTool, { Card, CopyBtn, fmt, SaveBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { platform, PLATFORMS, splitThread } from '../../lib/social/text.ts';

interface S {
  where: string;
  number: 'end' | 'start' | 'none';
  paragraphs: boolean;
}

const posts = (t: string, s: S) => {
  const p = platform(s.where);
  return splitThread(t, { max: p.max, count: p.count, number: s.number, paragraphs: s.paragraphs });
};

export default function ThreadSplitter() {
  return (
    <TextTool<S>
      storageKey="sarva:social-thread"
      placeholder="Paste the long text to turn into a thread. A line of --- starts a new post."
      initial={{ where: 'x', number: 'end', paragraphs: false }}
      actions={({ deferred, s }) => <SaveBtn text={() => posts(deferred, s).join('\n\n')} name="thread.txt" disabled={!deferred.trim()} />}
      primary={({ deferred, s }) => <CopyBtn primary label="Copy all" disabled={!deferred.trim()} text={() => posts(deferred, s).join('\n\n')} />}
      panel={({ s, set }) => (
        <>
          <Segmented label="For" name="th-where" value={s.where} onChange={(where) => set({ where })} options={PLATFORMS.filter((p) => p.thread).map((p) => ({ value: p.id, label: p.id === 'x' ? 'X' : p.name }))} />
          <Segmented label="Numbers" name="th-num" value={s.number} onChange={(number) => set({ number })} options={[{ value: 'end', label: 'At the end' }, { value: 'start', label: 'At the start' }, { value: 'none', label: 'None' }]} />
          <Check label="New post for each paragraph" checked={s.paragraphs} onChange={(paragraphs) => set({ paragraphs })} />
        </>
      )}
      view={({ deferred, s }) => {
        const p = platform(s.where);
        const list = posts(deferred, s);
        if (!list.length) return null;
        return (
          <Card title={`${list.length} post${list.length === 1 ? '' : 's'}`}>
            <ol className="m-0 flex list-none flex-col p-0" aria-label="Posts" data-posts>
              {list.map((t, i) => {
                const n = p.count(t);
                return (
                  <li key={i} data-post={i + 1} className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-b-0">
                    <span className="w-5 flex-none pt-0.5 text-right text-xs font-semibold tabular-nums text-muted">{i + 1}</span>
                    <p className="m-0 min-w-0 flex-1 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">{t}</p>
                    <span className="flex flex-none flex-col items-end gap-1">
                      <span className={`text-xs tabular-nums ${n > p.max ? 'font-semibold text-danger' : 'text-muted'}`} data-count>
                        {fmt(n)} / {fmt(p.max)}
                      </span>
                      <CopyBtn small text={() => t} />
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>
        );
      }}
    />
  );
}
