import { useEffect, useMemo, useState } from 'react';
import type { ToolProps } from '../ToolHost.tsx';
import TextTool, { Card } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { formatBytes } from '../../lib/format.ts';
import * as C from '../../lib/dev/codecs.ts';

type Codec = 'base64' | 'base32' | 'hex' | 'binary' | 'decimal' | 'octal' | 'url' | 'html' | 'uesc' | 'cp' | 'rot';
type Dir = 'auto' | 'enc' | 'dec';

const SLUGS: Record<string, { codec: Codec; dir: Dir }> = {
  'base64-encoder': { codec: 'base64', dir: 'enc' },
  'base64-decoder': { codec: 'base64', dir: 'dec' },
  'url-encoder': { codec: 'url', dir: 'enc' },
  'url-decoder': { codec: 'url', dir: 'dec' },
  'html-encoder': { codec: 'html', dir: 'enc' },
  'html-decoder': { codec: 'html', dir: 'dec' },
  'hex-encoder': { codec: 'hex', dir: 'enc' },
  'hex-decoder': { codec: 'hex', dir: 'dec' },
  'binary-converter': { codec: 'binary', dir: 'auto' },
  'ascii-converter': { codec: 'decimal', dir: 'auto' },
  'octal-converter': { codec: 'octal', dir: 'auto' },
  'unicode-escape-converter': { codec: 'uesc', dir: 'auto' },
  'code-point-converter': { codec: 'cp', dir: 'auto' },
  base32: { codec: 'base32', dir: 'auto' },
  rot13: { codec: 'rot', dir: 'enc' },
};

const BYTES: Codec[] = ['base64', 'base32', 'hex'];

interface FileIn {
  name: string;
  type: string;
  bytes: Uint8Array;
}
interface S {
  dir: Dir;
  file: FileIn | null;
  urlSafe: boolean;
  pad: boolean;
  wrap: boolean;
  dataUrl: boolean;
  b32: C.B32Kind;
  sep: string;
  prefix: string;
  upper: boolean;
  unit: 'bytes' | 'points';
  url: C.UrlMode;
  plus: boolean;
  htmlWhich: C.HtmlOpts['which'];
  htmlStyle: C.HtmlOpts['style'];
  esc: C.EscStyle;
  escAll: boolean;
  cpFormat: C.CpFormat;
  cpSep: string;
  rot: C.RotKind;
  shift: number;
}

