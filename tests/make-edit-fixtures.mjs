// Pictures for the image edit tests. Run: node tests/make-edit-fixtures.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const dir = new URL('./fixtures/', import.meta.url);
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
function png(name, w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x += 1) raw.set(px(x, y), y * (w * 4 + 1) + 1 + x * 4);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(new URL(name, dir), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Green screen: red circle on chroma green.
png('greenscreen.png', 240, 160, (x, y) => (inCircle(x, y, 120, 80, 45) ? [200, 40, 40, 255] : [0, 177, 64, 255]));
// Product on white: blue rounded square with a white "window" inside, on white.
png('product-white.png', 200, 160, (x, y) => {
  const inBox = x > 50 && x < 150 && y > 30 && y < 130;
  const inWindow = x > 85 && x < 115 && y > 65 && y < 95;
  return inBox && !inWindow ? [30, 80, 200, 255] : [255, 255, 255, 255];
});
// Signature: dark blue wave on cream paper with noise.
png('signature.png', 300, 120, (x, y) => {
  const curve = 60 + Math.sin(x / 18) * 25;
  const ink = x > 30 && x < 270 && Math.abs(y - curve) < 2.5;
  const n = (rnd() - 0.5) * 16;
  return ink ? [25, 35, 110, 255] : [245 + n / 2, 238 + n / 2, 220 + n / 2, 255];
});
// Subject for AI background removal: orange ball in front of a soft blue-grey gradient.
png('subject.png', 320, 240, (x, y) => {
  if (inCircle(x, y, 160, 130, 70)) { const s = 1 - ((x - 140) ** 2 + (y - 110) ** 2) / 14000; return [Math.min(255, 230 * s + 25), Math.min(255, 120 * s + 20), 30, 255]; }
  return [150 + y / 6, 170 + y / 8, 190, 255];
});
// Pattern for redaction: fine black/white checker on the left, flat grey on the right.
png('pattern.png', 300, 200, (x, y) => (x < 150 ? ((x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]) : [128, 128, 128, 255]));
// Flat mid-grey photo for the editor and text tools.
png('grey.png', 300, 200, () => [120, 120, 120, 255]);
console.log('edit fixtures written');
