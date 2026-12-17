import { useMemo, useState } from 'react';
import TextTool, { CopyBtn, SaveBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import JsonTree from '../../ui/data/JsonTree.tsx';
import { pathText, printJson, stats, toValue, fromValue, type JNode } from '../../lib/data/jsonparse.ts';
import { queryJson } from '../../lib/data/jsontools.ts';
import { goTo, JSON_KEY, JSON_PLACEHOLDER, Problems, useParsed, where } from './shared.tsx';

function Query({ node }: { node: JNode }) {
  const [q, setQ] = useState('');
  const data = useMemo(() => toValue(node), [node]);
  const res = useMemo(() => {
    if (!q.trim()) return null;
    try {
      return { hits: queryJson(data, q) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'This path is not understood.' };
    }
  }, [data, q]);
  const all = res && 'hits' in res ? res.hits! : [];
  const text = () => printJson(fromValue(all.map((h) => h.value)), { indent: 2 });
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <input aria-label="Path" className="field font-mono text-[13px]" placeholder="e.g. items[*].name or ..price" value={q} onChange={(e) => setQ(e.target.value)} />
      {res && 'error' in res && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{res.error}</p>}
      {res && 'hits' in res && (
        <>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="mr-auto" data-hits>{all.length.toLocaleString()} match{all.length === 1 ? '' : 'es'}</span>
            {all.length > 0 && <CopyBtn small label="Copy as list" text={text} />}
          </div>
          <ol className="card m-0 max-h-[52vh] list-none overflow-auto p-0 font-mono text-[12.5px]" aria-label="Matches">
            {all.slice(0, 500).map((h, i) => (
              <li key={i} className="flex gap-3 border-b border-line/60 px-3 py-1.5 last:border-0" data-hit>
                <span className="w-2/5 flex-none truncate text-muted" title={pathText(h.path)}>{pathText(h.path)}</span>
                <span className="min-w-0 truncate">{JSON.stringify(h.value)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {!q.trim() && <p className="m-0 text-xs text-muted">Pick values out: <code>users[0].email</code>, <code>items[*].price</code>, <code>..id</code> (any depth), <code>list[-1]</code> (last).</p>}
    </div>
  );
}

function Side({ text, setText }: { text: string; setText: (t: string) => void }) {
  const p = useParsed(text);
  const [tab, setTab] = useState<'tree' | 'query'>('tree');
  if (!text.trim()) return <p className="m-0 p-3 text-sm text-muted">Paste or drop JSON on the left. The tree, checks and tools show here.</p>;
  const errors = p.issues.filter((i) => i.severity === 'error');
  const fatal = errors.find((i) => !i.fix);
  const st = p.node ? stats(p.node) : null;
  const apply = (o: Parameters<typeof printJson>[1]) => p.node && setText(printJson(p.node, o) + (o.indent === 0 ? '' : '\n'));
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`mr-auto flex items-center gap-1.5 text-[13px] font-medium ${p.valid ? 'text-accent-strong' : fatal ? 'text-danger' : 'text-warn'}`} data-verdict>
          <span className={`h-2 w-2 rounded-full ${p.valid ? 'bg-accent' : fatal ? 'bg-danger' : 'bg-warn'}`} />
          {p.valid ? `Valid · ${st!.values.toLocaleString()} values, ${st!.depth} deep` : fatal ? 'Not valid' : `${errors.length} mendable mistake${errors.length === 1 ? '' : 's'}`}
        </span>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" disabled={!p.node} onClick={() => apply({ indent: 2 })}>{p.valid ? 'Format' : 'Mend'}</button>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" disabled={!p.node} onClick={() => apply({ indent: 0 })}>Minify</button>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" disabled={!p.node} onClick={() => apply({ indent: 2, sortKeys: true })}>Sort keys</button>
      </div>
      {fatal && (
        <button type="button" role="alert" className="m-0 rounded-xl border-0 bg-danger-soft p-3 text-left text-sm font-medium text-danger" onClick={() => goTo('JSON', fatal.at, fatal.at + 1)}>
          {where(fatal)}: {fatal.text}
        </button>
      )}
      {!fatal && p.issues.length > 0 && <Problems issues={p.issues} label="JSON" max={50} />}
      {p.node && (
        <>
          <Segmented label="View" name="studio-tab" value={tab} onChange={setTab} options={[{ value: 'tree', label: 'Tree' }, { value: 'query', label: 'Pick by path' }]} />
          {tab === 'tree' ? <JsonTree node={p.node} height="calc(100vh - 360px)" onPick={(_, n) => goTo('JSON', n.at, n.end)} /> : <Query node={p.node} />}
        </>
      )}
    </>
  );
}

export default function JsonStudio() {
  return (
    <TextTool<Record<string, never>>
      mono
      wide
      storageKey={JSON_KEY}
      inputLabel="JSON"
      placeholder={JSON_PLACEHOLDER}
      initial={{}}
      view={({ deferred, setText }) => <Side text={deferred} setText={setText} />}
      actions={({ text }) => <SaveBtn text={() => text} name="data.json" type="application/json" disabled={!text.trim()} />}
      primary={({ text }) => <CopyBtn primary label="Copy JSON" text={() => text} disabled={!text.trim()} />}
    />
  );
}
