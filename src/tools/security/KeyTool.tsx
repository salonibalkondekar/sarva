import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons, TextField } from '../../ui/fields.tsx';
import { CopyBtn, Pane, saveText } from '../../ui/text/kit.tsx';
import { zipFiles } from '../../lib/zip.ts';
import { downloadBlob } from '../../lib/download.ts';
import {
  jwkAlg,
  jwkThumbprint,
  keyBits,
  lockedPkcs8,
  makeKeyPair,
  pemPrivate,
  pemPublic,
  randomart,
  spkiFingerprint,
  sshFingerprint,
  sshPrivate,
  sshPublic,
  type KeyPair,
  type KeyType,
} from '../../lib/security/keys.ts';
import { refreshIcon } from './gen.tsx';

type Kind = 'ed25519' | 'ecdsa' | 'rsa' | 'x25519';
export type Format = 'pem' | 'pkcs1' | 'jwk' | 'ssh';

interface S {
  kind: Kind;
  curve: 'p256' | 'p384' | 'p521';
  bits: 2048 | 3072 | 4096;
  usage: 'sign' | 'encrypt';
  format: Format;
  comment: string;
  pass: string;
  repeat: string;
}

const typeOf = (s: S): KeyType => (s.kind === 'ecdsa' ? s.curve : s.kind === 'rsa' ? (`rsa${s.bits}` as KeyType) : s.kind);

interface Out {
  priv: string;
  pub: string;
  privName: string;
  pubName: string;
  fp: string;
  art?: string;
}

const keyArea = 'block min-h-[220px] w-full flex-1 resize-none overflow-auto border-0 bg-transparent p-3 font-mono text-[12px] leading-relaxed text-ink outline-none [overflow-wrap:anywhere]';

const SSH_NAME: Record<Kind, string> = { ed25519: 'id_ed25519', ecdsa: 'id_ecdsa', rsa: 'id_rsa', x25519: 'id_x25519' };

async function render(k: KeyPair, s: S): Promise<Out> {
  const usage = k.type === 'ed25519' ? 'sign' : k.type === 'x25519' ? 'encrypt' : s.usage;
  if (s.format === 'ssh') {
    const fp = await sshFingerprint(k);
    const name = SSH_NAME[s.kind];
    return { priv: await sshPrivate(k, s.comment.trim(), s.pass), pub: sshPublic(k, s.comment.trim()) + '\n', privName: name, pubName: `${name}.pub`, fp: fp.text, art: randomart(fp.digest, k.type) };
  }
  if (s.format === 'jwk') {
    const kid = await jwkThumbprint(k.jwkPublic);
    const extra = { kid, use: usage === 'encrypt' ? 'enc' : 'sig', alg: jwkAlg(k.type, usage) };
    return {
      priv: JSON.stringify({ ...k.jwkPrivate, ...extra }, null, 2) + '\n',
      pub: JSON.stringify({ ...k.jwkPublic, ...extra }, null, 2) + '\n',
      privName: 'private.jwk.json',
      pubName: 'public.jwk.json',
      fp: `kid ${kid}`,
    };
  }
  const pkcs1 = s.format === 'pkcs1';
  return {
    priv: s.pass && !pkcs1 ? await lockedPkcs8(k.pkcs8, s.pass) : pemPrivate(k, pkcs1),
    pub: pemPublic(k, pkcs1),
    privName: 'private.pem',
    pubName: 'public.pem',
    fp: `SHA-256 ${await spkiFingerprint(k)}`,
  };
}

export interface KeyToolProps {
  id: string;
  kinds: Kind[];
  formats: { value: Format; label: string }[];
  initial: Partial<S>;
  /** Show the key kind choice (off for the RSA tool). */
  showKind?: boolean;
  /** Draw the ssh-keygen picture. */
  art?: boolean;
}