/** Does this text look already encoded (so Auto should decode it)? */
function looksEncoded(codec: Codec, t: string): boolean {
  const s = t.trim();
  if (!s) return false;
  switch (codec) {
    case 'binary':
      return /^[01\s,]+$/.test(s) && s.replace(/[^01]/g, '').length >= 8;
    case 'decimal':
      return /^[\d\s,;]+$/.test(s);
    case 'octal':
      return /^[0-7\s,\\]+$/.test(s) && /\d{3}/.test(s);
    case 'uesc':
      return /\\u[0-9a-f{]|\\x[0-9a-f]{2}|\\U[0-9a-f]{8}|&#x?[0-9a-f]+;/i.test(s);
    case 'cp':
      return /^(?:\s*(?:U\+|0x)[0-9a-f]{1,6}[\s,;]*)+$/i.test(s);
    case 'base32':
      return /^[A-Z2-7]+=*$/.test(s.replace(/\s/g, '')) && s.replace(/\s|=/g, '').length >= 8;
    default:
      return false;
  }
}

type Out = { text: string; info?: string; error?: string; bytes?: Uint8Array; mime?: string };

function run(codec: Codec, dir: 'enc' | 'dec', text: string, s: S): Out {
  const src = s.file && dir === 'enc' ? s.file.bytes : null;
  const bytesIn = () => src ?? C.utf8(text);
  const fromBytes = (b: Uint8Array, mime?: string): Out => {
    const t = C.asText(b);
    if (t !== null) return { text: t };
    const kind = C.sniff(b);
    return { text: C.hexDump(b), info: `${kind.name} · ${formatBytes(b.length)}`, bytes: b, mime: mime ?? kind.mime };
  };
  switch (codec) {
    case 'base64':
      if (dir === 'enc') return { text: (s.dataUrl && s.file ? `data:${s.file.type || 'application/octet-stream'};base64,` : '') + C.b64encode(bytesIn(), s) };
      return (({ bytes, mime }) => fromBytes(bytes, mime))(C.b64decode(text));
    case 'base32':
      return dir === 'enc' ? { text: C.b32encode(bytesIn(), s.b32, s.pad) } : fromBytes(C.b32decode(text, s.b32));
    case 'hex':
      if (dir === 'enc') {
        const b = bytesIn();
        return { text: [...b].map((x) => s.prefix + x.toString(16).padStart(2, '0')).join(s.sep)[s.upper ? 'toUpperCase' : 'toLowerCase']().replace(/0X/g, '0x').replace(/\\X/g, '\\x') };
      }
      return fromBytes(C.fromNumbers(text, { base: 16, unit: 'bytes' }) as Uint8Array);
    case 'binary':
    case 'decimal':
    case 'octal': {
      const base = codec === 'binary' ? 2 : codec === 'octal' ? 8 : 10;
      if (dir === 'enc') return { text: C.toNumbers(text, { base, unit: s.unit, sep: s.sep }) };
      const r = C.fromNumbers(text, { base, unit: s.unit });
      return typeof r === 'string' ? { text: r } : fromBytes(r);
    }
    case 'url':
      if (dir === 'enc') return { text: C.urlEncode(text, s.url) };
      return (({ text: t, bad }) => ({ text: t, info: bad ? `${bad} broken sequence${bad === 1 ? '' : 's'} left as they were` : undefined }))(C.urlDecode(text, s.plus));
    case 'html':
      return { text: dir === 'enc' ? C.htmlEncode(text, { which: s.htmlWhich, style: s.htmlStyle }) : C.htmlDecode(text) };
    case 'uesc':
      return { text: dir === 'enc' ? C.unicodeEscape(text, s.esc, s.escAll) : C.unicodeUnescape(text, s.esc === 'css') };
    case 'cp':
      return { text: dir === 'enc' ? C.toCodePoints(text, s.cpFormat, s.cpSep) : C.fromCodePoints(text, s.cpFormat) };
    case 'rot':
      return { text: C.rot(text, s.rot, dir === 'dec' ? -s.shift : s.shift) };
  }
}

function BinaryCard({ bytes, mime, name }: { bytes: Uint8Array; mime: string; name: string }) {
  const kind = C.sniff(bytes);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!mime.startsWith('image/')) return;
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes, mime]);
  return (
    <Card title="Decoded file" right={<button type="button" className="btn h-8" onClick={() => downloadBlob(new Blob([bytes as BlobPart], { type: mime }), `${name}.${kind.ext}`)}>Save file</button>}>
      <div className="flex items-center gap-4 p-4" data-binary>
        {url && <img src={url} alt="Decoded" className="max-h-40 max-w-[240px] rounded border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:12px_12px]" />}
        <p className="m-0 text-sm text-ink2">
          {kind.name} · {formatBytes(bytes.length)}
        </p>
      </div>
    </Card>
  );
}

