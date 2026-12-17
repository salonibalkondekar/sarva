import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { start, openTool, upload, action, check, finish, out, pdfInfo } from './lib.mjs';

const { browser, page, errors } = await start();
let n = 0;
const save = (label, ext) => action(page, label, `comb-${(n += 1)}.${ext}`, 120000);
const pngSize = (b) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });
const gifFrames = (b) => { let c = 0; for (let i = 0; i + 2 < b.length; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) c++; return c; };
const shot = (name) => page.screenshot({ path: out(name), fullPage: false });
const dims = async () => (await page.locator('[data-dims]').first().textContent()).trim();
const waitPreview = async () => { await page.waitForSelector('[data-dims]'); await page.waitForTimeout(400); };

// ---- Image combiner: grid, 2 columns, gap 16, margin 16, matched to largest
await openTool(page, 'image-combiner');
await upload(page, ['photo.jpg', 'tall.jpg']);
await waitPreview();
check((await dims()).includes('1648') && (await dims()).includes('632'), 'combiner shows result size', await dims());
let r = await save('Combine images', 'png');
let s = pngSize(readFileSync(r.path));
check(s.w === 1648 && s.h === 632, 'combined grid size', `${s.w}x${s.h}`);
check(r.name.startsWith('combined'), 'combined file name', r.name);
await shot('comb-combiner-day.png');

// ---- Stitch vertical: same width, heights added
await openTool(page, 'stitch-images-vertical');
await upload(page, ['photo.jpg', 'tall.jpg']);
await waitPreview();
r = await save('Stitch images', 'png');
s = pngSize(readFileSync(r.path));
check(s.w === 800 && s.h === 495 + 1294, 'vertical stitch matches widths', `${s.w}x${s.h}`);
await page.getByRole('button', { name: /Move photo.jpg later/ }).click();
await page.waitForTimeout(300);
const order = await page.locator('[data-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')));
check(order[0] === 'tall.jpg', 'reorder moves image', order.join(','));

// ---- Stitch side by side: same height, widths added
await openTool(page, 'stitch-images-horizontal');
await upload(page, ['photo.jpg', 'tall.jpg']);
await waitPreview();
r = await save('Stitch images', 'png');
s = pngSize(readFileSync(r.path));
check(s.h === 600 && s.w === 970 + 371, 'side-by-side stitch matches heights', `${s.w}x${s.h}`);

// ---- Splitter: 3 x 3 grid -> 9 tiles
await openTool(page, 'image-splitter');
await upload(page, 'photo.jpg');
await page.waitForSelector('[data-count]');
await page.getByRole('button', { name: '3 × 3' }).click();
await page.waitForTimeout(200);
check(/^9 pieces/.test((await page.locator('[data-count]').textContent()).trim()), 'splitter counts 9 pieces', await page.locator('[data-count]').textContent());
r = await save('Split image', 'zip');
let z = unzipSync(readFileSync(r.path));
let names = Object.keys(z);
check(names.length === 9, 'splitter zip has 9 tiles', names.length);
const t0 = pngSize(Buffer.from(z[names.find((x) => /r01 c01/.test(x))] ?? z[names[0]])) ;
const jpgOrPng = names[0].split('.').pop();
check(jpgOrPng === 'jpg' || jpgOrPng === 'png', 'tiles keep a picture format', jpgOrPng);
if (jpgOrPng === 'png') check(t0.w === 267 && t0.h === 165, 'tile size', `${t0.w}x${t0.h}`);
await page.getByLabel('Tile size', { exact: true }).check({ force: true });
await page.getByLabel('Tile width').fill('400');
await page.getByLabel('Tile height').fill('250');
await page.waitForTimeout(300);
check(/^4 pieces/.test((await page.locator('[data-count]').textContent()).trim()), 'tile size mode counts pieces', await page.locator('[data-count]').textContent());
await shot('comb-splitter-day.png');

// ---- Contact sheet: PDF pages
await openTool(page, 'contact-sheet');
await upload(page, ['photo.jpg', 'tall.jpg', 'wide.png', 'clear.png', 'photo.jpg']);
await page.waitForTimeout(1500);
r = await save('Make contact sheet', 'pdf');
let info = await pdfInfo(r.path);
check(info.count === 1 && info.pages[0].w === 595 && info.pages[0].h === 842, 'contact sheet is one A4 page', JSON.stringify(info.pages));
await page.getByLabel('Columns').fill('1');
await page.waitForTimeout(300);
r = await save('Make contact sheet', 'pdf');
info = await pdfInfo(r.path);
check(info.count >= 2, 'one column spreads over more pages', info.count);
await page.getByLabel('PNG', { exact: true }).check({ force: true });
await page.getByLabel('Columns').fill('4');
await page.waitForTimeout(300);
r = await save('Make contact sheet', 'png');
s = pngSize(readFileSync(r.path));
check(s.w > 1000 && s.h > s.w, 'contact sheet as picture, portrait page', `${s.w}x${s.h}`);
await shot('comb-contact-day.png');

