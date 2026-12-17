/// <reference lib="webworker" />
// Saves images in each format. Runs in a worker so big files don't freeze the page.
import type { OutFormat } from './formats.ts';
import avifUrl from '@jsquash/avif/codec/enc/avif_enc.wasm?url';
import jpegUrl from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import webpUrl from '@jsquash/webp/codec/enc/webp_enc.wasm?url';

export interface EncodeFrame {
  data: ArrayBuffer;
  width: number;
  height: number;
  delay: number;
}
export interface EncodeOpts {
  /** 1–100 for JPG, WebP and AVIF. */
  quality: number;
  /** Icon sizes for ICO. */
  icoSizes: number[];
  /** Loop forever (GIF). */
  loop: boolean;
}
export interface EncodeRequest {
  id: number;
  format: OutFormat;
  frames: EncodeFrame[];
  opts: EncodeOpts;
}
export type EncodeReply = { id: number; ok: true; buffer: ArrayBuffer; mime: string } | { id: number; ok: false; message: string };

const modules = new Map<string, Promise<any>>();
function codec(name: 'avif' | 'jpeg' | 'webp'): Promise<any> {
  let p = modules.get(name);
  if (!p) {
    p = (async () => {
      const [factory, url] =
        name === 'avif'
          ? [(await import('@jsquash/avif/codec/enc/avif_enc.js')).default, avifUrl]
          : name === 'jpeg'
            ? [(await import('@jsquash/jpeg/codec/enc/mozjpeg_enc.js')).default, jpegUrl]
            : [(await import('@jsquash/webp/codec/enc/webp_enc.js')).default, webpUrl];
      return factory({ noInitialRun: true, locateFile: () => url });
    })();
    modules.set(name, p);
  }
  return p;
}

const imageData = (f: EncodeFrame) => new ImageData(new Uint8ClampedArray(f.data), f.width, f.height);

async function canvasBlob(f: EncodeFrame, type: string, quality?: number): Promise<Blob> {
  const c = new OffscreenCanvas(f.width, f.height);
  c.getContext('2d')!.putImageData(imageData(f), 0, 0);
  return c.convertToBlob({ type, quality });
}

async function encode(req: EncodeRequest): Promise<{ buffer: ArrayBuffer; mime: string }> {
  const { format, frames, opts } = req;
  const f = frames[0];
  const q = Math.max(1, Math.min(100, Math.round(opts.quality)));
  switch (format) {
    case 'png':
      return { buffer: await (await canvasBlob(f, 'image/png')).arrayBuffer(), mime: 'image/png' };
    case 'jpg': {
      const m = await codec('jpeg');
      const out: Uint8Array = m.encode(new Uint8Array(f.data), f.width, f.height, { ...JPEG_DEFAULTS, quality: q, chroma_quality: q });
      return { buffer: out.slice().buffer, mime: 'image/jpeg' };
    }
    case 'webp': {
      const b = await canvasBlob(f, 'image/webp', q / 100);
      if (b.type === 'image/webp') return { buffer: await b.arrayBuffer(), mime: 'image/webp' };
      const m = await codec('webp');
      const out: Uint8Array = m.encode(new Uint8Array(f.data), f.width, f.height, { ...WEBP_DEFAULTS, quality: q, lossless: q >= 100 ? 1 : 0 });
      return { buffer: out.slice().buffer, mime: 'image/webp' };
    }
    case 'avif': {
      const m = await codec('avif');
      const lossless = q >= 100;
      const out: Uint8Array = m.encode(new Uint8Array(f.data), f.width, f.height, {
        ...AVIF_DEFAULTS,
        quality: lossless ? 100 : q,
        subsample: lossless ? 3 : 1,
      });
      if (!out) throw new Error('The AVIF encoder failed on this image.');
      return { buffer: out.slice().buffer, mime: 'image/avif' };
    }
    case 'gif':
      return { buffer: await encodeGif(frames, opts.loop), mime: 'image/gif' };
    case 'bmp':
      return { buffer: encodeBmp(f), mime: 'image/bmp' };
    case 'ico':
      return { buffer: await encodeIco(f, opts.icoSizes), mime: 'image/x-icon' };
    case 'tiff': {
      const UTIF = (await import('utif2')).default;
      return { buffer: UTIF.encodeImage(new Uint8Array(f.data), f.width, f.height), mime: 'image/tiff' };
    }
  }
}

