import Segmented from '../../ui/Segmented.tsx';
import { TextField } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { randomBytes, toBase32, toBase64, toHex } from '../../lib/security/random.ts';

type Fmt = 'hex' | 'b64' | 'b64url' | 'b32';
interface S {
  count: number;
  bits: number;
  fmt: Fmt;
  wrap: 'key' | 'env' | 'json';
  name: string;
  prefix: string;
}

export function encode(b: Uint8Array, fmt: Fmt): string {
  return fmt === 'hex' ? toHex(b) : fmt === 'b64' ? toBase64(b) : fmt === 'b64url' ? toBase64(b, { url: true }) : toBase32(b);
}

function make(s: S): string {
  const key = s.prefix + encode(randomBytes(s.bits / 8), s.fmt);
  const name = s.name.trim() || 'SECRET_KEY';
  if (s.wrap === 'env') return `${name}=${key}`;
  if (s.wrap === 'json') return JSON.stringify({ [name]: key });
  return key;
}

const PICKS: { label: string; set: Partial<S> }[] = [
  { label: 'Signing token secret', set: { bits: 256, fmt: 'b64url', prefix: '' } },
  { label: 'AES-256 key', set: { bits: 256, fmt: 'hex', prefix: '' } },
  { label: 'Session secret', set: { bits: 256, fmt: 'b64', prefix: '' } },
  { label: 'API key', set: { bits: 192, fmt: 'b64url', prefix: 'sk_' } },
];

export default function SecretKeyGenerator() {
  return (
    <GenTool<S>
      id="secret-key"
      initial={{ count: 1, bits: 256, fmt: 'hex', wrap: 'key', name: 'SECRET_KEY', prefix: '' }}
      make={make}
      bits={(s) => s.bits}
      saveName="secret-keys.txt"
      long
      panel={({ s, set }) => (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink2">Quick picks</span>
            <div className="flex flex-wrap gap-1.5">
              {PICKS.map((p) => (
                <button key={p.label} type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => set(p.set)}>{p.label}</button>
              ))}
            </div>
          </div>
          <Segmented label="Size" name="bits" columns={5} value={s.bits} onChange={(bits) => set({ bits })} options={[128, 192, 256, 384, 512].map((v) => ({ value: v, label: String(v) }))} />
          <Segmented label="Written as" name="fmt" columns={2} value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'hex', label: 'Hex' }, { value: 'b64', label: 'Base64' }, { value: 'b64url', label: 'Base64 URL' }, { value: 'b32', label: 'Base32' }]} />
          <TextField label="Start with" value={s.prefix} placeholder="e.g. sk_live_" onChange={(prefix) => set({ prefix })} />
          <Segmented label="Ready to paste as" name="wrap" columns={3} value={s.wrap} onChange={(wrap) => set({ wrap })} options={[{ value: 'key', label: 'Key only' }, { value: 'env', label: '.env line' }, { value: 'json', label: 'JSON' }]} />
          {s.wrap !== 'key' && <TextField label="Name" value={s.name} onChange={(name) => set({ name })} />}
        </>
      )}
    />
  );
}
