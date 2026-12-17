import { readFileSync } from 'node:fs';
import { start, openTool, upload, action, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();
let n = 0;

/** Average colour of the preview canvas and of the saved file (via the result's Preview link). */
async function stats() {
  return page.evaluate(async () => {
    const avg = (c) => {
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let r = 0, gg = 0, b = 0, k = 0;
      for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; k += 1; }
      return [r / k, gg / k, b / k];
    };
    const prev = document.querySelector('canvas[data-preview]');
    const link = document.querySelector('[data-result] a[href^="blob:"]');
    let saved = null, size = null;
    if (link) {
      const bmp = await createImageBitmap(await (await fetch(link.href)).blob());
      const c = document.createElement('canvas');
      c.width = prev?.width || bmp.width; c.height = prev?.height || bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      saved = avg(c);
      size = [bmp.width, bmp.height];
    }
    return { prev: prev ? avg(prev) : null, saved, size };
  });
}

async function previewReady() {
  await page.waitForSelector('canvas[data-preview]');
  await page.waitForTimeout(700);
}

const ORIG = [null];
async function original() {
  // Average of the untouched photo for comparison.
  await openTool(page, 'gamma-correction');
  await upload(page, 'photo.jpg');
  await previewReady();
  ORIG[0] = (await stats()).prev;
}
await original();

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function run(slug, setup, opts = {}) {
  try {
    return await runOnce(slug, setup, opts);
  } catch (e) {
    console.log(`retrying ${slug}: ${String(e.message).split('\n')[0]}`);
    return runOnce(slug, setup, opts);
  }
}

async function runOnce(slug, setup, opts = {}) {
  await openTool(page, slug);
  await upload(page, opts.file ?? 'photo.jpg');
  await previewReady();
  if (setup) await setup();
  await page.waitForTimeout(500);
  await page.getByLabel('PNG', { exact: true }).check({ force: true });
  n += 1;
  const r = await action(page, opts.action ?? 'Save image', `filt-${n}.png`, 90000);
  const b = readFileSync(r.path);
  const st = await stats();
  const changed = dist(st.prev, ORIG[0]);
  const same = dist(st.prev, st.saved);
  check(b[1] === 0x50 && st.size[0] === 800, `${slug}: saved full-size PNG`, `${st.size}`);
  if (!opts.noChange) check(changed > (opts.minChange ?? 3), `${slug}: picture changed`, changed.toFixed(1));
  check(same < (opts.tolerance ?? 6), `${slug}: saved file matches preview`, same.toFixed(1));
  return st;
}

const slide = async (label, value) => page.getByLabel(label).fill(String(value));

await run('sepia-filter');
await run('duotone-effect', () => page.getByRole('button', { name: 'Ocean' }).click());
await run('posterize-image', () => slide('Colour levels', 2), { minChange: 1 });
await run('threshold-image', async () => { await page.getByLabel('Diffusion').check({ force: true }); });
await run('emboss-effect');
await run('edge-detection', () => page.getByLabel('Dark lines on white').check());
await run('photo-to-pencil-sketch');
await run('colorize-image');
await run('vignette-effect', () => slide('Strength', 100));
await run('film-grain', () => slide('Amount', 80), { minChange: 0, noChange: true, tolerance: 4 });
await run('blur-image', () => slide('Radius', 20), { noChange: true });
await run('blur-image', async () => { await page.getByLabel('Motion').check({ force: true }); await slide('Length', 30); }, { noChange: true });
await run('sharpen-image', () => slide('Amount', 200), { noChange: true });
await run('gamma-correction', () => slide('Gamma', 2.2));
await run('hue-shift', () => slide('Hue', 120));
await run('solarize-image', () => slide('Threshold', 60));
await run('halftone-generator', () => slide('Dot size', 8), { tolerance: 12 });
await page.getByLabel('CMYK').check({ force: true });
await page.waitForTimeout(800);
await page.screenshot({ path: out('filt-halftone.png'), caret: 'initial' });

