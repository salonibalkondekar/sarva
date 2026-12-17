// Reading and removing image metadata (EXIF, GPS, XMP, IPTC, comments…).

export type Groups = Record<string, Record<string, unknown>>;

const GROUP_NAMES: Record<string, string> = {
  ifd0: 'Camera and file',
  exif: 'Photo settings',
  gps: 'Location (GPS)',
  ifd1: 'Thumbnail',
  interop: 'Interoperability',
  iptc: 'IPTC (captions, credits)',
  xmp: 'XMP',
  icc: 'Colour profile',
  jfif: 'JFIF',
  ihdr: 'PNG header',
};

export async function readMeta(file: File): Promise<Groups> {
  const exifr = (await import('exifr')).default;
  let raw: Record<string, Record<string, unknown>> | undefined;
  try {
    raw = await exifr.parse(file, { tiff: true, exif: true, gps: true, ifd1: true, interop: true, xmp: true, icc: true, iptc: true, jfif: true, ihdr: true, mergeOutput: false, translateValues: true, reviveValues: true, makerNote: false, userComment: true } as never);
  } catch {
    raw = undefined;
  }
  const out: Groups = {};
  const order = Object.keys(GROUP_NAMES);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const sorted = Object.entries(raw ?? {}).sort(([a], [b]) => rank(a === 'gps' ? '' : a) - rank(b === 'gps' ? '' : b));
  for (const [k, v] of sorted) {
    if (!v || typeof v !== 'object') continue;
    const clean: Record<string, unknown> = {};
    for (const [kk, vv] of Object.entries(v)) {
      if (vv === undefined || vv === null || vv === '') continue;
      if (vv instanceof Uint8Array) clean[kk] = `${vv.length} bytes`;
      else clean[kk] = vv;
    }
    if (Object.keys(clean).length) out[GROUP_NAMES[k] ?? k] = clean;
  }
  return out;
}

export interface Risk {
  /** danger: says where you were; warn: says who you are; info: worth knowing. */
  level: 'danger' | 'warn' | 'info';
  what: string;
  detail: string;
}

/** What a photo's hidden details give away about the person who took it, worst first. */
export function privacyRisks(g: Groups, hasPreview: boolean): Risk[] {
  const find = (...keys: string[]) => {
    for (const grp of Object.values(g)) for (const k of keys) if (grp[k] !== undefined && grp[k] !== '') return grp[k];
    return undefined;
  };
  const out: Risk[] = [];
  const lat = find('latitude');
  const lon = find('longitude');
  if (typeof lat === 'number' && typeof lon === 'number') out.push({ level: 'danger', what: 'Where it was taken', detail: `${lat.toFixed(5)}, ${lon.toFixed(5)}: close enough to find the building` });
  const serials = ['BodySerialNumber', 'SerialNumber', 'CameraSerialNumber', 'InternalSerialNumber', 'LensSerialNumber'].map((k) => find(k)).filter(Boolean);
  if (serials.length) out.push({ level: 'warn', what: 'Serial number', detail: `${serials.map(show).join(', ')}: links this photo to your exact camera` });
  const names = [...new Set(['Artist', 'OwnerName', 'CameraOwnerName', 'XPAuthor', 'Copyright', 'By-line', 'creator', 'Creator'].map((k) => find(k)).filter(Boolean).map(show))];
  if (names.length) out.push({ level: 'warn', what: 'Names', detail: names.join(', ') });
  if (hasPreview) out.push({ level: 'warn', what: 'A hidden preview', detail: 'a small copy of the picture inside the file. It can still show parts you cropped or edited out' });
  const taken = find('DateTimeOriginal', 'CreateDate', 'DateCreated');
  if (taken) out.push({ level: 'info', what: 'When it was taken', detail: show(taken) });
  const device = cameraName(find('Make'), find('Model'));
  if (device) out.push({ level: 'info', what: 'Camera or phone', detail: device });
  const notes = ['ImageDescription', 'UserComment', 'XPComment', 'Caption-Abstract', 'description'].map((k) => find(k)).filter(Boolean);
  if (notes.length) out.push({ level: 'info', what: 'Notes or captions', detail: notes.map(show).join(' · ').slice(0, 160) });
  const sw = find('Software', 'CreatorTool');
  if (sw) out.push({ level: 'info', what: 'Editing software', detail: show(sw) });
  return out;
}

/** The small preview picture stored inside the file, if any (as an object URL). */
export async function hiddenPreview(file: File): Promise<string | null> {
  try {
    const exifr = (await import('exifr')).default;
    const bytes = await exifr.thumbnail(file);
    if (!bytes || bytes.length < 100) return null;
    return URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }));
  } catch {
    return null;
  }
}

export function show(v: unknown): string {
  if (v instanceof Date) return v.toLocaleString();
  if (Array.isArray(v)) return v.map(show).join(', ');
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 10000) / 10000);
  if (v && typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

// ---- Removing ---------------------------------------------------------------

export interface Stripped {
  bytes: Uint8Array;
  removed: string[];
  /** True when the picture itself was not touched. */
  lossless: boolean;
}

/** A minimal EXIF block holding only the orientation, so photos stay the right way up. */
function orientationApp1(orientation: number): Uint8Array {
  const tiff = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
  const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 255, ...body]);
}

