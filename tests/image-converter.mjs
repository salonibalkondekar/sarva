import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { start, openTool, upload, action, check, finish, out, fx } from './lib.mjs';

const magic = (b) => {
  const s = (o, t) => t.split('').every((c, i) => b[o + i] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && s(1, 'PNG')) return 'png';
  if (s(0, 'GIF8')) return 'gif';
  if (s(0, 'RIFF') && s(8, 'WEBP')) return 'webp';
  if (s(4, 'ftypavif')) return 'avif';
  if (s(0, 'BM')) return 'bmp';
  if (s(0, 'II*\0') || s(0, 'MM\0*')) return 'tiff';
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'ico';
  return '?';
};
const dims = (path) => {
  const o = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path]).toString();
  return [Number(o.match(/pixelWidth: (\d+)/)?.[1]), Number(o.match(/pixelHeight: (\d+)/)?.[1])];
};
/** Colour of the top-left pixel, read by turning the file into a BMP with sips. */
const corner = (path) => {
  const bmp = out('corner.bmp');
  execFileSync('sips', ['-s', 'format', 'bmp', path, '--out', bmp], { stdio: 'ignore' });
  const b = readFileSync(bmp);
  const offset = b.readUInt32LE(10), w = b.readInt32LE(18), h = b.readInt32LE(22), bpp = b.readUInt16LE(28);
  const row = Math.ceil((w * bpp) / 32) * 4;
  const y = h > 0 ? h - 1 : 0; // bottom-up: top row is last
  const p = offset + y * row;
  return [b[p + 2], b[p + 1], b[p]];
};
const gifFrames = (b) => { let n = 0; for (let i = 0; i < b.length - 2; i += 1) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) n += 1; return n; };

const { browser, page, errors } = await start();
await openTool(page, 'image-converter');

// Many formats in, all read
await upload(page, ['photo.jpg', 'clear.png', 'photo.heic', 'tall.tiff', 'wide.bmp', 'icon.ico', 'logo.svg', 'anim.gif', 'notes.txt']);
await page.waitForFunction(() => document.querySelectorAll('[data-item] .animate-spin').length === 0, null, { timeout: 30000 });
const labels = await page.locator('[data-item]').allInnerTexts();
check(labels.length === 9, 'nine files listed', labels.length);
check(labels.find((l) => l.includes('photo.heic'))?.includes('HEIC'), 'HEIC photo read', labels.find((l) => l.includes('photo.heic')));
check(labels.find((l) => l.includes('tall.tiff'))?.includes('TIFF'), 'TIFF read');
check(labels.find((l) => l.includes('logo.svg'))?.includes('SVG'), 'SVG read');
check(labels.find((l) => l.includes('anim.gif'))?.includes('animated'), 'animated GIF noticed');
check(labels.find((l) => l.includes('notes.txt'))?.includes('Not an image'), 'text file refused');
await page.screenshot({ path: out('imgconv-list.png'), caret: 'initial' });

// All to PNG → ZIP with 8 PNGs
await page.getByLabel('PNG', { exact: true }).check({ force: true });
let r = await action(page, 'Convert to PNG');
check(r.name.endsWith('.zip'), 'many files make a ZIP', r.name);
let zip = unzipSync(readFileSync(r.path));
let names = Object.keys(zip);
check(names.length === 8 && names.every((n) => n.endsWith('.png') && magic(zip[n]) === 'png'), '8 real PNGs in the ZIP', names.join(','));
await page.screenshot({ path: out('imgconv-done.png'), caret: 'initial' });