// ---- GIF maker: frames from images, and from a GIF
await openTool(page, 'gif-maker');
await upload(page, ['photo.jpg', 'tall.jpg', 'wide.png']);
await page.waitForSelector('[data-frame]');
await page.waitForTimeout(800);
check((await page.locator('[data-frame]').count()) === 3, 'three frames listed');
r = await save('Make GIF', 'gif');
let g = readFileSync(r.path);
check(g.subarray(0, 6).toString() === 'GIF89a', 'valid GIF header');
check(gifFrames(g) === 3, 'GIF has 3 frames', gifFrames(g));
check(g.readUInt16LE(6) === 800 && g.readUInt16LE(8) === 495, 'GIF uses first frame size', `${g.readUInt16LE(6)}x${g.readUInt16LE(8)}`);
await page.getByLabel('Play back and forth').check();
r = await save('Make GIF', 'gif');
check(gifFrames(readFileSync(r.path)) === 4, 'back and forth adds frames', gifFrames(readFileSync(r.path)));
await shot('comb-gif-day.png');
await openTool(page, 'gif-maker');
await upload(page, 'anim.gif');
await page.waitForSelector('[data-frame]');
await page.waitForTimeout(600);
check((await page.locator('[data-frame]').count()) === 3, 'a dropped GIF opens as its frames');
r = await save('Make GIF', 'gif');
g = readFileSync(r.path);
check(gifFrames(g) === 3 && g.readUInt16LE(6) === 60, 'GIF re-saved with 3 frames', `${gifFrames(g)} ${g.readUInt16LE(6)}`);

// ---- Sprite sheet: PNG + JSON + CSS
await openTool(page, 'sprite-sheet-generator');
await upload(page, ['clear.png', 'photo.jpg', 'tall.jpg']);
await waitPreview();
r = await save('Make sprite sheet', 'zip');
z = unzipSync(readFileSync(r.path));
names = Object.keys(z).sort();
check(names.join(',') === 'sprites.css,sprites.json,sprites.png', 'sprite zip has 3 files', names.join(','));
const meta = JSON.parse(strFromU8(z['sprites.json']));
const sheet = pngSize(Buffer.from(z['sprites.png']));
const frames = Object.values(meta.frames);
check(frames.length === 3 && meta.width === sheet.w && meta.height === sheet.h, 'sprite JSON matches sheet', JSON.stringify({ n: frames.length, w: meta.width, sw: sheet.w }));
const overlap = frames.some((a, i) => frames.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
check(!overlap && frames.every((f) => f.x + f.w <= sheet.w && f.y + f.h <= sheet.h), 'sprites do not overlap and fit');
check(strFromU8(z['sprites.css']).includes('background-position'), 'CSS has positions');
await page.getByLabel('Power-of-two size').check();
await page.waitForTimeout(300);
r = await save('Make sprite sheet', 'zip');
const p2 = pngSize(Buffer.from(unzipSync(readFileSync(r.path))['sprites.png']));
const pow = (v) => (v & (v - 1)) === 0;
check(pow(p2.w) && pow(p2.h), 'power-of-two sheet', `${p2.w}x${p2.h}`);

// ---- Night theme and phone width
await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark'); });
await shot('comb-sprite-night.png');
for (const slug of ['image-combiner', 'image-splitter', 'gif-maker', 'contact-sheet', 'sprite-sheet-generator', 'stitch-images-vertical']) {
  await page.setViewportSize({ width: 390, height: 800 });
  await openTool(page, slug);
  await upload(page, slug === 'image-splitter' ? 'photo.jpg' : ['photo.jpg', 'tall.jpg', 'wide.png']);
  await page.waitForTimeout(1200);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 390, `${slug}: no sideways scroll at phone width`, sw);
  if (slug === 'gif-maker') await page.screenshot({ path: out('comb-gif-phone.png'), fullPage: true });
}

await finish(browser, errors, 'combine');
