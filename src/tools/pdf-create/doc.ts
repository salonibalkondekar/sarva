// Reads the text of an old Word document (.doc, Word 97–2003). These files
// are a "compound file" (a small file system) holding a WordDocument stream;
// the text is found through its piece table. Only text and paragraphs are
// recovered: no pictures, tables become tab-separated lines.

function u16(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8);
}
function u32(b: Uint8Array, o: number) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

const END = 0xfffffffe;

/** Returns the streams of a compound file by name. */
export function readCompoundFile(b: Uint8Array): Map<string, Uint8Array> {
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (!sig.every((v, i) => b[i] === v)) throw new Error('This is not a Word 97–2003 document.');
  const secSize = 1 << u16(b, 0x1e);
  const miniSize = 1 << u16(b, 0x20);
  const nFat = u32(b, 0x2c);
  const dirStart = u32(b, 0x30);
  const cutoff = u32(b, 0x38);
  const miniFatStart = u32(b, 0x3c);
  let difatNext = u32(b, 0x44);
  const sector = (n: number) => 512 + n * secSize;

  const fatSectors: number[] = [];
  for (let i = 0; i < 109 && fatSectors.length < nFat; i += 1) fatSectors.push(u32(b, 0x4c + i * 4));
  let guard = 0;
  while (fatSectors.length < nFat && difatNext < END && guard++ < 10000) {
    const off = sector(difatNext);
    for (let i = 0; i < secSize / 4 - 1 && fatSectors.length < nFat; i += 1) fatSectors.push(u32(b, off + i * 4));
    difatNext = u32(b, off + secSize - 4);
  }
  const fat: number[] = [];
  for (const s of fatSectors) {
    const off = sector(s);
    for (let i = 0; i < secSize / 4; i += 1) fat.push(u32(b, off + i * 4));
  }
  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    let s = start;
    let n = 0;
    while (s < END && s < table.length && n++ < 1_000_000) {
      out.push(s);
      s = table[s];
    }
    return out;
  };
  const readBig = (start: number, size: number) => {
    const out = new Uint8Array(size);
    let pos = 0;
    for (const s of chain(start, fat)) {
      const off = sector(s);
      const take = Math.min(secSize, size - pos);
      if (take <= 0) break;
      out.set(b.subarray(off, off + take), pos);
      pos += take;
    }
    return out;
  };

  const dirs: { name: string; type: number; start: number; size: number }[] = [];
  for (const s of chain(dirStart, fat)) {
    const off = sector(s);
    for (let k = 0; k < secSize / 128; k += 1) {
      const e = off + k * 128;
      const len = u16(b, e + 0x40);
      let name = '';
      for (let i = 0; i < Math.max(0, len / 2 - 1); i += 1) name += String.fromCharCode(u16(b, e + i * 2));
      dirs.push({ name, type: b[e + 0x42], start: u32(b, e + 0x74), size: u32(b, e + 0x78) });
    }
  }
  const root = dirs[0];
  const miniStream = readBig(root.start, root.size);
  const miniFat: number[] = [];
  for (const s of chain(miniFatStart, fat)) {
    const off = sector(s);
    for (let i = 0; i < secSize / 4; i += 1) miniFat.push(u32(b, off + i * 4));
  }
  const readMini = (start: number, size: number) => {
    const out = new Uint8Array(size);
    let pos = 0;
    for (const s of chain(start, miniFat)) {
      const take = Math.min(miniSize, size - pos);
      if (take <= 0) break;
      out.set(miniStream.subarray(s * miniSize, s * miniSize + take), pos);
      pos += take;
    }
    return out;
  };
  const streams = new Map<string, Uint8Array>();
  for (const d of dirs) {
    if (d.type !== 2) continue;
    streams.set(d.name, d.size < cutoff ? readMini(d.start, d.size) : readBig(d.start, d.size));
  }
  return streams;
}

const CP1252: Record<number, number> = { 0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030, 0x8a: 0x160, 0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153, 0x9e: 0x17e, 0x9f: 0x178 };

/** The paragraphs of a .doc file. A form feed ("\f") marks a page break. */
export function docText(bytes: Uint8Array): string[] {
  const streams = readCompoundFile(bytes);
  const wd = streams.get('WordDocument');
  if (!wd || u16(wd, 0) !== 0xa5ec) throw new Error('This file does not contain a Word document.');
  const flags = u16(wd, 0x0a);
  if (flags & 0x0100) throw new Error('This Word document is password protected. Remove the password in Word first.');
  const table = streams.get(flags & 0x0200 ? '1Table' : '0Table');
  if (!table) throw new Error('This Word document is damaged.');
  const fcClx = u32(wd, 0x01a2);
  const lcbClx = u32(wd, 0x01a6);
  let p = fcClx;
  const end = fcClx + lcbClx;
  let text = '';
  while (p < end) {
    const kind = table[p];
    if (kind === 0x01) {
      p += 3 + u16(table, p + 1);
      continue;
    }
    if (kind !== 0x02) break;
    const lcb = u32(table, p + 1);
    const plc = p + 5;
    const n = (lcb - 4) / 12;
    for (let i = 0; i < n; i += 1) {
      const cpStart = u32(table, plc + i * 4);
      const cpEnd = u32(table, plc + (i + 1) * 4);
      const pcd = plc + (n + 1) * 4 + i * 8;
      const fcRaw = u32(table, pcd + 2);
      const compressed = (fcRaw & 0x40000000) !== 0;
      const count = cpEnd - cpStart;
      if (compressed) {
        const fc = (fcRaw & 0x3fffffff) / 2;
        for (let k = 0; k < count && fc + k < wd.length; k += 1) {
          const c = wd[fc + k];
          text += String.fromCharCode(CP1252[c] ?? c);
        }
      } else {
        const fc = fcRaw & 0x3fffffff;
        for (let k = 0; k < count && fc + k * 2 + 1 < wd.length; k += 1) text += String.fromCharCode(u16(wd, fc + k * 2));
      }
    }
    break;
  }
  if (!text) throw new Error('No text was found in this Word document.');
  // Fields: keep the shown result, drop the code ("\x13 code \x14 result \x15").
  let out = '';
  let depth = 0;
  let inCode: boolean[] = [];
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c === 0x13) {
      depth += 1;
      inCode.push(true);
      continue;
    }
    if (c === 0x14) {
      if (inCode.length) inCode[inCode.length - 1] = false;
      continue;
    }
    if (c === 0x15) {
      depth = Math.max(0, depth - 1);
      inCode.pop();
      continue;
    }
    if (inCode.some((x) => x)) continue;
    if (c === 0x07) out += '\t';
    else if (c === 0x0b) out += '\n';
    else if (c === 0x0c) out += '\r\f\r';
    else if (c === 0x0d) out += '\r';
    else if (c === 0x1e) out += '-';
    else if (c === 0x1f) continue;
    else if (c < 0x20 && c !== 0x09) continue;
    else out += ch;
  }
  void depth;
  inCode = [];
  return out.split('\r').map((s) => s.replace(/\t+$/, ''));
}