export default function KeyTool(p: KeyToolProps) {
  const [s, setS] = useState<S>({ kind: 'ed25519', curve: 'p256', bits: 3072, usage: 'sign', format: 'pem', comment: '', pass: '', repeat: '', ...p.initial });
  const set = (patch: Partial<S>) => setS((x) => ({ ...x, ...patch }));
  const [key, setKey] = useState<KeyPair | null>(null);
  const [out, setOut] = useState<Out | null>(null);
  const [busy, setBusy] = useState('');
  const [nonce, setNonce] = useState(0);
  const [error, setError] = useState('');
  const gen = useRef(0);

  const type = typeOf(s);
  const passOk = !s.pass || s.pass === s.repeat;
  const canPass = s.format === 'ssh' || s.format === 'pem';
  const sshOk = s.kind !== 'x25519';

  // A new key only when what kind of key changes; the format is just a different way of writing it.
  useEffect(() => {
    const my = ++gen.current;
    setBusy(type.startsWith('rsa') ? `Making an RSA ${s.bits} key… (this can take a few seconds)` : 'Making a key…');
    setError('');
    makeKeyPair(type, s.usage).then(
      (k) => my === gen.current && (setKey(k), setBusy('')),
      (e) => my === gen.current && (setError(e instanceof Error ? e.message : 'This browser could not make that key.'), setBusy('')),
    );
  }, [type, s.usage, nonce]);

  useEffect(() => {
    // Never leave an older version on screen: while a passphrase is being typed, an unlocked key must not be copied by mistake.
    setOut(null);
    if (!key || key.type !== type || !passOk) return;
    let live = true;
    const t = setTimeout(
      () => {
        if (s.pass && canPass) setBusy('Locking the private key…');
        render(key, { ...s, pass: canPass ? s.pass : '' }).then(
          (o) => live && (setOut(o), setBusy('')),
          (e) => live && (setError(e instanceof Error ? e.message : String(e)), setBusy('')),
        );
      },
      s.pass ? 350 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, s.format, s.comment, s.pass, s.repeat]);

  const ready = out && !busy && passOk;
  const saveBoth = async () => {
    if (!out) return;
    const zip = await zipFiles([
      { name: out.privName, blob: new Blob([out.priv]) },
      { name: out.pubName, blob: new Blob([out.pub]) },
    ]);
    downloadBlob(zip, `${s.format === 'ssh' ? SSH_NAME[s.kind] : 'key-pair'}.zip`);
  };

  const formats = p.formats.filter((f) => (f.value === 'ssh' ? sshOk : f.value === 'pkcs1' ? s.kind === 'rsa' : true));
  useEffect(() => {
    if (!formats.some((f) => f.value === s.format)) set({ format: formats[0].value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.kind]);

  return (
    <ToolLayout
      mainLabel="Keys"
      wide
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!!busy} onClick={() => setNonce((n) => n + 1)}>
            <Icon d={refreshIcon} />
            New key
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!ready} onClick={saveBoth}>
            <Icon d={icons.download} />
            Save both
          </button>
          <CopyBtn primary label="Copy public key" text={() => out?.pub.trim() ?? ''} disabled={!ready} />
        </>
      }
      panelTitle="Key"
      panel={
        <>
          {p.showKind !== false && (
            <Segmented
              label="Kind"
              name="kind"
              columns={p.kinds.length}
              value={s.kind}
              onChange={(kind) => set({ kind })}
              options={p.kinds.map((k) => ({ value: k, label: { ed25519: 'Ed25519', ecdsa: 'ECDSA', rsa: 'RSA', x25519: 'X25519' }[k] }))}
            />
          )}
          {s.kind === 'ecdsa' && <Segmented label="Curve" name="curve" value={s.curve} onChange={(curve) => set({ curve })} options={[{ value: 'p256', label: 'P-256' }, { value: 'p384', label: 'P-384' }, { value: 'p521', label: 'P-521' }]} />}
          {s.kind === 'rsa' && <Segmented label="Size" name="bits" value={s.bits} onChange={(bits) => set({ bits })} options={[{ value: 2048, label: '2048' }, { value: 3072, label: '3072' }, { value: 4096, label: '4096' }]} />}
          {(s.kind === 'rsa' || s.kind === 'ecdsa') && s.format !== 'ssh' && (
            <Segmented label="Use for" name="usage" value={s.usage} onChange={(usage) => set({ usage })} options={[{ value: 'sign', label: 'Signing' }, { value: 'encrypt', label: 'Encryption' }]} />
          )}
          {formats.length > 1 && <Segmented label="Write as" name="format" columns={Math.min(formats.length, 4)} value={s.format} onChange={(format) => set({ format })} options={formats} />}
          {s.format === 'ssh' && <TextField label="Comment" value={s.comment} placeholder="e.g. laptop or you@example.com" onChange={(comment) => set({ comment })} />}
          {canPass ? (
            <>
              <TextField label="Passphrase (optional)" type="password" autoComplete="new-password" value={s.pass} onChange={(pass) => set({ pass })} />
              {s.pass && <TextField label="Repeat passphrase" type="password" autoComplete="new-password" value={s.repeat} error={s.repeat && !passOk ? 'The two don’t match.' : undefined} onChange={(repeat) => set({ repeat })} />}
            </>
          ) : (
            <p className="m-0 text-xs text-muted">{s.format === 'jwk' ? 'JWK keys can’t carry a passphrase.' : 'For a passphrase, write the key as PKCS#8 or OpenSSH.'}</p>
          )}
          {busy && (
            <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
              <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
              {busy}
            </p>
          )}
          {error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
          {p.art && out?.art && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-ink2">Fingerprint picture</span>
              <pre className="card m-0 self-start px-3 py-2 font-mono text-[13px] leading-[1.15]" data-art>{out.art}</pre>
            </div>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink2" data-keyinfo>
        <span className="font-semibold text-ink" data-keytype>{{ ed25519: 'Ed25519', ecdsa: `ECDSA ${s.curve.replace('p', 'P-')}`, rsa: `RSA ${s.bits}`, x25519: 'X25519' }[s.kind]}</span>
        {s.kind !== 'rsa' && <span>{keyBits(type)}-bit</span>}
        {out && <code className="min-w-0 truncate font-mono text-xs text-muted" data-fp>{out.fp}</code>}
      </div>
      <div className="grid min-h-0 flex-1 gap-3" style={{ gridTemplateRows: 'auto minmax(260px, 1fr)' }}>
        <Pane
          title="Public key"
          info="safe to share"
          right={out ? <><CopyBtn small text={() => out.pub.trim()} /><button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => saveText(out.pub, out.pubName)}><Icon d={icons.download} size={14} />Save</button></> : null}
        >
          <textarea aria-label="Public key" readOnly rows={s.format === 'ssh' ? 3 : s.format === 'jwk' ? 9 : s.kind === 'rsa' ? 9 : 4} wrap={s.format === 'jwk' || s.format === 'ssh' ? 'soft' : 'off'} className={`${keyArea} !min-h-0 ${s.format === 'ssh' ? '[overflow-wrap:anywhere]' : ''}`} value={out?.pub ?? ''} spellCheck={false} />
        </Pane>
        <Pane
          title="Private key"
          info={<span className="font-medium text-warn">keep secret{s.pass && canPass ? ' · locked' : ''}</span>}
          right={out ? <><CopyBtn small text={() => out.priv} /><button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => saveText(out.priv, out.privName)}><Icon d={icons.download} size={14} />Save</button></> : null}
        >
          <textarea aria-label="Private key" readOnly wrap={s.format === 'jwk' ? 'soft' : 'off'} className={keyArea} value={out?.priv ?? ''} spellCheck={false} />
        </Pane>
      </div>
    </ToolLayout>
  );
}
