// Turns any supported image file into bitmaps (one per frame for animations).
import { sniff, type InFormat } from './formats.ts';

export interface Frame {
  bitmap: ImageBitmap;
  /** How long the frame shows, in ms (animations only). */
  delay: number;
}

export interface Decoded {
  format: InFormat;
  width: number;
  height: number;
  frames: Frame[];
  /** Extra pages in a multi-page TIFF or HEIC that were not used. */
  skippedPages: number;
}

const MAX_FRAMES = 600;

export class UnsupportedImage extends Error {}

export async function decodeImage(file: File, opts: { animation?: boolean } = {}): Promise<Decoded> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniff(bytes, file.name);
  const one = (bitmap: ImageBitmap, skippedPages = 0): Decoded => ({ format, width: bitmap.width, height: bitmap.height, frames: [{ bitmap, delay: 0 }], skippedPages });

  if (format === 'unknown') throw new UnsupportedImage('This file is not an image Sarva can read.');

  if (opts.animation && (format === 'gif' || format === 'webp' || format === 'png' || format === 'avif')) {
    const anim = await decodeAnimated(bytes, format);
    if (anim) return anim;
  }
  if (format === 'svg') return one(await decodeSvg(bytes));
  if (format === 'tiff') return decodeTiff(bytes);
  if (format === 'heic') {
    try {
      return one(await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/heic' })));
    } catch {
      return decodeHeic(bytes);
    }
  }
  try {
    return one(await createImageBitmap(new Blob([bytes as BlobPart], { type: file.type || undefined }), { imageOrientation: 'from-image' }));
  } catch {
    throw new UnsupportedImage(`This ${format.toUpperCase()} file could not be read. It may be damaged.`);
  }
}

async function decodeAnimated(bytes: Uint8Array, format: InFormat): Promise<Decoded | null> {
  const type = { gif: 'image/gif', webp: 'image/webp', png: 'image/png', avif: 'image/avif' }[format as 'gif'];
  const ID = (globalThis as { ImageDecoder?: any }).ImageDecoder;
  if (ID && (await ID.isTypeSupported(type))) {
    const dec = new ID({ data: bytes, type });
    try {
      await dec.tracks.ready;
      const track = dec.tracks.selectedTrack;
      if (!track?.animated || track.frameCount < 2) return null;
      const frames: Frame[] = [];
      const count = Math.min(track.frameCount, MAX_FRAMES);
      for (let i = 0; i < count; i += 1) {
        const { image } = await dec.decode({ frameIndex: i });
        frames.push({ bitmap: await createImageBitmap(image), delay: Math.max(20, Math.round((image.duration ?? 100000) / 1000)) });
        image.close();
      }
      return { format, width: frames[0].bitmap.width, height: frames[0].bitmap.height, frames, skippedPages: 0 };
    } finally {
      dec.close();
    }
  }
  if (format !== 'gif') return null;
  // Older browsers: decode GIF frames ourselves.
  const { parseGIF, decompressFrames } = await import('gifuct-js');
  const gif = parseGIF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const raw = decompressFrames(gif, true);
  if (raw.length < 2) return null;
  const w = gif.lsd.width;
  const h = gif.lsd.height;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  const frames: Frame[] = [];
  for (const f of raw.slice(0, MAX_FRAMES)) {
    const patch = new ImageData(new Uint8ClampedArray(f.patch), f.dims.width, f.dims.height);
    const tmp = new OffscreenCanvas(f.dims.width, f.dims.height);
    tmp.getContext('2d')!.putImageData(patch, 0, 0);
    ctx.drawImage(tmp, f.dims.left, f.dims.top);
    frames.push({ bitmap: await createImageBitmap(canvas), delay: Math.max(20, f.delay || 100) });
    if (f.disposalType === 2) ctx.clearRect(f.dims.left, f.dims.top, f.dims.width, f.dims.height);
  }
  return { format, width: w, height: h, frames, skippedPages: 0 };
}

async function decodeSvg(bytes: Uint8Array): Promise<ImageBitmap> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (!w || !h) {
      w = 1024;
      h = 1024;
    }
    // Draw vector art at least 1024 px on its long side so it stays sharp.
    const scale = Math.max(1, 1024 / Math.max(w, h));
    const c = new OffscreenCanvas(Math.round(w * scale), Math.round(h * scale));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return createImageBitmap(c);
  } catch {
    throw new UnsupportedImage('This SVG could not be drawn. It may use features browsers block in images.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodeTiff(bytes: Uint8Array): Promise<Decoded> {
  const UTIF = (await import('utif2')).default;
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const ifds = UTIF.decode(buf).filter((d: any) => d.t256 && d.t257);
  if (!ifds.length) throw new UnsupportedImage('This TIFF has no picture Sarva can read.');
  UTIF.decodeImage(buf, ifds[0]);
  const rgba = UTIF.toRGBA8(ifds[0]);
  const w = ifds[0].width;
  const h = ifds[0].height;
  const bitmap = await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, w * h * 4), w, h));
  return { format: 'tiff', width: w, height: h, frames: [{ bitmap, delay: 0 }], skippedPages: ifds.length - 1 };
}

async function decodeHeic(bytes: Uint8Array): Promise<Decoded> {
  const mod: any = await import('libheif-js/libheif-wasm/libheif-bundle.mjs');
  let libheif = (mod.default ?? mod)();
  if (libheif instanceof Promise) libheif = await libheif;
  if (libheif?.ready instanceof Promise) await libheif.ready;
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(bytes);
  if (!images?.length) throw new UnsupportedImage('This HEIC photo could not be read.');
  const img = images[0];
  const w = img.get_width();
  const h = img.get_height();
  const data = new Uint8ClampedArray(w * h * 4);
  await new Promise<void>((resolve, reject) => img.display({ data, width: w, height: h }, (out: unknown) => (out ? resolve() : reject(new UnsupportedImage('This HEIC photo could not be read.')))));
  for (const i of images) i.free?.();
  const bitmap = await createImageBitmap(new ImageData(data, w, h));
  return { format: 'heic', width: w, height: h, frames: [{ bitmap, delay: 0 }], skippedPages: images.length - 1 };
}

export function closeDecoded(d: Decoded) {
  d.frames.forEach((f) => f.bitmap.close());
}
