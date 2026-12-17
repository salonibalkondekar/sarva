// Converts one image file to another format, with optional resizing.
import { closeDecoded, decodeImage } from './decode.ts';
import { formatInfo, type OutFormat } from './formats.ts';
import type { EncodeOpts, EncodeReply, EncodeRequest } from './encode.worker.ts';

export type ResizeMode = 'none' | 'fit' | 'percent';

export interface ConvertOpts {
  format: OutFormat;
  quality: number;
  resize: { mode: ResizeMode; width: number; height: number; percent: number };
  /** Fill colour behind see-through parts. Always used for formats without transparency. */
  background: string | null;
  icoSizes: number[];
  /** Keep every frame of an animation when saving as GIF. */
  keepAnimation: boolean;
}

export interface Converted {
  blob: Blob;
  width: number;
  height: number;
  frames: number;
  notes: string[];
}

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, (r: EncodeReply) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<EncodeReply>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
    worker.onerror = (e) => {
      for (const [id, done] of pending) done({ id, ok: false, message: e.message || 'The image encoder stopped unexpectedly.' });
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

function encodeInWorker(req: Omit<EncodeRequest, 'id'>): Promise<{ buffer: ArrayBuffer; mime: string }> {
  const id = (nextId += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, (r) => (r.ok ? resolve({ buffer: r.buffer, mime: r.mime }) : reject(new Error(r.message))));
    getWorker().postMessage({ ...req, id }, req.frames.map((f) => f.data));
  });
}

export function targetSize(w: number, h: number, r: ConvertOpts['resize']): { width: number; height: number } {
  if (r.mode === 'percent') {
    const p = Math.max(1, r.percent) / 100;
    return { width: Math.max(1, Math.round(w * p)), height: Math.max(1, Math.round(h * p)) };
  }
  if (r.mode === 'fit') {
    const mw = r.width > 0 ? r.width : Infinity;
    const mh = r.height > 0 ? r.height : Infinity;
    const s = Math.min(1, mw / w, mh / h);
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }
  return { width: w, height: h };
}

/** The biggest canvas browsers reliably allow. */
const MAX_PIXELS = 100_000_000;

export async function convertImage(file: File, opts: ConvertOpts): Promise<Converted> {
  const info = formatInfo(opts.format);
  const decoded = await decodeImage(file, { animation: opts.format === 'gif' && opts.keepAnimation });
  const notes: string[] = [];
  try {
    let { width, height } = opts.format === 'ico' ? { width: decoded.width, height: decoded.height } : targetSize(decoded.width, decoded.height, opts.resize);
    if (width * height > MAX_PIXELS) {
      const s = Math.sqrt(MAX_PIXELS / (width * height));
      width = Math.floor(width * s);
      height = Math.floor(height * s);
      notes.push('Made smaller to fit in the browser’s memory.');
    }
    if (opts.format === 'avif' && width * height > 40_000_000) notes.push('Large AVIF files take a while.');
    const fill = !info.alpha ? (opts.background ?? '#ffffff') : opts.background;
    const frames = [];
    for (const fr of decoded.frames) {
      const scaled =
        fr.bitmap.width === width && fr.bitmap.height === height
          ? fr.bitmap
          : await createImageBitmap(fr.bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
      const c = new OffscreenCanvas(width, height);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(scaled, 0, 0);
      if (scaled !== fr.bitmap) scaled.close();
      frames.push({ data: ctx.getImageData(0, 0, width, height).data.buffer as ArrayBuffer, width, height, delay: fr.delay });
    }
    const encodeOpts: EncodeOpts = { quality: opts.quality, icoSizes: opts.icoSizes, loop: true };
    const { buffer, mime } = await encodeInWorker({ format: opts.format, frames, opts: encodeOpts });
    if (decoded.skippedPages) notes.push(`Only the first of ${decoded.skippedPages + 1} pictures in the file was used.`);
    return { blob: new Blob([buffer], { type: mime }), width, height, frames: frames.length, notes };
  } finally {
    closeDecoded(decoded);
  }
}

/** Is this file animated (GIF, WebP, PNG or AVIF with more than one frame)? Cheap check by header. */
export async function isAnimated(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  const text = (o: number, t: string) => t.split('').every((c, i) => b[o + i] === c.charCodeAt(0));
  if (text(0, 'GIF8')) {
    // Count image descriptors after graphic control extensions.
    let n = 0;
    for (let i = 0; i < b.length - 2; i += 1) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) n += 1;
    return n > 1;
  }
  if (text(0, 'RIFF') && text(8, 'WEBP')) return new TextDecoder().decode(b.slice(0, 4096)).includes('ANIM');
  if (b[0] === 0x89 && text(1, 'PNG')) return new TextDecoder('latin1').decode(b.slice(0, 4096)).includes('acTL');
  return false;
}

// ---- For tools that draw their own result -----------------------------------

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

/** Saves a finished canvas in a format. Formats without transparency get a background (white by default). */
export async function encodeCanvas(
  canvas: AnyCanvas,
  format: OutFormat,
  opts: { quality?: number; icoSizes?: number[]; background?: string | null } = {},
): Promise<Blob> {
  const info = formatInfo(format);
  const { width, height } = canvas;
  const c = new OffscreenCanvas(width, height);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const fill = !info.alpha ? (opts.background ?? '#ffffff') : (opts.background ?? null);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(canvas, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data.buffer as ArrayBuffer;
  const { buffer, mime } = await encodeInWorker({
    format,
    frames: [{ data, width, height, delay: 0 }],
    opts: { quality: opts.quality ?? 85, icoSizes: opts.icoSizes ?? [16, 32, 48, 256], loop: true },
  });
  return new Blob([buffer], { type: mime });
}

/** Saves several frames as an animated GIF. */
export async function encodeGifFrames(frames: { canvas: AnyCanvas; delay: number }[], loop = true): Promise<Blob> {
  const list = frames.map(({ canvas, delay }) => {
    const c = new OffscreenCanvas(canvas.width, canvas.height);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0);
    return { data: ctx.getImageData(0, 0, c.width, c.height).data.buffer as ArrayBuffer, width: c.width, height: c.height, delay };
  });
  const { buffer, mime } = await encodeInWorker({ format: 'gif', frames: list, opts: { quality: 100, icoSizes: [], loop } });
  return new Blob([buffer], { type: mime });
}

/** The output format that best matches an input: photos stay JPG, PNG stays PNG… */
export function sameFormat(f: import('./formats.ts').InFormat): OutFormat {
  if (f === 'jpg' || f === 'heic') return 'jpg';
  if (f === 'webp') return 'webp';
  if (f === 'avif') return 'avif';
  return 'png';
}