// Keep only some files for format checks
const keep = async (list) => {
  for (const name of await page.locator('[data-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')))) {
    if (!list.includes(name)) await page.getByRole('button', { name: `Remove ${name}`, exact: true }).click();
  }
};
await keep(['photo.jpg']);
for (const [fmt, label] of [['jpg', 'JPG'], ['webp', 'WebP'], ['avif', 'AVIF'], ['gif', 'GIF'], ['bmp', 'BMP'], ['tiff', 'TIFF'], ['ico', 'ICO']]) {
  await page.getByLabel(label, { exact: true }).check({ force: true });
  r = await action(page, `Convert to ${label}`, `conv.${fmt}`, 120000);
  const b = readFileSync(r.path);
  check(magic(b) === fmt && r.name === `photo.${fmt}`, `photo.jpg → ${label}`, `${magic(b)} ${r.name} ${b.length}B`);
}
// ICO sizes
const ico = readFileSync(out('conv.ico'));
check(ico.readUInt16LE(4) === 4, 'ICO holds 4 sizes', ico.readUInt16LE(4));

// Resize: max width 200
await page.getByLabel('JPG', { exact: true }).check({ force: true });
await page.getByLabel('Max size').check({ force: true });
await page.getByLabel('Max width').fill('200');
await page.getByLabel('Max height').fill('2000');
r = await action(page, 'Convert to JPG', 'small.jpg');
const [w, h] = dims(r.path);
check(w === 200 && h > 0, 'resized to 200 px wide', `${w}x${h}`);
// quality affects size
await page.getByLabel('Original').check({ force: true });
await page.locator('input[type=range]').fill('30');
r = await action(page, 'Convert to JPG', 'q30.jpg');
const q30 = readFileSync(r.path).length;
await page.locator('input[type=range]').fill('95');
r = await action(page, 'Convert to JPG', 'q95.jpg');
const q95 = readFileSync(r.path).length;
check(q30 < q95, 'lower quality is smaller', `${q30} < ${q95}`);

// Transparent PNG → JPG gets white; with fill on PNG gets the colour
await page.getByRole('button', { name: 'Remove all' }).click();
await upload(page, 'clear.png');
await page.waitForSelector('[data-item] img');
await page.getByLabel('JPG', { exact: true }).check({ force: true });
r = await action(page, 'Convert to JPG', 'clear.jpg');
let c = corner(r.path);
check(c.every((v) => v > 245), 'see-through becomes white in JPG', c.join(','));
await page.getByLabel('PNG', { exact: true }).check({ force: true });
await page.getByLabel('Fill see-through areas with a colour').check();
await page.getByLabel('Background code').fill('#ff0000');
r = await action(page, 'Convert to PNG', 'clear-red.png');
c = corner(r.path);
check(c[0] > 240 && c[1] < 20 && c[2] < 20, 'fill colour applied', c.join(','));

// Animated GIF stays animated as GIF; WebP gets one frame + note
await page.getByRole('button', { name: 'Remove all' }).click();
await upload(page, 'anim.gif');
await page.waitForSelector('[data-item] img');
await page.getByLabel('GIF', { exact: true }).check({ force: true });
r = await action(page, 'Convert to GIF', 'anim-out.gif');
check(gifFrames(readFileSync(r.path)) === 3, 'GIF keeps its 3 frames', gifFrames(readFileSync(r.path)));
await page.getByLabel('Keep animation').uncheck();
r = await action(page, 'Convert to GIF', 'anim-one.gif');
check(gifFrames(readFileSync(r.path)) <= 1, 'Keep animation off gives one frame');
await page.getByLabel('WebP', { exact: true }).check({ force: true });
check(await page.getByText('keep only their first frame').isVisible(), 'WebP explains first frame only');

// HEIC → JPG keeps dimensions
await page.getByRole('button', { name: 'Remove all' }).click();
await upload(page, 'photo.heic');
await page.waitForSelector('[data-item] img');
await page.getByLabel('JPG', { exact: true }).check({ force: true });
r = await action(page, 'Convert to JPG', 'heic.jpg');
check(magic(readFileSync(r.path)) === 'jpg' && dims(r.path)[0] === dims(fx('photo.heic'))[0], 'HEIC → JPG, same size', dims(r.path).join('x'));

// Night + phone
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('imgconv-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');
await page.setViewportSize({ width: 390, height: 844 });
check((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scroll on a phone');
await page.screenshot({ path: out('imgconv-phone.png'), caret: 'initial', fullPage: true });

await finish(browser, errors);
