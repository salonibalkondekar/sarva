import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { HEADERS, SECURITY_CHECKS, type HeaderDir, type HeaderGroup, type HeaderRef } from '../../lib/dev/httpref.ts';

const GROUPS: ('All' | HeaderGroup)[] = ['All', 'Caching', 'CORS', 'Security', 'Content', 'Auth', 'Cookies', 'Conditional', 'Connection', 'Client', 'Other'];
const DIR_WORD: Record<HeaderDir, string> = { request: 'request', response: 'response', both: 'both ways' };
const byName = new Map(HEADERS.map((h) => [h.name.toLowerCase(), h]));

function Card({ h }: { h: HeaderRef }) {
  return (
    <li className="flex flex-col gap-1 px-3.5 py-2.5" data-header={h.name}>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-mono text-[14px] font-semibold">{h.name}</span>
        <span className="rounded bg-surface2 px-1.5 py-px text-[11px] font-medium text-muted">{DIR_WORD[h.dir]}</span>
        {h.deprecated && <span className="rounded bg-warn-soft px-1.5 py-px text-[11px] font-medium text-ink">outdated</span>}
      </div>
      <span className="text-[13px] text-ink2">{h.text}</span>
      <code className="font-mono text-[12px] break-all text-muted">{h.example}</code>
    </li>
  );
}

function Explain({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(HTTP\/[\d.]+|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s/i.test(l));
  const pairs = lines.map((l) => {
    const at = l.indexOf(':', l.startsWith(':') ? 1 : 0);
    return at > 0 ? { name: l.slice(0, at).trim(), value: l.slice(at + 1).trim() } : { name: l, value: '' };
  });
  const have = new Map(pairs.map((p) => [p.name.toLowerCase(), p.value]));
  const response = pairs.some((p) => byName.get(p.name.toLowerCase())?.dir === 'response');
  return (
    <>
      <section className="card overflow-hidden" data-explained>
        <ul className="m-0 list-none divide-y divide-line p-0">
          {pairs.map((p, i) => {
            const h = byName.get(p.name.toLowerCase());
            return (
              <li key={i} className="flex flex-col gap-0.5 px-3.5 py-2" data-line={p.name.toLowerCase()}>
                <span className="font-mono text-[13px] break-all">
                  <span className="font-semibold">{p.name}</span>
                  {p.value && <span className="text-ink2">: {p.value}</span>}
                </span>
                <span className={`text-[12.5px] ${h ? 'text-ink2' : 'text-muted'}`}>{h ? h.text : /^x-/i.test(p.name) ? 'A custom header this site or app made up.' : 'Not one Sarva knows.'}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {response && (
        <section className="card flex flex-col gap-1.5 p-3.5" data-security>
          <h2 className="m-0 text-[13px] font-semibold">Security headers</h2>
          {SECURITY_CHECKS.map((c) => {
            const v = have.get(c.name.toLowerCase());
            const frameByCsp = c.name === 'X-Frame-Options' && /frame-ancestors/i.test(have.get('content-security-policy') ?? '');
            const ok = (v !== undefined && (!c.ok || c.ok(v))) || frameByCsp;
            return (
              <p key={c.name} className="m-0 flex items-baseline gap-2 text-[13px]" data-check={c.name} data-ok={ok ? 'yes' : 'no'}>
                <span className={ok ? 'text-accent-strong' : 'text-danger'}>{ok ? '✓' : '✗'}</span>
                <span className="font-mono font-medium">{c.name}</span>
                <span className="text-ink2">{ok ? (frameByCsp ? 'covered by CSP frame-ancestors' : 'present') : v !== undefined ? 'present but weak' : `missing. ${c.why}`}</span>
              </p>
            );
          })}
        </section>
      )}
    </>
  );
}

export default function HttpHeadersReference() {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<'All' | HeaderGroup>('All');
  const [dir, setDir] = useState<'all' | 'request' | 'response'>('all');
  const [mode, setMode] = useState<'browse' | 'explain'>('browse');
  const [pasted, setPasted] = useState('');
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return HEADERS.filter((h) => (group === 'All' || h.group === group) && (dir === 'all' || h.dir === dir || h.dir === 'both') && words.every((w) => `${h.name} ${h.text}`.toLowerCase().includes(w)));
  }, [q, group, dir]);
  return (
    <ToolLayout
      mainLabel="Headers"
      panelTitle="Show"
      panel={
        <>
          <Segmented label="Mode" name="hd-mode" value={mode} onChange={setMode} options={[{ value: 'browse', label: 'Browse' }, { value: 'explain', label: 'Explain mine' }]} />
          {mode === 'browse' && <Segmented label="Sent in" name="hd-dir" columns={3} value={dir} onChange={setDir} options={[{ value: 'all', label: 'All' }, { value: 'request', label: 'Requests' }, { value: 'response', label: 'Responses' }]} />}
        </>
      }
    >
      {mode === 'explain' ? (
        <div className="flex flex-col gap-3">
          <textarea className="field min-h-[160px] resize-y py-2 font-mono text-[12.5px]" aria-label="Headers to explain" placeholder={'Paste headers from your browser’s Network tab or curl -I:\n\ncontent-type: text/html; charset=utf-8\ncache-control: max-age=600'} value={pasted} spellCheck={false} onChange={(e) => setPasted(e.target.value)} />
          {pasted.trim() && <Explain text={pasted} />}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <input className="field h-11 text-[15px]" type="search" aria-label="Search headers" placeholder="Search: cache, cookie, cors…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
            {GROUPS.map((g) => (
              <button key={g} type="button" aria-pressed={group === g} className={`h-8 rounded-full border px-3 text-[13px] ${group === g ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          <section className="card overflow-hidden">
            <ul className="m-0 list-none divide-y divide-line p-0" aria-label="Headers">
              {list.map((h) => (
                <Card key={h.name} h={h} />
              ))}
            </ul>
            {!list.length && <p className="m-0 p-3.5 text-sm text-muted">No header matches that.</p>}
          </section>
        </div>
      )}
    </ToolLayout>
  );
}
