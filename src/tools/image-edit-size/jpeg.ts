// Small JPEG byte edits: set the DPI stored in the file, and pad to a minimum size.

/** Writes dots-per-inch into the JFIF header (adds one if missing). Some forms check this. */
export function setJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.slice(6, 11)) === 'JFIF\0') {
    const out = bytes.slice();
    out[13] = 1; // units: dots per inch
    out[14] = d >> 8;
    out[15] = d & 255;
    out[16] = d >> 8;
    out[17] = d & 255;
    return out;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0]);
  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.subarray(0, 2));
  out.set(app0, 2);
  out.set(bytes.subarray(2), 2 + app0.length);
  return out;
}

/** Adds harmless comment blocks after the header until the file is at least minBytes. The picture is unchanged. */
export function padJpeg(bytes: Uint8Array, minBytes: number): Uint8Array {
  let need = minBytes - bytes.length;
  if (need <= 0) return bytes;
  const blocks: Uint8Array[] = [];
  while (need > 0) {
    const len = Math.min(65533, Math.max(1, need - 4));
    const b = new Uint8Array(len + 4);
    b[0] = 0xff;
    b[1] = 0xfe;
    b[2] = (len + 2) >> 8;
    b[3] = (len + 2) & 255;
    b.fill(0x20, 4);
    blocks.push(b);
    need -= b.length;
  }
  // Put the comments after SOI and any APP segments.
  let at = 2;
  while (bytes[at] === 0xff && bytes[at + 1] >= 0xe0 && bytes[at + 1] <= 0xef) at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
  const total = blocks.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(bytes.length + total);
  out.set(bytes.subarray(0, at));
  let o = at;
  for (const b of blocks) {
    out.set(b, o);
    o += b.length;
  }
  out.set(bytes.subarray(at), o);
  return out;
}
