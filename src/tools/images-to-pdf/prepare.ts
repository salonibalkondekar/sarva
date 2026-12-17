// Gets one image ready for the PDF, in the browser. JPG and PNG files are
// passed through untouched when that is safe; everything else is redrawn.

export type Quality = 'original' | 'balanced' | 'small';

const QUALITY: Record<Quality, { maxSide: number; jpeg: number }> = {
  original: { maxSide: 10000, jpeg: 0.92 },
  balanced: { maxSide: 2000, jpeg: 0.8 },
  small: { maxSide: 1400, jpeg: 0.6 },
};

function sniff(b: Uint8Array): 'jpg' | 'png' | 'other' {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  return 'other';
}

/** EXIF orientation of a JPEG (1 = upright). Phone photos are often 6 or 8. */
export function jpegOrientation(b: Uint8Array): number {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 2;
  while (p + 4 <= b.length && view.getUint8(p) === 0xff) {
    const marker = view.getUint8(p + 1);
    const size = view.getUint16(p + 2);
    if (marker === 0xe1 && p + 10 <= b.length && view.getUint32(p + 4) === 0x45786966) {
      const tiff = p + 10;
      if (tiff + 8 > b.length) return 1;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      if (ifd + 2 > b.length) return 1;
      const count = view.getUint16(ifd, little);
      for (let i = 0; i < count; i += 1) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > b.length) return 1;
        if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
      }
      return 1;
    }
    if (marker === 0xda || size < 2) break;
    p += 2 + size;
  }
  return 1;
}

export interface Prepared {
  buffer: ArrayBuffer;
  kind: 'jpg' | 'png';
}

export async function prepareImage(file: File, rotate: number, quality: Quality): Promise<Prepared> {
  const original = new Uint8Array(await file.arrayBuffer());
  const type = sniff(original);

  if (quality === 'original' && rotate === 0) {
    if (type === 'png') return { buffer: original.buffer as ArrayBuffer, kind: 'png' };
    if (type === 'jpg' && jpegOrientation(original) <= 1) return { buffer: original.buffer as ArrayBuffer, kind: 'jpg' };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`"${file.name}" could not be read as an image in this browser.`);
  }

  const { maxSide, jpeg } = QUALITY[quality];
  const shrink = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const srcW = Math.max(1, Math.round(bitmap.width * shrink));
  const srcH = Math.max(1, Math.round(bitmap.height * shrink));
  const turned = rotate === 90 || rotate === 270;

  const canvas = document.createElement('canvas');
  canvas.width = turned ? srcH : srcW;
  canvas.height = turned ? srcW : srcH;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Your browser could not create a drawing surface.');

  // Keep PNG lossless when the user asked for original quality; otherwise JPEG.
  const asPng = type === 'png' && quality === 'original';
  if (!asPng) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate((rotate * Math.PI) / 180);
  g.drawImage(bitmap, -srcW / 2, -srcH / 2, srcW, srcH);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, asPng ? 'image/png' : 'image/jpeg', asPng ? undefined : jpeg),
  );
  if (!blob) throw new Error(`"${file.name}" is too large for this browser to process.`);
  return { buffer: await blob.arrayBuffer(), kind: asPng ? 'png' : 'jpg' };
}
