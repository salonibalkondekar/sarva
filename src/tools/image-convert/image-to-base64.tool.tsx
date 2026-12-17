import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner } from '../../ui/run.tsx';
import { Check, NumberField, Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, targetSize } from '../../lib/image/convert.ts';
import { toCanvas } from '../../lib/image/canvas.ts';
import { IMAGE_ACCEPT, IN_LABEL, type OutFormat } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';

type Wrap = 'uri' | 'raw' | 'img' | 'css' | 'md' | 'json';
type Encode = 'original' | 'png' | 'jpg' | 'webp';

const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml', tiff: 'image/tiff', heic: 'image/heic' };

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function wrap(kind: Wrap, mime: string, b64: string, name: string): string {
  const uri = `data:${mime};base64,${b64}`;
  switch (kind) {
    case 'raw': return b64;
    case 'img': return `<img src="${uri}" alt="${name.replace(/"/g, '&quot;')}">`;
    case 'css': return `background-image: url("${uri}");`;
    case 'md': return `![${name.replace(/[[\]]/g, '')}](${uri})`;
    case 'json': return JSON.stringify({ name, mime, data: b64 });
    default: return uri;
  }
}

export default function ImageToBase64() {
  const imgs = useImages({ single: true });
  const runner = useRunner();
  const [kind, setKind] = useState<Wrap>('uri');
  const [enc, setEnc] = useState<Encode>('original');
  const [quality, setQuality] = useState(85);
  const [shrink, setShrink] = useState(false);
  const [maxSide, setMaxSide] = useState(512);
  const [result, setResult] = useState<{ b64: string; mime: string; bytes: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [paste, setPaste] = useState('');
  const item = imgs.items[0];

  useEffect(() => {
    if (!item || item.state !== 'ready') return;
    let live = true;
    (async () => {
      let bytes: Uint8Array;
      let mime: string;
      if (enc === 'original' && !shrink && item.format in MIME && item.format !== 'heic' && item.format !== 'tiff') {
        bytes = new Uint8Array(await item.file.arrayBuffer());
        mime = MIME[item.format];
      } else {
        const d = await decodeImage(item.file);
        const b = d.frames[0].bitmap;
        const t = shrink ? targetSize(b.width, b.height, { mode: 'fit', width: maxSide, height: maxSide, percent: 100 }) : { width: b.width, height: b.height };
        const fmt: OutFormat = enc === 'original' ? (item.format === 'jpg' || item.format === 'heic' ? 'jpg' : 'png') : enc;
        const blob = await encodeCanvas(toCanvas(b, t.width, t.height), fmt, { quality });
        closeDecoded(d);
        bytes = new Uint8Array(await blob.arrayBuffer());
        mime = blob.type;
      }
      if (live) setResult({ b64: toB64(bytes), mime, bytes: bytes.length });
    })().catch((e) => runner.setError(e instanceof Error ? e.message : 'Could not read the image.'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, enc, quality, shrink, maxSide]);

  const pasted = paste.trim() ? (paste.trim().startsWith('data:') ? paste.trim() : `data:image/png;base64,${paste.trim().replace(/\s+/g, '')}`) : '';

  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6">
        <Dropzone variant="hero" title="Drop an image to get its Base64 code" hint="For HTML, CSS, Markdown or JSON. Or paste Base64 below to see the picture." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
        <div className="flex w-full max-w-xl flex-col gap-2">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Base64 to image
            <textarea className="field min-h-20 py-2 font-mono text-xs" value={paste} placeholder="data:image/png;base64,iVBORw0…" onChange={(e) => setPaste(e.target.value)} />
          </label>
          {pasted && (
            <div className="card flex flex-col items-center gap-2 p-3">
              <img src={pasted} alt="Decoded" className="max-h-64 max-w-full" />
              <a className="text-sm font-medium text-accent-strong" href={pasted} download="image">Save image</a>
            </div>
          )}
        </div>
      </div>
    );
  }

  const text = result ? wrap(kind, result.mime, result.b64, item.file.name) : '';
  const copy = async () => {
    if (!(await copyText(text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to use this image instead"
      mainLabel="Base64"
      actions={<PrimaryButton label={copied ? 'Copied' : 'Copy code'} icon="M8 4h10v14H8zM5 8v12h10" disabled={!result} onClick={copy} />}
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Format" name="kind" columns={3} value={kind} onChange={setKind} options={[{ value: 'uri', label: 'Data URI' }, { value: 'raw', label: 'Plain' }, { value: 'img', label: 'HTML img' }, { value: 'css', label: 'CSS' }, { value: 'md', label: 'Markdown' }, { value: 'json', label: 'JSON' }]} />
          <Segmented label="Encode as" name="enc" columns={4} value={enc} onChange={setEnc} options={[{ value: 'original', label: 'As is' }, { value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }]} />
          {(enc === 'jpg' || enc === 'webp') && <Slider label="Quality" value={quality} min={10} max={100} onChange={setQuality} />}
          <Check label="Make it smaller first" hint="Shorter code for icons and thumbnails." checked={shrink} onChange={setShrink} />
          {shrink && <NumberField label="Longest side" unit="px" value={maxSide} min={8} max={8000} onChange={setMaxSide} />}
          <button type="button" className="btn btn-ghost" disabled={!result} onClick={() => runner.run(async () => ({ name: `${baseName(item.file.name)}.txt`, blob: new Blob([text], { type: 'text/plain' }) }), { title: () => 'Saved as text' })}>Save as .txt</button>
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">{item.thumb && <img src={item.thumb} alt="" className="max-h-full max-w-full" />}</span>
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{item.file.name}</strong>
          {IN_LABEL[item.format]} · {item.width}×{item.height} · {formatBytes(item.file.size)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
      </div>
      {result && (
        <p className="m-0 text-[13px] text-ink2">
          {text.length.toLocaleString()} characters · {formatBytes(new Blob([text]).size)} as text ({result.mime}, {formatBytes(result.bytes)} file)
        </p>
      )}
      <textarea readOnly aria-label="Base64 code" value={text} className="field min-h-[50vh] flex-1 resize-none py-2 font-mono text-xs leading-relaxed" onFocus={(e) => e.target.select()} />
    </ToolLayout>
  );
}