function jpegOrientation(app1: Uint8Array): number {
  // app1 includes marker+length. Look for tag 0x0112 in IFD0.
  const s = 4 + 6; // after marker, length, "Exif\0\0"
  if (app1.length < s + 8) return 1;
  const le = app1[s] === 0x49;
  const u16 = (o: number) => (le ? app1[s + o] | (app1[s + o + 1] << 8) : (app1[s + o] << 8) | app1[s + o + 1]);
  const u32 = (o: number) => (le ? u16(o) | (u16(o + 2) << 16) : (u16(o) << 16) | u16(o + 2));
  const ifd = u32(4);
  const count = u16(ifd);
  for (let i = 0; i < count; i += 1) {
    const e = ifd + 2 + i * 12;
    if (s + e + 12 > app1.length) break;
    if (u16(e) === 0x0112) return u16(e + 8) || 1;
  }
  return 1;
}

export function stripJpeg(b: Uint8Array, keepIcc: boolean): Stripped {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('Not a JPEG');
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  const removed = new Set<string>();
  let orientation = 1;
  let i = 2;
  while (i < b.length - 1) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) {
      parts.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (m === 0xda) {
      parts.push(b.subarray(i)); // image data to the end
      break;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    const seg = b.subarray(i, i + 2 + len);
    const id = new TextDecoder('latin1').decode(seg.subarray(4, 4 + 14));
    let drop = false;
    if (m === 0xe1) {
      drop = true;
      if (id.startsWith('Exif')) {
        removed.add('EXIF (camera, dates, settings)');
        const o = jpegOrientation(seg);
        if (o > 1) orientation = o;
      } else if (id.includes('adobe.com/xap')) removed.add('XMP');
      else removed.add('APP1 data');
    } else if (m === 0xed) {
      drop = true;
      removed.add('IPTC / Photoshop');
    } else if (m === 0xfe) {
      drop = true;
      removed.add('Comments');
    } else if (m === 0xe2 && id.startsWith('ICC_PROFILE')) {
      drop = !keepIcc;
      if (drop) removed.add('Colour profile');
    } else if (m >= 0xe3 && m <= 0xef && m !== 0xee) {
      drop = true;
      removed.add(`APP${m - 0xe0} data`);
    }
    if (!drop) parts.push(seg);
    i += 2 + len;
  }
  if (orientation > 1 && orientation <= 8) parts.splice(parts[1]?.[1] === 0xe0 ? 2 : 1, 0, orientationApp1(orientation));
  return { bytes: concat(parts), removed: [...removed], lossless: true };
}

export function stripPng(b: Uint8Array, keepIcc: boolean): Stripped {
  const out: Uint8Array[] = [b.subarray(0, 8)];
  const removed = new Set<string>();
  let i = 8;
  while (i + 8 <= b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const chunk = b.subarray(i, i + 12 + len);
    const drop = ['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type) || (type === 'iCCP' && !keepIcc);
    if (drop) removed.add(type === 'eXIf' ? 'EXIF' : type === 'tIME' ? 'Last-changed time' : type === 'iCCP' ? 'Colour profile' : 'Text (author, software, comments)');
    else out.push(chunk);
    i += 12 + len;
    if (type === 'IEND') break;
  }
  return { bytes: concat(out), removed: [...removed], lossless: true };
}

export function stripWebp(b: Uint8Array, keepIcc: boolean): Stripped {
  const out: Uint8Array[] = [];
  const removed = new Set<string>();
  let i = 12;
  let vp8x: Uint8Array | null = null;
  while (i + 8 <= b.length) {
    const type = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    const total = 8 + len + (len & 1);
    const chunk = b.slice(i, i + total);
    if (type === 'EXIF') removed.add('EXIF');
    else if (type === 'XMP ') removed.add('XMP');
    else if (type === 'ICCP' && !keepIcc) removed.add('Colour profile');
    else {
      if (type === 'VP8X') vp8x = chunk;
      out.push(chunk);
    }
    i += total;
  }
  if (vp8x) {
    // Clear the EXIF (bit 3), XMP (bit 2) and, if removed, ICC (bit 5) flags.
    vp8x[8] &= ~(0x08 | 0x04 | (keepIcc ? 0 : 0x20));
  }
  const body = concat(out);
  const head = new Uint8Array(12);
  head.set([0x52, 0x49, 0x46, 0x46]);
  const size = body.length + 4;
  head.set([size & 255, (size >> 8) & 255, (size >> 16) & 255, (size >> 24) & 255], 4);
  head.set([0x57, 0x45, 0x42, 0x50], 8);
  return { bytes: concat([head, body]), removed: [...removed], lossless: true };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** "Canon" + "Canon EOS R6" reads as "Canon EOS R6", not "Canon Canon EOS R6". */
export function cameraName(make: unknown, model: unknown): string {
  const a = make ? String(make).trim() : '';
  const b = model ? String(model).trim() : '';
  if (a && b.toLowerCase().startsWith(a.toLowerCase())) return b;
  return [a, b].filter(Boolean).join(' ');
}