// Blur really blurs: neighbouring pixels differ less
await openTool(page, 'blur-image');
await upload(page, 'photo.jpg');
await previewReady();
const rough = await page.evaluate(() => {
  const c = document.querySelector('canvas[data-preview]');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let s = 0; for (let i = 0; i < d.length - 4; i += 4) s += Math.abs(d[i] - d[i + 4]); return s / (d.length / 4);
});
check(rough < 6, 'blur smooths neighbouring pixels', rough.toFixed(2));

// Pixelate: whole, then area by dragging
await run('pixelate-image', () => slide('Block size', 20), { minChange: 0, noChange: true, tolerance: 4 });
const blocky = await page.evaluate(() => {
  const c = document.querySelector('canvas[data-preview]');
  const d = c.getContext('2d').getImageData(0, 0, 10, 1).data;
  return d[0] === d[16] && d[0] === d[32];
});
check(blocky, 'pixelate makes flat blocks');
await openTool(page, 'pixelate');
await upload(page, 'photo.jpg');
await previewReady();
await page.getByRole('radio', { name: 'An area' }).check({ force: true });
const box = await page.locator('canvas[data-preview]').boundingBox();
await page.mouse.move(box.x + 10, box.y + 10);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(600);
const area = await page.evaluate(() => {
  const c = document.querySelector('canvas[data-preview]');
  const g = c.getContext('2d');
  const inside = g.getImageData(20, 20, 1, 1).data[0] === g.getImageData(21, 20, 1, 1).data[0];
  return inside;
});
check(area, 'pixelate area: inside the dragged box is blocky');
await page.screenshot({ path: out('filt-pixelate-area.png'), caret: 'initial' });

// Galleries
await openTool(page, 'image-filters');
await upload(page, 'photo.jpg');
await previewReady();
await page.getByRole('radio', { name: 'Noir' }).click();
await page.waitForTimeout(800);
let st = await stats();
check(Math.abs(st.prev[0] - st.prev[1]) < 1.5 && Math.abs(st.prev[1] - st.prev[2]) < 1.5, 'Noir filter is grey', st.prev.map((v) => v.toFixed(0)).join(','));
await page.screenshot({ path: out('filt-gallery.png'), caret: 'initial' });
await page.getByLabel('PNG', { exact: true }).check({ force: true });
let r = await action(page, 'Save image', 'filt-noir.png');
check(r.name === 'photo (noir).png', 'filter file name', r.name);
st = await stats();
check(dist(st.prev, st.saved) < 6, 'filter saved matches preview');

await openTool(page, 'image-effects');
await upload(page, 'photo.jpg');
await previewReady();
for (const name of ['Comic dots', 'Pixel', 'RGB split', 'Thermal']) {
  await page.getByRole('radio', { name }).click();
  await page.waitForTimeout(500);
}
st = await stats();
check(dist(st.prev, ORIG[0]) > 5, 'effect (Thermal) changes the picture');
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('filt-effects-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

// Colour blindness: 5 views; saved file is the chosen one
await openTool(page, 'image-color-blindness');
await upload(page, 'photo.jpg');
await page.waitForSelector('canvas[data-vision="tritanopia"]');
await page.waitForTimeout(800);
check((await page.locator('canvas[data-vision]').count()) === 5, 'five vision views');
await page.getByRole('button', { name: /Tritanopia/ }).click();
await page.getByLabel('PNG', { exact: true }).check({ force: true });
r = await action(page, 'Save image', 'filt-trit.png');
check(r.name === 'photo (tritanopia).png', 'saves the chosen view', r.name);
await page.screenshot({ path: out('filt-vision.png'), caret: 'initial' });

// Transparency kept
await openTool(page, 'sepia-filter');
await upload(page, 'clear.png');
await previewReady();
const alpha = await page.evaluate(() => document.querySelector('canvas[data-preview]').getContext('2d').getImageData(1, 1, 1, 1).data[3]);
check(alpha === 0, 'see-through corners stay see-through', alpha);

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
check((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scroll on a phone');

await finish(browser, errors);