export default function CodecTool({ slug }: ToolProps) {
  const cfg = SLUGS[slug] ?? SLUGS['base64-encoder'];
  const { codec } = cfg;
  const initial: S = useMemo(
    () => ({ dir: cfg.dir, file: null, urlSafe: false, pad: true, wrap: false, dataUrl: false, b32: 'rfc', sep: codec === 'hex' ? '' : ' ', prefix: '', upper: false, unit: 'bytes', url: 'component', plus: false, htmlWhich: 'basic', htmlStyle: 'named', esc: 'js', escAll: false, cpFormat: 'U+', cpSep: ' ', rot: 'rot13', shift: 13 }),
    [cfg.dir, codec],
  );
  const calc = (text: string, s: S): Out => {
    if (!text && !(s.file && s.dir !== 'dec')) return { text: '' };
    const dir = s.dir === 'auto' ? (looksEncoded(codec, text) ? 'dec' : 'enc') : s.dir;
    try {
      const r = run(codec, dir, text, s);
      if (s.dir === 'auto' && text.trim()) r.info = r.info ?? (dir === 'dec' ? 'Looked encoded, so decoded' : 'Encoded');
      if (s.file && dir === 'enc') r.info = `${s.file.name} · ${formatBytes(s.file.bytes.length)} → ${r.text.length.toLocaleString()} characters`;
      return r;
    } catch (e) {
      return { text: '', error: e instanceof C.CodecError ? e.message : e instanceof Error ? e.message : 'That couldn’t be read.' };
    }
  };
  const rotOnly = codec === 'rot';
  return (
    <TextTool<S>
      initial={initial}
      mono={codec !== 'rot' && codec !== 'html'}
      placeholder={BYTES.includes(codec) && cfg.dir === 'enc' ? 'Type or paste text, or drop any file to encode it…' : undefined}
      openLabel={BYTES.includes(codec) ? 'Open file' : undefined}
      onFiles={
        BYTES.includes(codec)
          ? async (files, set) => {
              const f = files[0];
              if (!f) return;
              set({ file: { name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) }, dir: 'enc' });
            }
          : undefined
      }
      output={(t, s) => {
        const r = calc(t, s);
        return { text: r.text, info: r.info, error: r.error };
      }}
      saveName={(s) => (s.dir === 'dec' ? 'decoded.txt' : `${codec}.txt`)}
      top={({ s, set }) =>
        s.file ? (
          <p className="m-0 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-[13px] text-ink" data-file-note>
            Encoding the file {s.file.name} ({formatBytes(s.file.bytes.length)}), not the text box.
            <button type="button" className="ml-auto font-medium text-accent-strong underline" onClick={() => set({ file: null })}>
              Use the text instead
            </button>
          </p>
        ) : null
      }
      view={({ deferred, s }) => {
        const r = calc(deferred, s);
        return r.bytes ? <BinaryCard bytes={r.bytes} mime={r.mime ?? 'application/octet-stream'} name="decoded" /> : null;
      }}
      panel={({ s, set }) => {
        const enc = s.dir !== 'dec';
        return (
          <>
            {!rotOnly && <Segmented label="Direction" name="cd-dir" value={s.dir} onChange={(dir) => set({ dir })} options={[...(cfg.dir === 'auto' ? [{ value: 'auto' as Dir, label: 'Auto' }] : []), { value: 'enc' as Dir, label: 'Encode' }, { value: 'dec' as Dir, label: 'Decode' }]} />}
            {codec === 'base64' && enc && (
              <>
                <Check label="URL-safe (- and _)" checked={s.urlSafe} onChange={(urlSafe) => set({ urlSafe })} />
                <Check label="Padding (=)" checked={s.pad} onChange={(pad) => set({ pad })} />
                <Check label="Line break every 76" checked={s.wrap} onChange={(wrap) => set({ wrap })} />
                {s.file && <Check label="As a data: URL" checked={s.dataUrl} onChange={(dataUrl) => set({ dataUrl })} />}
              </>
            )}
            {codec === 'base32' && (
              <>
                <Segmented label="Alphabet" name="cd-b32" value={s.b32} onChange={(b32) => set({ b32 })} options={[{ value: 'rfc', label: 'Standard' }, { value: 'hex', label: 'Hex' }, { value: 'crockford', label: 'Crockford' }]} />
                {enc && s.b32 !== 'crockford' && <Check label="Padding (=)" checked={s.pad} onChange={(pad) => set({ pad })} />}
              </>
            )}
            {codec === 'hex' && enc && (
              <>
                <Segmented label="Between bytes" name="cd-hsep" value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: '', label: 'Nothing' }, { value: ' ', label: 'Space' }, { value: ':', label: 'Colon' }]} />
                <Segmented label="Before each" name="cd-hpre" value={s.prefix} onChange={(prefix) => set({ prefix })} options={[{ value: '', label: 'Nothing' }, { value: '0x', label: '0x' }, { value: '\\x', label: '\\x' }]} />
                <Check label="Capital letters" checked={s.upper} onChange={(upper) => set({ upper })} />
              </>
            )}
            {(codec === 'binary' || codec === 'decimal' || codec === 'octal') && (
              <>
                <Segmented label="One number per" name="cd-unit" value={s.unit} onChange={(unit) => set({ unit })} options={[{ value: 'bytes', label: 'Byte (UTF-8)' }, { value: 'points', label: 'Character' }]} />
                {enc && <Segmented label="Between numbers" name="cd-nsep" value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: ' ', label: 'Space' }, { value: ', ', label: 'Comma' }, ...(codec !== 'decimal' && s.unit === 'bytes' ? [{ value: '', label: 'Nothing' }] : [])]} />}
              </>
            )}
            {codec === 'url' && enc && (
              <Segmented label="Encode" name="cd-url" columns={2} value={s.url} onChange={(url) => set({ url })} options={[{ value: 'component', label: 'A value' }, { value: 'uri', label: 'A whole URL' }, { value: 'form', label: 'Form (+)' }, { value: 'all', label: 'Everything' }]} />
            )}
            {codec === 'url' && !enc && <Check label="+ means a space" checked={s.plus} onChange={(plus) => set({ plus })} />}
            {codec === 'html' && enc && (
              <>
                <Segmented label="Encode" name="cd-hw" value={s.htmlWhich} onChange={(htmlWhich) => set({ htmlWhich })} options={[{ value: 'basic', label: '< > & " \'' }, { value: 'nonascii', label: 'Non-ASCII too' }]} />
                <Segmented label="Write as" name="cd-hs" value={s.htmlStyle} onChange={(htmlStyle) => set({ htmlStyle })} options={[{ value: 'named', label: 'Names' }, { value: 'decimal', label: 'Decimal' }, { value: 'hex', label: 'Hex' }]} />
              </>
            )}
            {codec === 'uesc' && (
              <>
                <Segmented label="Style" name="cd-esc" columns={3} value={s.esc} onChange={(esc) => set({ esc })} options={[{ value: 'js', label: 'JS / JSON' }, { value: 'es6', label: '\\u{…}' }, { value: 'python', label: 'Python' }, { value: 'css', label: 'CSS' }, { value: 'html', label: 'HTML' }]} />
                {enc && <Check label="Escape plain letters too" checked={s.escAll} onChange={(escAll) => set({ escAll })} />}
              </>
            )}
            {codec === 'cp' && (
              <>
                <Segmented label="Format" name="cd-cpf" value={s.cpFormat} onChange={(cpFormat) => set({ cpFormat })} options={[{ value: 'U+', label: 'U+0041' }, { value: '0x', label: '0x0041' }, { value: 'decimal', label: '65' }]} />
                {enc && <Segmented label="Between" name="cd-cps" value={s.cpSep} onChange={(cpSep) => set({ cpSep })} options={[{ value: ' ', label: 'Space' }, { value: ', ', label: 'Comma' }, { value: '\n', label: 'New line' }]} />}
              </>
            )}
            {codec === 'rot' && (
              <>
                <Segmented label="Cipher" name="cd-rot" columns={2} value={s.rot} onChange={(rot) => set({ rot })} options={[{ value: 'rot13', label: 'ROT13' }, { value: 'rot18', label: 'ROT18' }, { value: 'rot47', label: 'ROT47' }, { value: 'rotn', label: 'Any shift' }]} />
                {s.rot === 'rotn' && (
                  <>
                    <Slider label="Shift" value={s.shift} onChange={(shift) => set({ shift })} min={1} max={25} />
                    <Segmented label="Direction" name="cd-rdir" value={s.dir === 'dec' ? 'dec' : 'enc'} onChange={(dir) => set({ dir })} options={[{ value: 'enc', label: 'Forward' }, { value: 'dec', label: 'Back' }]} />
                  </>
                )}
              </>
            )}
          </>
        );
      }}
    />
  );
}
