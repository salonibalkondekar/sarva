import { useEffect, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { CopyBtn, Pane, areaCls, saveText } from '../../ui/text/kit.tsx';
import { JWT_ALGS, makeJwtKeys, signJwt, SignError, type JwtAlg } from '../../lib/dev/jwtsign.ts';
import { parseToken, verifyToken } from '../../lib/security/jwt.ts';
import { randomBytes, toBase64 } from '../../lib/security/random.ts';
import { uuidV4 } from '../../lib/dev/ids.ts';

interface S {
  alg: JwtAlg;
  payload: string;
  b64: boolean;
  kid: string;
}
/** Secrets and private keys live only in memory, never in storage. */
interface Keys {
  secret: string;
  privateKey: string;
}
interface Made {
  publicPem: string;
  jwks: string;
}

const now = () => Math.floor(Date.now() / 1000);
const START = `{\n  "sub": "user-123",\n  "name": "Asha Rao",\n  "role": "admin"\n}`;
const QUICK: { label: string; claim: string; value: () => unknown }[] = [
  { label: 'Issued now', claim: 'iat', value: now },
  { label: 'Expires 1 h', claim: 'exp', value: () => now() + 3600 },
  { label: 'Expires 1 day', claim: 'exp', value: () => now() + 86400 },
  { label: 'Expires 30 days', claim: 'exp', value: () => now() + 30 * 86400 },
  { label: 'Not before now', claim: 'nbf', value: now },
  { label: 'Random ID', claim: 'jti', value: uuidV4 },
];
const TONES = ['text-[#c2410c]', 'text-[#7b5cd6]', 'text-[#0f7b6c]'];

export default function JwtGenerator() {
  const [saved, setSaved, resetSaved] = useSaved<S>('dev-jwt', { alg: 'HS256', payload: START, b64: false, kid: '' });
  // a fresh secret each visit, held in memory only, so the page opens with a working token
  const fresh = (): Keys => ({ secret: toBase64(randomBytes(32)), privateKey: '' });
  const [keys, setKeys] = useState<Keys>(fresh);
  const s = { ...saved, ...keys };
  const set = (p: Partial<S & Keys>) => {
    const { secret, privateKey, ...rest } = p;
    if (secret !== undefined || privateKey !== undefined) setKeys((k) => ({ secret: secret ?? k.secret, privateKey: privateKey ?? k.privateKey }));
    if (Object.keys(rest).length) setSaved(rest);
  };
  const reset = () => {
    resetSaved();
    setKeys(fresh());
  };
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ token: string; error: string; ok?: boolean }>({ token: '', error: '' });
  const hmac = s.alg.startsWith('HS');

  let payload: unknown;
  let jsonError = '';
  try {
    payload = JSON.parse(s.payload || '{}');
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) jsonError = 'The payload must be a JSON object: { … }.';
  } catch (e) {
    jsonError = `The payload isn’t valid JSON: ${(e as Error).message.replace(/^JSON\.parse: /, '')}`;
  }

  useEffect(() => {
    if (jsonError) return setOut({ token: '', error: jsonError });
    let live = true;
    const key = hmac ? s.secret : s.privateKey;
    const t = setTimeout(async () => {
      try {
        const token = await signJwt(s.alg, s.kid ? { kid: s.kid } : {}, payload, key, s.b64);
        const check = hmac ? key : made?.jwks;
        const ok = check ? (await verifyToken(parseToken(token), check, s.b64)).ok : undefined;
        if (live) setOut({ token, error: '', ok });
      } catch (e) {
        if (live) setOut({ token: '', error: e instanceof SignError ? e.message : e instanceof Error ? e.message : String(e) });
      }
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.alg, s.payload, s.secret, s.b64, s.privateKey, s.kid, made, jsonError]);

  const addClaim = (claim: string, value: unknown) => {
    if (jsonError) return;
    set({ payload: JSON.stringify({ ...(payload as object), [claim]: value }, null, 2) });
  };
  const newPair = async () => {
    setBusy(true);
    try {
      const k = await makeJwtKeys(s.alg);
      setMade({ publicPem: k.publicPem, jwks: k.jwks });
      set({ privateKey: k.privatePem, kid: k.kid });
    } finally {
      setBusy(false);
    }
  };
  const parts = out.token.split('.');

  return (
    <ToolLayout
      mainLabel="JWT"
      wide
      actions={<CopyBtn primary label="Copy token" disabled={!out.token} text={() => out.token} />}
      panelTitle="Signing"
      panel={
        <>
          <PickGrid label="Algorithm" columns={3} value={s.alg} onChange={(alg) => { set({ alg }); setOut({ token: '', error: '' }); if (!alg.startsWith(s.alg.slice(0, 2)) || alg === 'EdDSA' || s.alg === 'EdDSA' || alg.startsWith('ES')) setMade(null); }} options={JWT_ALGS.map((a) => ({ value: a, label: a }))} />
          {hmac ? (
            <>
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                Secret
                <textarea className="field resize-y py-2 font-mono text-[12.5px]" rows={2} value={s.secret} spellCheck={false} placeholder="The shared secret" onChange={(e) => set({ secret: e.target.value })} />
              </label>
              <div className="flex items-center gap-3">
                <Check label="The secret is Base64" checked={s.b64} onChange={(b64) => set({ b64 })} />
                <button type="button" className="ml-auto text-[13px] font-medium text-accent-strong underline" onClick={() => set({ secret: toBase64(randomBytes(Number(s.alg.slice(2)) / 8)), b64: true })}>
                  Random secret
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                Private key
                <textarea className="field resize-y py-2 font-mono text-[11.5px] leading-snug" rows={6} value={s.privateKey} spellCheck={false} placeholder={'-----BEGIN PRIVATE KEY-----\n… or a private JWK'} onChange={(e) => { set({ privateKey: e.target.value }); setMade(null); }} />
              </label>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={newPair}>
                {busy ? 'Making keys…' : `Make a new ${s.alg} key pair`}
              </button>
            </>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Key ID (kid)
            <input className="field font-mono text-[13px]" value={s.kid} spellCheck={false} placeholder="Optional" onChange={(e) => set({ kid: e.target.value })} />
          </label>
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => { reset(); setMade(null); }}>
            Reset
          </button>
        </>
      }
    >
      <Pane title="Payload" info="claims as JSON">
        <textarea aria-label="Payload" className={`${areaCls} !min-h-[200px] font-mono text-[13px]`} value={s.payload} spellCheck={false} onChange={(e) => set({ payload: e.target.value })} />
      </Pane>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Add a claim">
        {QUICK.map((q) => (
          <button key={q.label} type="button" disabled={!!jsonError} className="h-8 rounded-full border border-line-strong bg-surface px-3 text-[13px] whitespace-nowrap text-ink2 hover:text-ink disabled:opacity-50" onClick={() => addClaim(q.claim, q.value())}>
            + {q.label}
          </button>
        ))}
      </div>
      {out.error ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">
          {out.error}
        </p>
      ) : (
        out.token && (
          <section className="card flex flex-col overflow-hidden" data-token>
            <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
              <span className="text-[13px] font-semibold">Token</span>
              <span className="text-xs text-muted">{out.token.length.toLocaleString()} characters</span>
              {out.ok !== undefined && (
                <span className={`flex items-center gap-1 text-xs font-semibold ${out.ok ? 'text-accent-strong' : 'text-danger'}`} data-verified={out.ok ? 'yes' : 'no'}>
                  <Icon d={out.ok ? icons.check : icons.x} size={14} />
                  {out.ok ? (hmac ? 'Checks out with the secret' : 'Checks out with the public key') : 'Doesn’t check out'}
                </span>
              )}
              <span className="ml-auto">
                <CopyBtn small text={() => out.token} />
              </span>
            </div>
            <p className="m-0 p-3.5 font-mono text-[13px] leading-relaxed break-all" aria-label="Token">
              {parts.map((p, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-muted">.</span>}
                  <span className={TONES[i]}>{p}</span>
                </span>
              ))}
            </p>
          </section>
        )
      )}
      {made && !hmac && (
        <div className="grid gap-3 xl:grid-cols-2" data-public>
          {[
            ['Public key (PEM)', made.publicPem, 'public.pem'],
            ['JWKS for your server', made.jwks, 'jwks.json'],
          ].map(([title, text, name]) => (
            <section key={name} className="card flex min-w-0 flex-col overflow-hidden">
              <div className="flex min-h-10 items-center gap-2 border-b border-line px-3 py-1.5">
                <span className="text-[13px] font-semibold">{title}</span>
                <span className="ml-auto flex gap-1">
                  <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => saveText(text, name)}>
                    <Icon d={icons.download} size={14} />
                    Save
                  </button>
                  <CopyBtn small text={() => text} />
                </span>
              </div>
              <pre className="m-0 max-h-[220px] overflow-auto p-3 font-mono text-[11.5px] leading-snug whitespace-pre-wrap break-all">{text}</pre>
            </section>
          ))}
        </div>
      )}
    </ToolLayout>
  );
}
