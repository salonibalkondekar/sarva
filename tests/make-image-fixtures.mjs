// Builds image fixtures: animated GIF, see-through PNG, SVG. Run: node tests/make-image-fixtures.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;

const dir = new URL('./fixtures/', import.meta.url);

// 3-frame animated GIF, 60x40: red, green, blue squares moving.
{
  const gif = GIFEncoder();
  const colors = [[220, 40, 40], [40, 180, 60], [40, 80, 220]];
  colors.forEach((c, f) => {
    const w = 60, h = 40, rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const on = x >= f * 20 && x < f * 20 + 20;
      rgba.set(on ? [...c, 255] : [255, 255, 255, 255], i);
    }
    const palette = quantize(rgba, 16);
    gif.writeFrame(applyPalette(rgba, palette), w, h, { palette, delay: 200 });
  });
  gif.finish();
  writeFileSync(new URL('anim.gif', dir), gif.bytes());
}

// 80x80 PNG: transparent with an opaque teal circle.
{
  const w = 80, h = 80;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x += 1) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      const inside = (x - 40) ** 2 + (y - 40) ** 2 < 30 ** 2;
      raw.set(inside ? [15, 118, 110, 255] : [0, 0, 0, 0], o);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(new URL('clear.png', dir), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

writeFileSync(new URL('logo.svg', dir), '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60"><rect width="120" height="60" rx="10" fill="#0f766e"/><circle cx="30" cy="30" r="14" fill="#fff"/></svg>');
writeFileSync(new URL('notes.txt', dir), 'not an image\n');
console.log('image fixtures written');
