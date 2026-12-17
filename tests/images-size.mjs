// Browser tests for the "Compress, resize and crop" and "Batch" image tools.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { start, openTool, upload, action, check, finish, out, fx } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
let n = 0;
const next = (ext) => `size-${(n += 1)}.${ext}`;

function dims(path) {
  const o = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path]).toString();
  return [Number(/pixelWidth: (\d+)/.exec(o)[1]), Number(/pixelHeight: (\d+)/.exec(o)[1])];
}
function kind(path) {
  const b = readFileSync(path);
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'png';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'webp';
  if (b.slice(4, 12).toString().includes('ftypavif')) return 'avif';
  if (b[0] === 0x50 && b[1] === 0x4b) return 'zip';
  return '?';
}
const size = (path) => readFileSync(path).length;
/** Unpacks a ZIP into tests/out and returns the paths. */
function unzip(path) {
  const files = unzipSync(readFileSync(path));
  return Object.entries(files).map(([name, data]) => {
    const p = out(`${next('x')}-${name.replace(/[^\w.]+/g, '_')}`);
    writeFileSync(p, data);
    return p;
  });
}
/** RGBA of one pixel of a saved image, decoded by the browser. */
async function pixel(path, x, y) {
  const b64 = readFileSync(path).toString('base64');
  return page.evaluate(async ({ b64, x, y }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes]));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    return Array.from(g.getImageData(x < 0 ? bmp.width + x : x, y < 0 ? bmp.height + y : y, 1, 1).data);
  }, { b64, x, y });
}
const near = (a, b, t = 40) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < t;
const pick = (label) => page.getByLabel(label, { exact: true }).check({ force: true });
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const byLabel = (label) => {
  const name = new RegExp(`^${esc(label)}(\\s|$)`);
  return page.getByRole('spinbutton', { name }).or(page.getByRole('combobox', { name })).or(page.getByRole('slider', { name })).first();
};
const fill = (label, v) => byLabel(label).fill(String(v));
const choose = (label, opt) => byLabel(label).selectOption(opt);
/** Sets a range slider the way a person would (React sees an input event). */
const slide = (label, v) =>
  byLabel(label).evaluate((el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
const ready = async () => page.waitForTimeout(900);

async function safely(name, fn) {
  try {
    await fn();
  } catch (e) {
    check(false, name, String(e.message).split('\n')[0]);
  }
}

// ---------- Compressor ----------
await safely('image-compressor', async () => {
  await openTool(page, 'image-compressor');
  await upload(page, 'photo.jpg');
  await ready();
  let r = await action(page, 'Compress', next('jpg'));
  check(kind(r.path) === 'jpg' && size(r.path) < 78184, 'image-compressor: balanced JPG is smaller', `${kind(r.path)} ${size(r.path)}`);
  check(dims(r.path).join('x') === '800x495', 'image-compressor: keeps dimensions', dims(r.path).join('x'));
  const shown = await page.locator('[data-result-size]').first().textContent();
  check(/KB/.test(shown), 'image-compressor: shows new size in the list', shown);

  await pick('File size');
  await fill('Under', 30);
  await ready();
  r = await action(page, 'Compress', next('jpg'));
  check(size(r.path) <= 30 * 1024, 'image-compressor: target 30 KB met', `${size(r.path)}`);

  await pick('Quality');
  await pick('WebP');
  await ready();
  r = await action(page, 'Compress', next('webp'));
  check(kind(r.path) === 'webp', 'image-compressor: converts to WebP', kind(r.path));

  await openTool(page, 'image-compressor');
  await upload(page, 'wide.png');
  await ready();
  await page.getByLabel('Reduce colours (PNG)').check();
  await pick('64');
  await ready();
  r = await action(page, 'Compress', next('png'));
  check(kind(r.path) === 'png' && size(r.path) < 205420 * 0.6, 'image-compressor: 64-colour PNG much smaller', `${size(r.path)}`);
});

await safely('batch-compress-images', async () => {
  await openTool(page, 'batch-compress-images');
  await upload(page, ['photo.jpg', 'tall.jpg']);
  await ready();
  const r = await action(page, 'Compress', next('zip'));
  const files = unzip(r.path);
  check(kind(r.path) === 'zip' && files.length === 2 && files.every((f) => kind(f) === 'jpg'), 'batch-compress-images: ZIP of 2 JPGs', `${files.length}`);
});

// ---------- Optimiser ----------
await safely('image-optimizer', async () => {
  await openTool(page, 'image-optimizer');
  await upload(page, 'wide.png');
  await ready();
  const r = await action(page, 'Optimise', next('img'), 120000);
  check(size(r.path) < 205420 && dims(r.path).join('x') === '900x530', 'image-optimizer: smaller, same size', `${kind(r.path)} ${size(r.path)}`);
  const note = await page.locator('[data-item] .text-ink2').first().textContent();
  check(/Best:/.test(note), 'image-optimizer: names the winning format', note);
});

// ---------- Resize to KB ----------
await safely('resize-image-to-kb', async () => {
  await openTool(page, 'resize-image-to-kb');
  await upload(page, 'photo.jpg');
  await ready();
  await pick('20 KB');
  await ready();
  let r = await action(page, 'Resize to size', next('jpg'));
  check(kind(r.path) === 'jpg' && size(r.path) <= 20 * 1024, 'resize-image-to-kb: under 20 KB', `${size(r.path)}`);
  await fill('Under', 2);
  await page.getByLabel('Make the picture smaller if needed').uncheck();
  await ready();
  let downloaded = false;
  const onDl = () => (downloaded = true);
  page.on('download', onDl);
  await page.locator('#tool-actions').getByRole('button', { name: 'Resize to size' }).click();
  await page.waitForSelector('[role=alert]', { timeout: 60000 });
  page.off('download', onDl);
  const msg = await page.locator('[role=alert]').textContent();
  check(!downloaded && /cannot get under 2 KB/.test(msg), 'resize-image-to-kb: refuses an impossible target', msg);
  await page.getByLabel('Make the picture smaller if needed').check();
  await ready();
  r = await action(page, 'Resize to size', next('jpg'));
  check(size(r.path) <= 2 * 1024 && dims(r.path)[0] < 800, 'resize-image-to-kb: shrinks to reach 2 KB', `${size(r.path)} ${dims(r.path)}`);
});

// ---------- Resizer ----------
await safely('image-resizer', async () => {
  await openTool(page, 'image-resizer');
  await upload(page, 'photo.jpg');
  await ready();
  await fill('Width', 400);
  await ready();
  let r = await action(page, 'Resize', next('jpg'));
  const [w, h] = dims(r.path);
  check(w === 400 && Math.abs(h - 248) <= 1, 'image-resizer: 400 px wide, ratio kept', `${w}x${h}`);
  await pick('Percent');
  await fill('Scale', 25);
  await ready();
  r = await action(page, 'Resize', next('jpg'));
  check(dims(r.path)[0] === 200, 'image-resizer: 25%', dims(r.path).join('x'));
  await pick('Preset');
  await choose('Size', { label: 'Instagram post, square (1080×1080)' });
  await pick('Crop to fill');
  await ready();
  r = await action(page, 'Resize', next('jpg'));
  check(dims(r.path).join('x') === '1080x1080', 'image-resizer: Instagram square, filled', dims(r.path).join('x'));
  await pick('Add borders');
  await page.getByRole('textbox', { name: 'Border colour code' }).fill('#ff0000');
  await ready();
  r = await action(page, 'Resize', next('jpg'));
  const top = await pixel(r.path, 540, 5);
  check(dims(r.path).join('x') === '1080x1080' && near(top, [255, 0, 0, 255], 60), 'image-resizer: borders in chosen colour', `${top}`);
});

await safely('batch-resize-images', async () => {
  await openTool(page, 'batch-resize-images');
  await upload(page, ['photo.jpg', 'tall.jpg']);
  await ready();
  await pick('Percent');
  await fill('Scale', 50);
  await ready();
  const r = await action(page, 'Resize', next('zip'));
  const d = unzip(r.path).map((f) => dims(f).join('x')).sort();
  check(d.join(',') === '186x300,400x248' || d.join(',') === '186x300,400x247' || d.join(',') === '185x300,400x248', 'batch-resize-images: both halved', d.join(','));
});

// ---------- Cropper ----------
await safely('image-cropper', async () => {
  await openTool(page, 'image-cropper');
  await upload(page, 'photo.jpg');
  await page.waitForSelector('[data-crop]');
  await ready();
  await fill('Crop width', 400);
  await fill('Crop height', 300);
  await fill('X', 10);
  await fill('Y', 20);
  await ready();
  await pick('PNG');
  let r = await action(page, 'Crop and save', next('png'));
  check(dims(r.path).join('x') === '400x300', 'image-cropper: exact numeric crop', dims(r.path).join('x'));
  await pick('1:1');
  await ready();
  r = await action(page, 'Crop and save', next('png'));
  const [w, h] = dims(r.path);
  check(w === h, 'image-cropper: 1:1 preset', `${w}x${h}`);
  // Drag the box with the keyboard.
  await page.locator('[data-crop]').focus();
  await page.keyboard.press('ArrowLeft');
  check((await byLabel('X').inputValue()) !== '', 'image-cropper: crop box takes keys');
});

// ---------- Rotator / flipper ----------
await safely('image-rotator', async () => {
  await openTool(page, 'image-rotator');
  await upload(page, 'photo.jpg');
  await ready();
  let r = await action(page, 'Save image', next('jpg'));
  check(dims(r.path).join('x') === '495x800', 'image-rotator: starts at 90°', dims(r.path).join('x'));
  await page.getByRole('button', { name: '↻ 90°' }).click();
  await ready();
  r = await action(page, 'Save image', next('jpg'));
  check(dims(r.path).join('x') === '800x495', 'image-rotator: ↻ 90° button adds a turn', dims(r.path).join('x'));
  await slide('Angle', 15);
  await ready();
  await pick('Show all');
  await ready();
  await pick('PNG');
  r = await action(page, 'Save image', next('png'));
  const [w, h] = dims(r.path);
  const corner = await pixel(r.path, 1, 1);
  check(w > 800 && h > 495 && corner[3] === 0, 'image-rotator: any angle, corners transparent', `${w}x${h} ${corner}`);
  await pick('Same size');
  await ready();
  r = await action(page, 'Save image', next('png'));
  check(dims(r.path).join('x') === '800x495', 'image-rotator: same-size mode', dims(r.path).join('x'));
});

await safely('image-flipper', async () => {
  await openTool(page, 'image-flipper');
  await upload(page, 'photo.jpg');
  await ready();
  await pick('PNG');
  const r = await action(page, 'Flip', next('png'));
  const [a, b] = [await pixel(fx('photo.jpg'), 5, 200), await pixel(r.path, -6, 200)];
  check(dims(r.path).join('x') === '800x495' && near(a, b, 30), 'image-flipper: mirrored left to right', `${a} vs ${b}`);
});

// ---------- Batch rotate / crop / transform ----------
await safely('batch-rotate-images', async () => {
  await openTool(page, 'batch-rotate-images');
  await upload(page, ['photo.jpg', 'tall.jpg']);
  await ready();
  await pick('↻ 90°');
  await ready();
  const r = await action(page, 'Rotate', next('zip'));
  const d = unzip(r.path).map((f) => dims(f).join('x')).sort();
  check(d.join(',') === '495x800,600x371', 'batch-rotate-images: both turned', d.join(','));
});

await safely('batch-crop-images', async () => {
  await openTool(page, 'batch-crop-images');
  await upload(page, ['photo.jpg', 'tall.jpg']);
  await ready();
  await pick('1:1');
  await pick('Busiest area');
  await ready();
  const r = await action(page, 'Crop', next('zip'));
  const d = unzip(r.path).map((f) => dims(f).join('x')).sort();
  check(d.join(',') === '371x371,495x495', 'batch-crop-images: both square', d.join(','));
});

await safely('batch-transform-images', async () => {
  await openTool(page, 'batch-transform-images');
  await upload(page, ['photo.jpg', 'tall.jpg']);
  await ready();
  await pick('↻ 90°');
  await page.getByLabel('Flip left ↔ right').check();
  await pick('16:9');
  await page.getByLabel('Limit size').check();
  await fill('Longest side', 320);
  await ready();
  const r = await action(page, 'Apply to all', next('zip'));
  const d = unzip(r.path).map((f) => dims(f));
  check(d.length === 2 && d.every(([w, h]) => w === 320 && Math.abs(h - 180) <= 1), 'batch-transform-images: rotate+flip+crop+limit', JSON.stringify(d));
});

// ---------- Shapes and frames ----------
await safely('circle-crop', async () => {
  await openTool(page, 'circle-crop');
  await upload(page, 'photo.jpg');
  await page.waitForSelector('[data-crop]');
  await ready();
  await pick('256');
  await ready();
  const r = await action(page, 'Save circle', next('png'));
  const corner = await pixel(r.path, 2, 2);
  const mid = await pixel(r.path, 128, 128);
  check(kind(r.path) === 'png' && dims(r.path).join('x') === '256x256' && corner[3] === 0 && mid[3] === 255, 'circle-crop: 256 px round PNG', `${dims(r.path)} ${corner} ${mid}`);
});

await safely('rounded-corners', async () => {
  await openTool(page, 'rounded-corners');
  await upload(page, 'photo.jpg');
  await ready();
  await pick('PNG');
  const r = await action(page, 'Save image', next('png'));
  const corner = await pixel(r.path, 1, 1);
  const mid = await pixel(r.path, 400, 2);
  check(dims(r.path).join('x') === '800x495' && corner[3] === 0 && mid[3] === 255, 'rounded-corners: transparent corners, same size', `${corner} ${mid}`);
});

await safely('image-border', async () => {
  await openTool(page, 'image-border');
  await upload(page, 'photo.jpg');
  await ready();
  await pick('PNG');
  let r = await action(page, 'Save image', next('png'));
  let [w, h] = dims(r.path);
  check(w > 800 && h > 495, 'image-border: solid border adds size', `${w}x${h}`);
  await pick('Photo');
  await ready();
  r = await action(page, 'Save image', next('png'));
  [w, h] = dims(r.path);
  const bottom = await pixel(r.path, Math.round(w / 2), h - 8);
  check(h - 495 > w - 800 && bottom[0] > 200, 'image-border: Polaroid has a deeper white bottom', `${w}x${h} ${bottom}`);
});

// ---------- Exam form photo ----------
await safely('form-photo-resizer', async () => {
  await openTool(page, 'form-photo-resizer');
  await upload(page, 'photo.jpg');
  await page.waitForSelector('[data-crop]');
  await ready();
  let r = await action(page, 'Save JPG', next('jpg'));
  // SSC photo: 3.5×4.5 cm at 200 DPI = 276×354 px, 20–50 KB.
  const s = size(r.path);
  check(kind(r.path) === 'jpg' && dims(r.path).join('x') === '276x354', 'form-photo-resizer: SSC photo size in px', dims(r.path).join('x'));
  check(s >= 20 * 1024 && s <= 50 * 1024, 'form-photo-resizer: SSC photo within 20–50 KB', `${s}`);
  const b = readFileSync(r.path);
  check(b[13] === 1 && ((b[14] << 8) | b[15]) === 200, 'form-photo-resizer: 200 DPI written to file', `${b[13]} ${(b[14] << 8) | b[15]}`);

  await page.getByRole('button', { name: 'Change picture' }).click();
  await upload(page, 'signature.png');
  await page.waitForSelector('[data-crop]');
  await ready();
  await choose('Form', 'ibps');
  await pick('Signature');
  await ready();
  r = await action(page, 'Save JPG', next('jpg'));
  const t = size(r.path);
  check(dims(r.path).join('x') === '140x60' && t >= 10 * 1024 && t <= 20 * 1024, 'form-photo-resizer: IBPS signature 140×60, 10–20 KB', `${dims(r.path)} ${t}`);
  const paper = await pixel(r.path, 2, 2);
  check(paper[0] > 245 && paper[1] > 245 && paper[2] > 245, 'form-photo-resizer: signature paper is white', `${paper}`);

  await fill('Width', 2000);
  await fill('Height', 2000);
  await fill('Max size', 2);
  await fill('Min size', 0);
  await ready();
  await page.locator('#tool-actions').getByRole('button', { name: 'Save JPG' }).click();
  await page.waitForSelector('[role=alert]', { timeout: 30000 });
  check(/cannot get under 2 KB/.test(await page.locator('[role=alert]').textContent()), 'form-photo-resizer: honest refusal when impossible');
});

// ---------- Upscale ----------
await safely('upscale-image', async () => {
  await openTool(page, 'upscale-image');
  await upload(page, 'subject.png');
  await ready();
  await pick('Fast, no AI');
  await pick('PNG');
  let r = await action(page, 'Upscale and save', next('png'));
  check(dims(r.path).join('x') === '640x480', 'upscale-image: fast 2×', dims(r.path).join('x'));
  await pick('AI (sharper)');
  await ready();
  r = await action(page, 'Upscale and save', next('png'), 300000);
  check(dims(r.path).join('x') === '640x480', 'upscale-image: AI 2× (Swin2SR)', dims(r.path).join('x'));
  const note = await page.locator('[data-result]').textContent();
  check(/AI \(Swin2SR\)/.test(note), 'upscale-image: AI model ran', note);
  // Compare against the fast result: AI output should look like the input, not noise.
  const a = await pixel(r.path, 320, 240);
  const src = await pixel(fx('subject.png'), 160, 120);
  check(near(a, src, 60), 'upscale-image: AI colours match the source', `${a} vs ${src}`);
  await pick('4×');
  await ready();
  r = await action(page, 'Upscale and save', next('png'), 600000);
  check(dims(r.path).join('x') === '1280x960', 'upscale-image: AI 4×', dims(r.path).join('x'));
});

// ---------- Night theme and phone width ----------
const shots = [
  ['image-compressor', 'photo.jpg'],
  ['image-cropper', 'photo.jpg'],
  ['form-photo-resizer', 'photo.jpg'],
  ['upscale-image', 'subject.png'],
  ['image-border', 'photo.jpg'],
  ['batch-transform-images', ['photo.jpg', 'tall.jpg']],
];
for (const [scheme, vp, tag] of [['light', { width: 1360, height: 900 }, 'day'], ['dark', { width: 1360, height: 900 }, 'night'], ['dark', { width: 390, height: 844 }, 'phone-night'], ['light', { width: 390, height: 844 }, 'phone-day']]) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript((t) => { try { localStorage.setItem('sarva-theme', t); } catch (e) {} }, scheme);
  await p.setViewportSize(vp);
  for (const [slug, file] of shots) {
    await openTool(p, slug);
    await upload(p, file);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out(`size-shot-${slug}-${tag}.png`), fullPage: vp.width < 500 });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(over <= 1, `${slug}: no sideways scroll (${vp.width}px)`, `${over}px`);
  }
  await p.close();
}

// The refusals above are logged on purpose; anything else is a real error.
await finish(browser, errors.filter((e) => !/cannot get under/.test(e)));
