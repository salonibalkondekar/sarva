import { useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useResetOn, useRunner } from '../../ui/run.tsx';
import { Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { OutputField, defaultOutput, resolveFormat, type OutputState } from '../../ui/image/OutputField.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL, formatInfo, type InFormat } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import type { UpReply, UpRequest } from './upscale.worker.ts';

type Method = 'ai' | 'classic';
const AI_MAX = 16_000_000; // output pixels, keeps memory and time sensible
const CLASSIC_MAX = 64_000_000;
const SIDE_MAX = 16384;
const base = import.meta.env.BASE_URL;

let worker: Worker | null = null;
let reqId = 0;

function aiDouble(src: OffscreenCanvas, onStatus: (t: string) => void): Promise<{ canvas: OffscreenCanvas; backend: string }> {
  const { width, height } = src;
  const rgba = ctx2d(src).getImageData(0, 0, width, height).data;
  if (!worker) worker = new Worker(new URL('./upscale.worker.ts', import.meta.url), { type: 'module' });
  const id = (reqId += 1);
  return new Promise((resolve, reject) => {
    const w = worker!;
    const onMsg = (e: MessageEvent<UpReply>) => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === 'status') onStatus(m.text);
      else {
        w.removeEventListener('message', onMsg);
        if (m.type === 'error') return reject(new Error(m.message));
        const c = makeCanvas(m.width, m.height);
        const g = ctx2d(c);
        const img = g.createImageData(m.width, m.height);
        for (let p = 0, q = 0; p < img.data.length; p += 4, q += 3) {
          img.data[p] = m.rgb[q];
          img.data[p + 1] = m.rgb[q + 1];
          img.data[p + 2] = m.rgb[q + 2];
          img.data[p + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        resolve({ canvas: c, backend: m.backend });
      }
    };
    w.addEventListener('message', onMsg);
    w.onerror = (e) => {
      worker = null;
      reject(new Error(e.message || 'The AI model stopped unexpectedly.'));
    };
    const req: UpRequest = { id, rgba, width, height, modelUrl: `${base}models/swin2sr-lightweight-x2.onnx`, wasmBase: `${base}vendor/ort/` };
    w.postMessage(req, [rgba.buffer]);
  });
}

/** Smooth enlargement with a light unsharp mask; no AI. */
function classic(src: CanvasImageSource & { width: number; height: number }, f: number, sharpen: number): OffscreenCanvas {
  const W = Math.round(src.width * f);
  const H = Math.round(src.height * f);
  const c = makeCanvas(W, H);
  const g = ctx2d(c);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, W, H);
  if (!sharpen) return c;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const o = new Uint8ClampedArray(d);
  const k = sharpen / 100;
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const i = (y * W + x) * 4;
      for (let ch = 0; ch < 3; ch += 1) {
        const n = o[i - 4 + ch] + o[i + 4 + ch] + o[i - W * 4 + ch] + o[i + W * 4 + ch];
        d[i + ch] = o[i + ch] + k * (4 * o[i + ch] - n);
      }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Copies the source's transparency, enlarged, onto the result. */
function keepAlpha(src: CanvasImageSource & { width: number; height: number }, out: OffscreenCanvas): OffscreenCanvas {
  const a = makeCanvas(out.width, out.height);
  const ag = ctx2d(a);
  ag.imageSmoothingQuality = 'high';
  ag.drawImage(src, 0, 0, out.width, out.height);
  const ad = ag.getImageData(0, 0, out.width, out.height).data;
  let solid = true;
  for (let p = 3; p < ad.length; p += 4) if (ad[p] < 255) { solid = false; break; }
  if (solid) return out;
  const g = ctx2d(out);
  const img = g.getImageData(0, 0, out.width, out.height);
  for (let p = 3; p < ad.length; p += 4) img.data[p] = ad[p];
  g.putImageData(img, 0, 0);
  return out;
}

export default function UpscaleImage() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop a picture to enlarge" hint="AI upscaling to 2× or 4×, on your device." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }
  if (item.state === 'reading') return <p role="status" className="p-6 text-sm text-ink2">Opening {item.file.name}…</p>;
  return <Workspace key={item.id} file={item.file} format={item.format} w={item.width} h={item.height} thumb={item.thumb} replace={imgs.add} clear={imgs.clear} />;
}

