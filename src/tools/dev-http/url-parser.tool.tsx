import { CalcLayout, CopyBtn, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { parseUrl, type Param, type Parsed } from '../../lib/dev/urls.ts';

function Line({ k, v, id, mono = true }: { k: string; v: string; id: string; mono?: boolean }) {
  return (
    <tr className="border-b border-line last:border-b-0" data-part={id}>
      <th scope="row" className="w-36 px-3.5 py-2 text-left align-top font-normal whitespace-nowrap text-ink2">{k}</th>
      <td className={`px-2 py-2 break-all text-ink ${mono ? 'font-mono text-[13px]' : 'text-[13px]'}`} data-v>
        {v || <span className="text-muted">—</span>}
      </td>
      <td className="w-16 px-2 py-1 text-right align-top">{v && <CopyBtn small label="Copy" text={() => v} />}</td>
    </tr>
  );
}

function Params({ title, list, id }: { title: string; list: Param[]; id: string }) {
  if (!list.length) return null;
  return (
    <section className="card overflow-hidden" data-params={id}>
      <div className="flex items-center border-b border-line px-3.5 py-2">
        <h2 className="m-0 text-[13px] font-semibold">
          {title} · {list.length}
        </h2>
        <span className="ml-auto">
          <CopyBtn small label="Copy as JSON" text={() => JSON.stringify(Object.fromEntries(list.map((p) => [p.key, p.value])), null, 2)} />
        </span>
      </div>
      <table className="w-full border-collapse text-[13px]">
        <tbody>
          {list.map((p, i) => (
            <tr key={i} className="border-b border-line last:border-b-0" data-param={p.key}>
              <th scope="row" className="w-1/3 px-3.5 py-1.5 text-left align-top font-mono font-medium break-all text-ink2">{p.key}</th>
              <td className="px-2 py-1.5 font-mono break-all" data-v>
                {p.bare ? <span className="text-muted">(no value)</span> : p.value || <span className="text-muted">(empty)</span>}
                {p.rawValue !== p.value && !p.bare && <span className="block text-[11.5px] text-muted">as sent: {p.rawValue}</span>}
              </td>
              <td className="w-16 px-2 py-1 text-right align-top">
                <CopyBtn small label="Copy" text={() => p.value} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function read(t: string): { p?: Parsed; error?: string } {
  if (!t.trim()) return {};
  try {
    return { p: parseUrl(t) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export default function UrlParser() {
  const [s, set, reset] = useSaved('dev-url-parse', { text: 'https://user@shop.example.com:8443/en/catalog/red%20shoes?size=42&colour=red&utm_source=news#reviews' });
  const { p, error } = read(s.text);
  const u = p?.url;
  return (
    <CalcLayout onReset={reset} copy={() => (u ? JSON.stringify({ href: u.href, protocol: u.protocol, host: u.host, hostname: u.hostname, port: u.port, pathname: u.pathname, search: u.search, hash: u.hash, params: Object.fromEntries(p!.params.map((q) => [q.key, q.value])) }, null, 2) : '')} copyLabel="Copy as JSON">
      <Inputs cols={1}>
        <TextIn label="Web address" value={s.text} onChange={(text) => set({ text })} mono error={error} placeholder="https://example.com/path?query=1#part" />
      </Inputs>
      {p && u && (
        <>
          {p.warnings.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1.5 rounded-xl bg-warn-soft p-3 text-[13px] text-ink" data-warnings>
              {p.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <section className="card overflow-hidden" data-parts>
            <table className="w-full border-collapse text-[14px]">
              <tbody>
                <Line k="Scheme" v={u.protocol.replace(/:$/, '') + (p.addedScheme ? ' (assumed)' : '')} id="scheme" />
                {(u.username || u.password) && <Line k="User" v={decodeURIComponent(u.username) + (u.password ? ' : ••••' : '')} id="user" />}
                <Line k="Host" v={u.hostname} id="host" />
                {p.hostUnicode !== u.hostname && <Line k="Host as written" v={p.hostUnicode} id="unicode" />}
                <Line k="Port" v={p.port ? `${p.port}${p.portIsDefault ? ' (default)' : ''}` : ''} id="port" />
                <Line k="Path" v={decodeURIComponent(u.pathname)} id="path" />
                {p.segments.length > 1 && <Line k="Path parts" v={p.segments.join('  ›  ')} id="segments" mono={false} />}
                <Line k="Query" v={u.search} id="query" />
                <Line k="Fragment" v={u.hash ? decodeURIComponent(u.hash.slice(1)) : ''} id="hash" />
                <Line k="Origin" v={u.origin} id="origin" />
                <Line k="Full address" v={u.href} id="href" />
              </tbody>
            </table>
          </section>
          <Params title="Query parameters" list={p.params} id="query" />
          <Params title="Parameters after #" list={p.hashParams} id="hash" />
        </>
      )}
    </CalcLayout>
  );
}
