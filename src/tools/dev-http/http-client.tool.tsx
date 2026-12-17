import { useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { CopyBtn, saveText } from '../../ui/text/kit.tsx';
import { formatBytes } from '../../lib/format.ts';
import { RequestForm, RequestOptions, toReq, useRequestForm } from './common.tsx';

interface Res {
  status: number;
  statusText: string;
  ms: number;
  bytes: number;
  type: string;
  headers: [string, string][];
  body: string;
  pretty: string;
  redirected: boolean;
  finalUrl: string;
}

const tone = (s: number) => (s < 300 ? 'bg-accent-soft text-accent-strong' : s < 400 ? 'bg-surface2 text-ink' : 'bg-danger-soft text-danger');

export default function HttpClient() {
  const [f, set, reset] = useRequestForm();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'body' | 'headers'>('body');
  const abort = useRef<AbortController | null>(null);
  let host = '';
  try {
    host = new URL(f.url).host;
  } catch {
    /* not yet */
  }

  const send = async () => {
    const r = toReq(f);
    setError('');
    setRes(null);
    if (!host) return setError('Type a full address, starting with https://.');
    if (r.body.kind === 'multipart' && r.body.parts.some((p) => p.file)) return setError('Files (@path) can’t be read from here. Send values only, or use the code generators.');
    const headers = new Headers();
    for (const [k, v] of r.headers) headers.append(k, v);
    if (r.auth) headers.set('Authorization', `Basic ${btoa(`${r.auth.user}:${r.auth.pass}`)}`);
    let body: BodyInit | undefined;
    if (r.body.kind === 'raw') body = r.body.text;
    if (r.body.kind === 'form') body = new URLSearchParams(r.body.fields);
    if (r.body.kind === 'multipart') {
      const fd = new FormData();
      for (const p of r.body.parts) fd.append(p.name, p.value);
      body = fd;
    }
    const ctl = new AbortController();
    abort.current = ctl;
    const timer = r.timeout ? setTimeout(() => ctl.abort(), r.timeout * 1000) : undefined;
    setBusy(true);
    const t0 = performance.now();
    try {
      const resp = await fetch(r.url, { method: r.method, headers, body: r.method === 'GET' || r.method === 'HEAD' ? undefined : body, redirect: r.follow ? 'follow' : 'manual', credentials: 'omit', signal: ctl.signal, cache: 'no-store' });
      const buf = new Uint8Array(await resp.arrayBuffer());
      const ms = performance.now() - t0;
      const type = resp.headers.get('content-type') ?? '';
      const text = new TextDecoder().decode(buf);
      let pretty = text;
      if (/json/i.test(type) || /^\s*[{[]/.test(text)) {
        try {
          pretty = JSON.stringify(JSON.parse(text), null, 2);
        } catch {
          /* as sent */
        }
      }
      setRes({ status: resp.status, statusText: resp.statusText, ms, bytes: buf.length, type, headers: [...resp.headers.entries()], body: text, pretty, redirected: resp.redirected, finalUrl: resp.url });
      if (resp.type === 'opaqueredirect') setError('The server answered with a redirect. Turn on “Follow redirects” to go after it.');
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      if ((e as Error).name === 'AbortError') setError(r.timeout && ms >= r.timeout * 1000 - 50 ? `No answer within ${r.timeout} s.` : 'Stopped.');
      else setError(`The browser couldn’t read an answer from ${host}. Most often the site doesn’t allow other web pages to call it (CORS), or it is offline or blocks this address. A tool outside the browser, like cURL, isn’t limited by CORS: the code generators write the command for you.`);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      mainLabel="Request"
      wide
      actions={
        busy ? (
          <button type="button" className="btn btn-ghost" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={send} disabled={!f.url.trim()}>
            <Icon d="M5 12h14M13 6l6 6-6 6" />
            Send
          </button>
        )
      }
      panelTitle="Options"
      panel={
        <>
          <RequestOptions f={f} set={set} insecure={false} />
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={reset}>
            Start over
          </button>
        </>
      }
    >
      <p className="m-0 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-ink" data-sends>
        This one sends your request: when you press Send, your browser contacts {host || 'the address you type'} directly. Sarva sees none of it.
      </p>
      <div className="grid gap-3 xl:grid-cols-2">
        <RequestForm f={f} set={set} />
        <div className="flex min-w-0 flex-col gap-3">
          {busy && <p className="m-0 card p-3 text-sm text-muted">Waiting for {host}…</p>}
          {error && (
            <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">
              {error}
            </p>
          )}
          {res && (
            <section className="card flex min-w-0 flex-col overflow-hidden" data-response>
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
                <span className={`rounded-md px-2 py-0.5 font-mono text-[13px] font-semibold ${tone(res.status)}`} data-status>
                  {res.status} {res.statusText}
                </span>
                <span className="text-xs text-muted">
                  {Math.round(res.ms)} ms · {formatBytes(res.bytes)}
                  {res.redirected ? ' · redirected' : ''}
                </span>
                <span className="ml-auto flex gap-1">
                  <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => saveText(res.body, /json/i.test(res.type) ? 'response.json' : 'response.txt')}>
                    <Icon d={icons.download} size={14} />
                    Save
                  </button>
                  <CopyBtn small text={() => (view === 'body' ? res.pretty : res.headers.map(([k, v]) => `${k}: ${v}`).join('\n'))} />
                </span>
              </div>
              <div className="px-3 pt-2">
                <Segmented label="Show" name="rs-view" hideLabel value={view} onChange={setView} options={[{ value: 'body', label: 'Body' }, { value: 'headers', label: `Headers (${res.headers.length})` }]} />
              </div>
              {view === 'body' ? (
                <pre className="m-0 max-h-[60vh] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-words" data-body>
                  {res.pretty || <span className="text-muted">(empty)</span>}
                </pre>
              ) : (
                <table className="m-3 border-collapse text-[12.5px]" data-headers>
                  <tbody>
                    {res.headers.map(([k, v]) => (
                      <tr key={k} className="border-b border-line last:border-b-0">
                        <th scope="row" className="py-1 pr-3 text-left align-top font-mono font-medium whitespace-nowrap text-ink2">{k}</th>
                        <td className="py-1 font-mono break-all">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {view === 'headers' && <p className="m-0 px-3.5 pb-3 text-xs text-muted">Browsers only show the headers a site chooses to share with other pages.</p>}
            </section>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
