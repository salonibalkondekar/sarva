import { useMemo } from 'react';
import TextTool, { Card, CopyBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fromValue, printJson, toValue } from '../../lib/data/jsonparse.ts';
import { PathError, pathString, query, suggest, type Hit } from '../../lib/dev/jsonpath.ts';
import { JSON_KEY, JSON_PLACEHOLDER, readNode } from './common.tsx';

interface S {
  path: string;
  copy: 'values' | 'paths';
}
const MAX = 500;

function useRun(text: string, path: string) {
  return useMemo(() => {
    if (!text.trim()) return { data: undefined as unknown, hits: [] as Hit[], error: '' };
    const r = readNode(text);
    if ('error' in r) return { data: undefined, hits: [], error: `JSON: ${r.error}` };
    const data = toValue(r.node);
    if (!path.trim()) return { data, hits: [], error: '' };
    try {
      return { data, hits: query(data, path), error: '' };
    } catch (e) {
      return { data, hits: [], error: e instanceof PathError || e instanceof Error ? e.message : 'That path isn’t understood.' };
    }
  }, [text, path]);
}

const show = (v: unknown) => {
  const s = printJson(fromValue(v), { indent: 2, inline: 60 });
  return s.length > 600 ? `${s.slice(0, 600)}…` : s;
};

function Results({ text, s, set }: { text: string; s: S; set: (p: Partial<S>) => void }) {
  const { data, hits, error } = useRun(text, s.path);
  const ideas = useMemo(() => (data === undefined ? [] : suggest(data)), [data]);
  return (
    <Card
      title={error ? 'Path' : `${hits.length.toLocaleString()} match${hits.length === 1 ? '' : 'es'}`}
      right={
        <span className="flex items-center gap-1">
          <CopyBtn small label="Copy" disabled={!hits.length} text={() => (s.copy === 'paths' ? hits.map((h) => pathString(h.path)).join('\n') : printJson(fromValue(hits.map((h) => h.value)), { indent: 2 }))} />
        </span>
      }
    >
      <div className="flex flex-col gap-2 border-b border-line p-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          JSONPath
          <input className="field font-mono text-[13.5px]" value={s.path} spellCheck={false} placeholder="$.store.book[?(@.price < 10)].title" onChange={(e) => set({ path: e.target.value })} aria-label="JSONPath" />
        </label>
        {ideas.length > 0 && (
          <div className="flex flex-wrap gap-1.5" data-ideas>
            {ideas.map((p) => (
              <button key={p} type="button" className="h-7 rounded-md border border-line-strong bg-surface px-2 font-mono text-[12px] text-ink2 hover:text-ink" onClick={() => set({ path: p })}>
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
      {error ? (
        <p role="alert" className="m-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>
      ) : (
        <ol className="m-0 max-h-[520px] list-none overflow-auto p-0" aria-label="Matches" data-hits>
          {hits.slice(0, MAX).map((h, i) => (
            <li key={i} className="flex flex-col gap-1 border-b border-line px-4 py-2 last:border-b-0" data-hit>
              <span className="font-mono text-[12px] text-accent-strong" data-hit-path>{pathString(h.path)}</span>
              <pre className="m-0 font-mono text-[12.5px] whitespace-pre-wrap break-words text-ink" data-hit-value>{show(h.value)}</pre>
            </li>
          ))}
          {hits.length > MAX && <li className="px-4 py-2 text-xs text-muted">…and {(hits.length - MAX).toLocaleString()} more (Copy takes them all)</li>}
          {!hits.length && s.path.trim() && data !== undefined && <li className="px-4 py-3 text-sm text-muted">Nothing matches.</li>}
        </ol>
      )}
    </Card>
  );
}

export default function JsonPathTester() {
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      placeholder={JSON_PLACEHOLDER}
      initial={{ path: '$..*', copy: 'values' }}
      primary={({ deferred, s }) => {
        const r = readNode(deferred);
        let text = '';
        try {
          text = 'error' in r || !s.path.trim() ? '' : printJson(fromValue(query(toValue(r.node), s.path).map((h) => h.value)), { indent: 2 });
        } catch {
          text = '';
        }
        return <CopyBtn primary label="Copy matches" disabled={!text} text={() => text} />;
      }}
      panel={({ s, set }) => <Segmented label="Copy" name="jp-copy" value={s.copy} onChange={(copy) => set({ copy })} options={[{ value: 'values', label: 'Values' }, { value: 'paths', label: 'Paths' }]} />}
      view={({ deferred, s, set }) => <Results text={deferred} s={s} set={set} />}
    />
  );
}