function Workspace({ file, format, w, h, thumb, replace, clear }: { file: File; format: InFormat; w: number; h: number; thumb: string; replace: (f: File[]) => void; clear: () => void }) {
  const [method, setMethod] = useState<Method>('ai');
  const [factor, setFactor] = useState(2);
  const [sharpen, setSharpen] = useState(30);
  const [out, setOut] = useState<OutputState>({ ...defaultOutput, out: format === 'jpg' ? 'jpg' : 'png', quality: 92 });
  const [result, setResult] = useState('');
  const [orig, setOrig] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setOrig(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const runner = useRunner();
  useResetOn(runner, [method, factor, sharpen, out]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);

  const OW = w * factor;
  const OH = h * factor;
  const limit = method === 'ai' ? AI_MAX : CLASSIC_MAX;
  const tooBig = OW * OH > limit || OW > SIDE_MAX || OH > SIDE_MAX;

  const go = () => {
    let note = '';
    runner.run(
      async (progress) => {
        const d = await decodeImage(file);
        try {
          const src = d.frames[0].bitmap;
          let res: OffscreenCanvas;
          if (method === 'ai') {
            let cur = makeCanvas(src.width, src.height);
            ctx2d(cur).drawImage(src, 0, 0);
            let backend = '';
            for (let pass = 1; pass <= Math.log2(factor); pass += 1) {
              const r = await aiDouble(cur, (t) => progress(factor > 2 ? `Pass ${pass} of 2 · ${t}` : t));
              cur = r.canvas;
              backend = r.backend;
            }
            res = keepAlpha(src, cur);
            note = `AI (Swin2SR) on ${backend === 'webgpu' ? 'the graphics chip' : 'the processor'}`;
          } else {
            progress('Enlarging…');
            res = keepAlpha(src, classic(src, factor, sharpen));
            note = 'Smooth enlargement, no AI';
          }
          const fmt = resolveFormat(out.out, format);
          progress('Saving…');
          const blob = await encodeCanvas(res, fmt, { quality: out.quality });
          setResult((old) => {
            if (old) URL.revokeObjectURL(old);
            return URL.createObjectURL(blob);
          });
          note = `${res.width}×${res.height} px · ${formatBytes(blob.size)} · ${note}`;
          return { name: `${baseName(file.name)} (${factor}x).${formatInfo(fmt).value}`, blob };
        } finally {
          closeDecoded(d);
        }
      },
      { title: () => 'Upscaled picture saved', note: () => note },
    );
  };

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to use this picture instead"
      mainLabel="Picture"
      actions={<PrimaryButton label="Upscale and save" busy={!!runner.busy} disabled={tooBig} onClick={go} />}
      panelTitle="Upscale"
      panel={
        <>
          <Segmented label="Enlarge" name="factor" value={factor} onChange={setFactor} options={[{ value: 2, label: '2×' }, { value: 4, label: '4×' }]} />
          <Segmented label="Method" name="method" value={method} onChange={setMethod} options={[{ value: 'ai', label: 'AI (sharper)' }, { value: 'classic', label: 'Fast, no AI' }]} />
          {method === 'classic' && <Slider label="Sharpen" value={sharpen} min={0} max={100} onChange={setSharpen} />}
          <OutputField value={out} onChange={setOut} input={format} choices={['same', 'png', 'jpg', 'webp']} />
          <p className={`m-0 text-xs ${tooBig ? 'text-danger' : 'text-muted'}`} data-out-size>
            Result: {OW}×{OH} px{tooBig ? ` · too large (limit ${Math.round(limit / 1e6)} MP${method === 'ai' ? '; try 2× or Fast' : ''})` : ''}
          </p>
          {method === 'ai' && !tooBig && <p className="m-0 text-xs text-muted">AI is slow on big pictures; it may take a few minutes.</p>}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">{thumb && <img src={thumb} alt="" className="max-h-full max-w-full" />}</span>
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{file.name}</strong>
          {IN_LABEL[format]} · {w}×{h} · {formatBytes(file.size)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change picture</button>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 sm:grid-cols-2">
        <figure className="m-0 flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface p-3">
          {orig && <img src={orig} alt="Original" className="max-h-80 max-w-full" onError={(e) => { if (thumb) e.currentTarget.src = thumb; }} />}
          <figcaption className="text-xs text-muted">Before · {w}×{h}</figcaption>
        </figure>
        <figure className="m-0 flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface p-3">
          {result ? <img data-preview src={result} alt="Upscaled" className="max-h-80 max-w-full" /> : <span className="text-sm text-muted">The result shows here.</span>}
          <figcaption className="text-xs text-muted">After · {OW}×{OH}</figcaption>
        </figure>
      </div>
    </ToolLayout>
  );
}
