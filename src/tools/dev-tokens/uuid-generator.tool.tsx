import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, icons, NumberField } from '../../ui/fields.tsx';
import { CopyBtn, saveText } from '../../ui/text/kit.tsx';
import { inspectUuid, NAMESPACES, styleUuid, uuidBytes, uuidNamed, uuidV1, uuidV4, uuidV6, uuidV7, type UuidStyle } from '../../lib/dev/ids.ts';

type Ver = 'v4' | 'v7' | 'v1' | 'v6' | 'v5' | 'v3';
interface S {
  ver: Ver;
  count: number;
  upper: boolean;
  hyphens: boolean;
  wrap: UuidStyle['wrap'];
  ns: keyof typeof NAMESPACES | 'custom';
  custom: string;
  names: string;
}
const refresh = 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7';
const MAKE = { v4: uuidV4, v7: () => uuidV7(), v1: uuidV1, v6: uuidV6 };

function Inspect() {
  const [text, setText] = useState('');
  const info = text.trim() ? inspectUuid(text) : undefined;
  const rows: [string, string][] = info
    ? [
        ['Kind', info.kind],
        ['Variant', info.variant],
        ...(info.ms !== undefined ? ([['Made at', `${new Date(info.ms).toISOString().replace('Z', `${info.sub && info.sub !== '0000' ? info.sub : ''}Z`)}`]] as [string, string][]) : []),
        ...(info.clockSeq !== undefined ? ([['Clock sequence', String(info.clockSeq)]] as [string, string][]) : []),
        ...(info.node ? ([['Node', `${info.node}${info.nodeRandom ? ' (random, not a real MAC address)' : ' (may be a network card’s MAC address)'}`]] as [string, string][]) : []),
        ...(info.randomBits ? ([['Random bits', String(info.randomBits)]] as [string, string][]) : []),
        ['Standard form', info.canonical],
      ]
    : [];
  return (
    <section className="card flex flex-col gap-2 p-3" data-inspect>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Check a UUID
        <input className="field font-mono" value={text} spellCheck={false} placeholder="Paste a UUID to see its version and, if it has one, when it was made" onChange={(e) => setText(e.target.value)} />
      </label>
      {text.trim() && !info && (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          Not a UUID: it needs 32 hex digits, usually as 8-4-4-4-12.
        </p>
      )}
      {info && (
        <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents" data-info={k}>
              <dt className="text-ink2">{k}</dt>
              <dd className="m-0 font-mono text-ink [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export default function UuidGenerator() {
  const [s, set, reset] = useSaved<S>('dev-uuid', { ver: 'v4', count: 5, upper: false, hyphens: true, wrap: 'none', ns: 'dns', custom: '', names: 'example.com' });
  const [nonce, setNonce] = useState(0);
  const named = s.ver === 'v5' || s.ver === 'v3';
  const nsId = s.ns === 'custom' ? s.custom : NAMESPACES[s.ns];
  const problem = named && !uuidBytes(nsId) ? 'The namespace must itself be a UUID.' : null;
  const values = useMemo(() => {
    if (problem) return [];
    const style: UuidStyle = { upper: s.upper, hyphens: s.hyphens, wrap: s.wrap };
    if (named) {
      return s.names
        .split('\n')
        .filter((n) => n !== '')
        .map((n) => styleUuid(uuidNamed(s.ver === 'v5' ? 5 : 3, nsId, n), style));
    }
    const n = Math.max(1, Math.min(10000, Math.floor(s.count) || 1));
    return Array.from({ length: n }, () => styleUuid(MAKE[s.ver as 'v4'](), style));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, nonce, problem]);
  const all = values.join('\n');
  return (
    <ToolLayout
      mainLabel="UUIDs"
      actions={
        <>
          {!named && (
            <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => setNonce((n) => n + 1)}>
              <Icon d={refresh} />
              New
            </button>
          )}
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!values.length} onClick={() => saveText(all + '\n', 'uuids.txt')}>
            <Icon d={icons.download} />
            Save list
          </button>
          <CopyBtn primary label={values.length === 1 ? 'Copy' : `Copy all ${values.length}`} text={() => all} disabled={!values.length} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <PickGrid
            label="Version"
            value={s.ver}
            onChange={(ver) => set({ ver })}
            options={[
              { value: 'v4', label: 'v4 random' },
              { value: 'v7', label: 'v7 sortable' },
              { value: 'v1', label: 'v1 time' },
              { value: 'v6', label: 'v6 time' },
              { value: 'v5', label: 'v5 from name' },
              { value: 'v3', label: 'v3 from name' },
            ]}
          />
          {named ? (
            <>
              <Segmented label="Namespace" name="uuid-ns" columns={3} value={s.ns} onChange={(ns) => set({ ns })} options={[{ value: 'dns', label: 'DNS' }, { value: 'url', label: 'URL' }, { value: 'oid', label: 'OID' }, { value: 'x500', label: 'X.500' }, { value: 'custom', label: 'Own' }]} />
              {s.ns === 'custom' && (
                <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                  Namespace UUID
                  <input className="field font-mono text-[12.5px]" value={s.custom} spellCheck={false} placeholder="xxxxxxxx-xxxx-…" onChange={(e) => set({ custom: e.target.value })} />
                </label>
              )}
            </>
          ) : (
            <NumberField label="How many" value={s.count} min={1} max={10000} onChange={(count) => set({ count })} />
          )}
          <Check label="Capital letters" checked={s.upper} onChange={(upper) => set({ upper })} />
          <Check label="Hyphens" checked={s.hyphens} onChange={(hyphens) => set({ hyphens })} />
          <Segmented label="Wrap in" name="uuid-wrap" columns={4} value={s.wrap} onChange={(wrap) => set({ wrap })} options={[{ value: 'none', label: 'None' }, { value: 'braces', label: '{ }' }, { value: 'quotes', label: '" "' }, { value: 'urn', label: 'urn:' }]} />
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={reset}>
            Reset options
          </button>
        </>
      }
    >
      {named && (
        <label className="card flex flex-col gap-1.5 p-3 text-[13px] font-medium text-ink2">
          Names, one per line
          <textarea className="field resize-y py-2 font-mono text-[13px]" rows={3} value={s.names} spellCheck={false} onChange={(e) => set({ names: e.target.value })} />
        </label>
      )}
      {problem && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{problem}</p>}
      <div className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
          <span className="text-[13px] font-semibold">{values.length === 1 ? 'Result' : `${values.length.toLocaleString()} results`}</span>
        </div>
        <ol className="m-0 max-h-[calc(100vh-420px)] min-h-[120px] list-none overflow-auto p-0" data-values>
          {values.slice(0, 1000).map((v, i) => (
            <li key={i} className="flex items-center gap-3 border-b border-line px-3 py-1.5 last:border-b-0 hover:bg-surface2">
              <span className="w-10 flex-none text-right text-xs tabular-nums text-muted">{i + 1}</span>
              <code data-value className="min-w-0 flex-1 font-mono text-[15px] select-all [overflow-wrap:anywhere]">{v}</code>
              <CopyBtn small label="Copy" text={() => v} />
            </li>
          ))}
          {values.length > 1000 && <li className="px-3 py-2 text-xs text-muted">The first 1,000 are shown; Copy and Save have all {values.length.toLocaleString()}.</li>}
        </ol>
      </div>
      <Inspect />
    </ToolLayout>
  );
}