async function encodeGif(frames: EncodeFrame[], loop: boolean): Promise<ArrayBuffer> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const gif = GIFEncoder();
  frames.forEach((f, i) => {
    const rgba = new Uint8Array(f.data);
    const palette = quantize(rgba, 256, { format: 'rgba4444', oneBitAlpha: true });
    const index = applyPalette(rgba, palette, 'rgba4444');
    const transparentIndex = palette.findIndex((c: number[]) => c.length > 3 && c[3] === 0);
    gif.writeFrame(index, f.width, f.height, {
      palette,
      delay: frames.length > 1 ? f.delay : 0,
      repeat: i === 0 ? (loop ? 0 : -1) : undefined,
      transparent: transparentIndex >= 0,
      transparentIndex: Math.max(0, transparentIndex),
      dispose: transparentIndex >= 0 ? 2 : -1,
    });
  });
  gif.finish();
  return gif.bytes().slice().buffer;
}

function encodeBmp(f: EncodeFrame): ArrayBuffer {
  const { width: w, height: h } = f;
  const src = new Uint8Array(f.data);
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint8(0, 0x42);
  v.setUint8(1, 0x4d);
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * h, true);
  v.setInt32(38, 2835, true);
  v.setInt32(42, 2835, true);
  const out = new Uint8Array(buf);
  for (let y = 0; y < h; y += 1) {
    const o = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x += 1) {
      const s = (y * w + x) * 4;
      out[o + x * 3] = src[s + 2];
      out[o + x * 3 + 1] = src[s + 1];
      out[o + x * 3 + 2] = src[s];
    }
  }
  return buf;
}

async function encodeIco(f: EncodeFrame, sizes: number[]): Promise<ArrayBuffer> {
  const list = [...new Set(sizes.filter((s) => s >= 16 && s <= 256))].sort((a, b) => a - b);
  if (!list.length) list.push(32);
  const bitmap = await createImageBitmap(imageData(f));
  const pngs: Uint8Array[] = [];
  for (const s of list) {
    const c = new OffscreenCanvas(s, s);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(s / f.width, s / f.height);
    const w = Math.max(1, Math.round(f.width * scale));
    const h = Math.max(1, Math.round(f.height * scale));
    ctx.drawImage(bitmap, Math.round((s - w) / 2), Math.round((s - h) / 2), w, h);
    pngs.push(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()));
  }
  bitmap.close();
  const head = 6 + 16 * list.length;
  const total = head + pngs.reduce((n, p) => n + p.length, 0);
  const buf = new ArrayBuffer(total);
  const v = new DataView(buf);
  const out = new Uint8Array(buf);
  v.setUint16(2, 1, true);
  v.setUint16(4, list.length, true);
  let offset = head;
  list.forEach((s, i) => {
    const e = 6 + i * 16;
    v.setUint8(e, s >= 256 ? 0 : s);
    v.setUint8(e + 1, s >= 256 ? 0 : s);
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, pngs[i].length, true);
    v.setUint32(e + 12, offset, true);
    out.set(pngs[i], offset);
    offset += pngs[i].length;
  });
  return buf;
}

const JPEG_DEFAULTS = {
  quality: 75, baseline: false, arithmetic: false, progressive: true, optimize_coding: true, smoothing: 0,
  color_space: 3, quant_table: 3, trellis_multipass: false, trellis_opt_zero: false, trellis_opt_table: false,
  trellis_loops: 1, auto_subsample: true, chroma_subsample: 2, separate_chroma_quality: false, chroma_quality: 75,
};
const WEBP_DEFAULTS = {
  quality: 75, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60, filter_sharpness: 0,
  filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0, preprocessing: 0, autofilter: 0,
  partition_limit: 0, alpha_compression: 1, alpha_filtering: 1, alpha_quality: 100, lossless: 0, exact: 0,
  image_hint: 0, emulate_jpeg_size: 0, thread_level: 0, low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0,
};
const AVIF_DEFAULTS = {
  quality: 50, qualityAlpha: -1, denoiseLevel: 0, tileColsLog2: 0, tileRowsLog2: 0, speed: 6, subsample: 1,
  chromaDeltaQ: false, sharpness: 0, tune: 0, enableSharpYUV: false, bitDepth: 8,
};

self.onmessage = async (e: MessageEvent<EncodeRequest>) => {
  const req = e.data;
  try {
    const { buffer, mime } = await encode(req);
    (self as unknown as Worker).postMessage({ id: req.id, ok: true, buffer, mime } satisfies EncodeReply, [buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: req.id, ok: false, message: err instanceof Error ? err.message : String(err) } satisfies EncodeReply);
  }
};
