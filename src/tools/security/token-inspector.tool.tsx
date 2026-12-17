import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { CopyBtn, Pane, areaCls } from '../../ui/text/kit.tsx';
import { CLAIM_NAMES, TIME_CLAIMS, ago, parseToken, timeState, verifyToken, type Token, type Verdict } from '../../lib/security/jwt.ts';

// A sample signed with the secret "sarva-sample-secret", for trying the tool.
const SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGVzIjpbImFkbWluIl0sImlhdCI6MTc2NTI2NzIwMCwiZXhwIjo0MTAyNDQ0ODAwfQ.ViIANVCEVAsGOkF5EKcgRwfMztA5uQHk8p5xwnc31hU';

const pretty = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));

function JsonCard({ title, value, tone }: { title: string; value: unknown; tone: string }) {
  const text = pretty(value);
  return (
    <div className="card flex min-w-0 flex-col overflow-hidden">
      <div className="flex min-h-9 items-center gap-2 border-b border-line px-3 py-1">
        <span className={`h-2.5 w-2.5 rounded-full ${tone}`} aria-hidden="true" />
        <span className="text-[13px] font-semibold">{title}</span>
        <span className="ml-auto">
          <CopyBtn small text={() => text} />
        </span>
      </div>
      <pre className="m-0 max-h-[300px] overflow-auto p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]" data-json={title}>{text}</pre>
    </div>
  );
}

function claimValue(k: string, v: unknown, now: number): string {
  if (TIME_CLAIMS.has(k) && typeof v === 'number') return `${new Date(v * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · ${ago(v, now)}`;
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object' && v !== null) return JSON.stringify(v);
  return String(v);
}

export default function TokenInspector() {
  const [text, setText] = useState('');
  const [key, setKey] = useState('');
  const [b64, setB64] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const now = Date.now();

  const parsed = useMemo((): { tok: Token | null; error: string } => {
    if (!text.trim()) return { tok: null, error: '' };
    try {
      return { tok: parseToken(text), error: '' };
    } catch (e) {
      return { tok: null, error: e instanceof Error ? e.message : 'This isn’t a token.' };
    }
  }, [text]);
  const tok = parsed.tok;
  const alg = String(tok?.header.alg ?? '');
  const hmac = alg.startsWith('HS');

  useEffect(() => {
    setVerdict(null);
    if (!tok || tok.kind !== 'jws' || (!key.trim() && alg !== 'none')) return;
    let live = true;
    const t = setTimeout(() => {
      verifyToken(tok, key, b64).then(
        (v) => live && setVerdict(v),
        (e) => live && setVerdict({ ok: false, note: e instanceof Error ? e.message : 'Could not check the signature.' }),
      );
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [tok, key, b64, alg]);

  const ts = tok?.kind === 'jws' ? timeState(tok.payload, now) : null;
  const claims = tok && tok.payload && typeof tok.payload === 'object' ? Object.entries(tok.payload) : [];

  return (
    <ToolLayout
      mainLabel="Token"
      wide
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => { setText(SAMPLE); setKey('sarva-sample-secret'); setB64(false); }}>
            Try a sample
          </button>
          <CopyBtn primary label="Copy payload" text={() => (tok?.payload ? pretty(tok.payload) : '')} disabled={!tok?.payload} />
        </>
      }
      panelTitle="Check the signature"
      panel={
        tok?.kind === 'jws' ? (
          <>
            <p className="m-0 text-[13px] text-ink2">
              Signed with <span className="font-semibold text-ink" data-alg>{alg || 'unknown'}</span>
              {typeof tok.header.kid === 'string' && <> · key <code className="font-mono text-xs">{tok.header.kid}</code></>}
            </p>
            {alg !== 'none' && (
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                {hmac ? 'Secret' : 'Public key, certificate or JWKS'}
                <textarea className="field resize-y py-2 font-mono text-[12px] leading-relaxed" rows={hmac ? 2 : 7} value={key} spellCheck={false} placeholder={hmac ? 'The shared secret' : '-----BEGIN PUBLIC KEY-----\n…'} onChange={(e) => setKey(e.target.value)} />
              </label>
            )}
            {hmac && <Check label="The secret is Base64" checked={b64} onChange={setB64} />}
            {verdict && (
              <p className={`m-0 flex items-start gap-2 rounded-xl p-3 text-sm font-medium ${verdict.ok ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`} data-verdict={verdict.ok ? 'ok' : 'bad'}>
                <Icon d={verdict.ok ? icons.check : icons.x} />
                {verdict.note}
              </p>
            )}
            <p className="m-0 text-xs text-muted">Reading a token needs no key. Checking that it is genuine does.</p>
          </>
        ) : tok?.kind === 'jwe' ? (
          <p className="m-0 text-[13px] text-ink2">This token is encrypted (JWE). Only the header can be read without its key.</p>
        ) : (
          <p className="m-0 text-[13px] text-muted">Paste a token to check its signature.</p>
        )
      }
    >
      <Pane
        title="Token"
        info={tok ? `${tok.kind === 'jwe' ? 'Encrypted · ' : ''}${tok.parts.map((p) => p.length).join(' · ')} characters` : undefined}
        right={text ? <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => setText('')}><Icon d={icons.x} size={14} />Clear</button> : null}
      >
        <textarea aria-label="Token" className={`${areaCls} !min-h-[110px] font-mono text-[12px] [overflow-wrap:anywhere]`} rows={4} placeholder="Paste a JWT, e.g. eyJhbGciOi…  (a “Bearer ” in front is fine)" value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
      </Pane>
      {parsed.error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{parsed.error}</p>}
      {tok && (
        <>
          {ts && ts.state !== 'none' && (
            <p className={`m-0 self-start rounded-full px-3 py-1 text-[13px] font-semibold ${ts.state === 'ok' ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`} data-time={ts.state}>
              {ts.text}
            </p>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            <JsonCard title="Header" value={tok.header} tone="bg-[#e05d44]" />
            {tok.kind === 'jws' && <JsonCard title="Payload" value={tok.payload} tone="bg-[#7b5cd6]" />}
          </div>
          {claims.length > 0 && (
            <div className="card overflow-hidden">
              <table className="w-full border-collapse text-[13px]" data-claims>
                <tbody>
                  {claims.map(([k, v]) => (
                    <tr key={k} className="border-b border-line last:border-b-0" data-claim={k}>
                      <td className="w-40 px-3 py-1.5 align-top text-muted">
                        {CLAIM_NAMES[k] ?? k}
                        {CLAIM_NAMES[k] && <span className="ml-1 font-mono text-[11px]">{k}</span>}
                      </td>
                      <td className="px-3 py-1.5 [overflow-wrap:anywhere]">{claimValue(k, v, now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </ToolLayout>
  );
}
