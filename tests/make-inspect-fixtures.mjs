// Makes tests/fixtures/gps.jpg: photo.jpg with a hand-written EXIF block
// (camera, date, settings, orientation and a GPS location). No outside tools.
import { readFileSync, writeFileSync } from 'node:fs';

const fx = (n) => new URL(`./fixtures/${n}`, import.meta.url).pathname;

// TIFF types: 2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL
const ascii = (s) => ({ type: 2, count: s.length + 1, data: Buffer.from(s + '\0', 'latin1') });
const short = (v) => ({ type: 3, count: 1, data: Buffer.from([v & 255, v >> 8, 0, 0]) });
const long = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return { type: 4, count: 1, data: b }; };
const rational = (...pairs) => {
  const b = Buffer.alloc(pairs.length * 8);
  pairs.forEach(([n, d], i) => { b.writeUInt32LE(n, i * 8); b.writeUInt32LE(d, i * 8 + 4); });
  return { type: 5, count: pairs.length, data: b };
};

/** Lays out one IFD at `start` (offset from the TIFF header). Returns its bytes. */
function ifd(entries, start) {
  const tags = Object.keys(entries).map(Number).sort((a, b) => a - b);
  const head = 2 + tags.length * 12 + 4;
  const table = Buffer.alloc(head);
  const extra = [];
  let extraAt = start + head;
  table.writeUInt16LE(tags.length, 0);
  tags.forEach((tag, i) => {
    const e = entries[tag];
    const o = 2 + i * 12;
    table.writeUInt16LE(tag, o);
    table.writeUInt16LE(e.type, o + 2);
    table.writeUInt32LE(e.count, o + 4);
    if (e.data.length <= 4) e.data.copy(table, o + 8);
    else {
      table.writeUInt32LE(extraAt, o + 8);
      const d = e.data.length % 2 ? Buffer.concat([e.data, Buffer.alloc(1)]) : e.data;
      extra.push(d);
      extraAt += d.length;
    }
  });
  table.writeUInt32LE(0, head - 4);
  return Buffer.concat([table, ...extra]);
}

function buildExif() {
  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]);
  // Size IFD0 first with placeholder pointers, then place the others after it.
  const ifd0 = (exifAt, gpsAt) => ({
    0x010f: ascii('SarvaCam'),
    0x0110: ascii('Test Model X'),
    0x0112: short(6),
    0x0131: ascii('Sarva fixture'),
    0x8769: long(exifAt),
    0x8825: long(gpsAt),
  });
  const len0 = ifd(ifd0(0, 0), 8).length;
  const exifAt = 8 + len0;
  const exifIfd = {
    0x829a: rational([1, 250]),
    0x829d: rational([28, 10]),
    0x8827: short(200),
    0x9003: ascii('2024:05:17 14:32:10'),
    0x920a: rational([35, 1]),
  };
  const exifBytes = ifd(exifIfd, exifAt);
  const gpsAt = exifAt + exifBytes.length;
  const gps = {
    0x0001: ascii('N'),
    0x0002: rational([18, 1], [31, 1], [1344, 100]),
    0x0003: ascii('E'),
    0x0004: rational([73, 1], [51, 1], [2412, 100]),
  };
  return Buffer.concat([header, ifd(ifd0(exifAt, gpsAt), 8), exifBytes, ifd(gps, gpsAt)]);
}

// photo.jpg, without its own small EXIF block, so there is only one.
const src = readFileSync(fx('photo.jpg'));
const keep = [src.subarray(0, 2)];
for (let i = 2; i < src.length; ) {
  const m = src[i + 1];
  if (m === 0xda) { keep.push(src.subarray(i)); break; }
  const len = src.readUInt16BE(i + 2);
  const seg = src.subarray(i, i + 2 + len);
  if (!(m === 0xe1 && seg.subarray(4, 8).toString('latin1') === 'Exif')) keep.push(seg);
  i += 2 + len;
}
const jpg = Buffer.concat(keep);
const tiff = buildExif();
const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
const app1 = Buffer.alloc(4);
app1.writeUInt16BE(0xffe1, 0);
app1.writeUInt16BE(body.length + 2, 2);
// After SOI and any APP0 (JFIF) segment.
let at = 2;
if (jpg[2] === 0xff && jpg[3] === 0xe0) at = 4 + jpg.readUInt16BE(4);
const outBuf = Buffer.concat([jpg.subarray(0, at), app1, body, jpg.subarray(at)]);
writeFileSync(fx('gps.jpg'), outBuf);
console.log('wrote gps.jpg', outBuf.length, 'bytes');
