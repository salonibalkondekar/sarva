import { readFileSync, statSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { start, openTool, upload, action, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();
let n = 0;
const save = (label, ext) => action(page, label, `social-${(n += 1)}.${ext}`, 120000);
const group = (name) => page.getByRole('group', { name, exact: true });
const pick = (g, label) => group(g).getByText(label, { exact: true }).click();

/** Size and pixels (fractions of width/height) of a saved image, decoded by the browser. */
async function pixels(bytes, points = []) {
  const b64 = Buffer.from(bytes).toString('base64');
  return page.evaluate(
    async ({ b64, points }) => {
      const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([raw]));
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const px = points.map(([fx, fy]) => Array.from(g.getImageData(Math.min(bmp.width - 1, Math.floor(fx * bmp.width)), Math.min(bmp.height - 1, Math.floor(fy * bmp.height)), 1, 1).data));
      return { w: bmp.width, h: bmp.height, px };
    },
    { b64, points },
  );
}
const file = (p, pts) => pixels(readFileSync(p), pts);
const near = (a, b, t = 40) => a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= t);
const previewHash = () =>
  page.evaluate(() => {
    const c = document.querySelector('canvas[data-preview]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0;
    return `${c.width}x${c.height}:${h}`;
  });
const ready = async () => {
  await page.waitForSelector('canvas[data-preview]');
  await page.waitForTimeout(500);
};
const noWrap = async (g) => {
  const hs = await group(g).locator('label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  return Math.max(...hs) < 44;
};

// ---- Social image resizer: one page per platform
const SLUGS = {
  'social-image-resizer': ['ig-square', '1080×1080'],
  'instagram-post-image': ['ig-square', '1080×1080'],
  'instagram-story-image': ['ig-story', '1080×1920'],
  'x-post-image': ['x-post', '1600×900'],
  'x-header-image': ['x-header', '1500×500'],
  'linkedin-post-image': ['li-post', '1200×627'],
  'linkedin-banner-image': ['li-banner', '1584×396'],
  'youtube-thumbnail-image': ['yt-thumb', '1280×720'],
  'youtube-banner-image': ['yt-banner', '2560×1440'],
};
for (const [slug, [id, size]] of Object.entries(SLUGS)) {
  await openTool(page, slug);
  await upload(page, 'photo.jpg');
  await ready();
  const on = await page.locator(`[data-preset="${id}"]`).getAttribute('aria-pressed');
  const cap = await page.locator('[data-size]').innerText();
  check(on === 'true' && cap.includes(size), `${slug}: starts on ${size}`, `${on} ${cap}`);
}

await openTool(page, 'instagram-story-image');
await upload(page, 'photo.jpg');
await ready();
check((await page.locator('[data-presets] [data-preset]').count()) <= 4, 'platform page shows only its own sizes first');
await page.getByRole('button', { name: 'Other platforms' }).click();
check((await page.locator('[data-presets] [data-preset]').count()) >= 15, 'Other platforms shows every size');
check((await page.locator('[data-guides]').count()) === 1, 'story shows the parts the app covers');
await page.getByLabel('Show what the app covers').uncheck();
check((await page.locator('[data-guides]').count()) === 0, 'covered parts can be hidden');
await page.getByLabel('Show what the app covers').check();
let r = await save('Save image', 'jpg');
let p = await file(r.path);
check(p.w === 1080 && p.h === 1920 && r.name.endsWith('.jpg'), 'story crop saved at 1080×1920 JPG', `${p.w}x${p.h} ${r.name}`);

// A wide picture fitted into a tall story: coloured edges
await page.getByRole('button', { name: 'Change image' }).click();
await upload(page, 'wide.png');
await ready();
await pick('Fit', 'Colour edges');
await page.getByLabel('Edge colour code').fill('#ff0000');
await page.waitForTimeout(300);
r = await save('Save image', 'jpg');
p = await file(r.path, [[0.5, 0.02], [0.5, 0.5]]);
check(p.w === 1080 && p.h === 1920 && near(p.px[0], [255, 0, 0]), 'colour edges fill the gap with the chosen colour', p.px[0].join(','));
check(!near(p.px[1], [255, 0, 0]), 'the picture itself stays in the middle', p.px[1].join(','));
await pick('Fit', 'Blur edges');
await page.waitForTimeout(300);
r = await save('Save image', 'jpg');
p = await file(r.path, [[0.5, 0.02]]);
check(!near(p.px[0], [255, 0, 0], 20), 'blur edges use the picture, not a flat colour', p.px[0].join(','));
check(await page.getByLabel('Space around').isVisible(), 'space around shows when fitting');

// PNG and several sizes in one ZIP
if (await page.getByRole('button', { name: 'Other platforms' }).count()) await page.getByRole('button', { name: 'Other platforms' }).click();
await page.locator('[data-preset="x-post"]').click();
await pick('Fit', 'Crop');
await pick('Save as', 'PNG');
r = await save('Save image', 'png');
p = await file(r.path);
check(p.w === 1600 && p.h === 900 && r.name.endsWith('.png'), 'X post saved as 1600×900 PNG', `${p.w}x${p.h} ${r.name}`);
check((await page.locator('[data-also]').count()) === 0, 'extra sizes stay hidden until asked');
await page.getByLabel('Make other sizes too').check();
await page.locator('[data-also]').getByRole('button', { name: 'LinkedIn profile banner' }).click();
await page.locator('[data-also]').getByRole('button', { name: 'Instagram story or reel' }).click();
const zip = page.waitForEvent('download', { timeout: 120000 });
await page.getByRole('button', { name: 'Save 3 sizes as a ZIP' }).click();
const zd = await zip;
await zd.saveAs(out('social-sizes.zip'));
const entries = Object.entries(unzipSync(readFileSync(out('social-sizes.zip'))));
const dims = [];
for (const [, bytes] of entries) {
  const q = await pixels(bytes);
  dims.push(`${q.w}x${q.h}`);
}
check(entries.length === 3 && dims.sort().join(' ') === '1080x1920 1584x396 1600x900', 'ZIP holds the three sizes', dims.join(' '));
check(entries.every(([name]) => name.endsWith('.png')), 'ZIP files use the chosen format', entries.map(([k]) => k).join(', '));

// YouTube thumbnail keeps under its 2 MB limit
await openTool(page, 'youtube-thumbnail-image');
await upload(page, 'photo.jpg');
await ready();
r = await save('Save image', 'jpg');
p = await file(r.path);
check(p.w === 1280 && p.h === 720 && statSync(r.path).size < 2 * 1024 * 1024, 'thumbnail 1280×720 under 2 MB', `${statSync(r.path).size}`);
check(await noWrap('Fit'), 'fit labels stay on one line');

// ---- Social image maker
await page.goto('http://127.0.0.1:4321/sarva/');
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:')).forEach((k) => localStorage.removeItem(k)));
await openTool(page, 'social-image-maker');
await ready();
let h0 = await previewHash();
check(h0.startsWith('1080x1080') || h0.split('x')[0] === h0.split(':')[0].split('x')[1], 'maker preview starts square', h0);
await page.getByLabel('Headline').fill('Summer sale this weekend');
await page.waitForTimeout(400);
let h1 = await previewHash();
check(h1 !== h0, 'typing a headline redraws the preview');
r = await save('Save JPG', 'jpg');
p = await file(r.path, [[0.02, 0.02]]);
check(p.w === 1080 && p.h === 1080 && r.name.startsWith('Summer sale'), 'maker saves 1080×1080 named after the headline', `${p.w}x${p.h} ${r.name}`);
check(near(p.px[0], [15, 118, 110], 30), 'teal theme corner colour', p.px[0].join(','));
await page.getByRole('button', { name: 'Theme Lemon' }).click();
await page.locator('[data-preset="x-post"]').click();
await page.waitForTimeout(400);
r = await save('Save JPG', 'jpg');
p = await file(r.path, [[0.02, 0.02]]);
check(p.w === 1600 && p.h === 900, 'changing size to X post gives 1600×900', `${p.w}x${p.h}`);
check(near(p.px[0], [253, 224, 71], 25), 'Lemon theme applied', p.px[0].join(','));
for (const lay of ['Left', 'Quote', 'Split']) {
  await pick('Layout', lay);
  await page.waitForTimeout(300);
  const h = await previewHash();
  check(h !== h1, `${lay} layout draws`, h);
  h1 = h;
}
check(await noWrap('Layout'), 'layout labels stay on one line');
check(await page.getByText('Add photo', { exact: true }).isVisible(), 'split layout asks for a photo');
await page.locator('input[type=file][aria-label=Photo]').setInputFiles(out('social-1.jpg'));
await page.waitForTimeout(600);
check((await previewHash()) !== h1, 'adding a photo redraws');
await pick('Save as', 'PNG');
await page.waitForTimeout(200);
r = await save('Save PNG', 'png');
check(r.name.endsWith('1600x900.png'), 'PNG chosen saves PNG', r.name);
const box = await page.locator('canvas[data-preview]').boundingBox();
check(box.y + box.height <= 900, 'preview fits on one screen', `${Math.round(box.y + box.height)}`);
await page.reload();
await ready();
check((await page.getByLabel('Headline').inputValue()) === 'Summer sale this weekend', 'design is kept after reload');
await page.getByRole('button', { name: 'Reset' }).click();
check((await page.getByLabel('Headline').inputValue()) !== 'Summer sale this weekend', 'Reset clears the design');

// ---- OG image maker
await openTool(page, 'og-image-maker');
await ready();
check((await page.locator('[data-presets]').count()) === 0, 'OG has one fixed size');
await page.getByLabel('Page title').fill('Ten tips for faster builds');
await page.getByLabel('Site name or address').fill('sarva.dev');
await page.waitForTimeout(500);
const card = await page.locator('[data-link-card]').innerText();
check(card.includes('Ten tips for faster builds') && card.toLowerCase().includes('sarva.dev'), 'link preview shows title and site', card.replace(/\n/g, ' | '));
r = await save('Save PNG', 'png');
p = await file(r.path);
check(p.w === 1200 && p.h === 630 && r.name.endsWith('.png'), 'OG saved at 1200×630 PNG', `${p.w}x${p.h} ${r.name}`);

// ---- Profile picture maker
await openTool(page, 'profile-picture-maker');
await upload(page, 'photo.jpg');
await ready();
check((await page.locator('[data-small-sizes] canvas').count()) === 3, 'shows the picture at small app sizes');
r = await save('Save picture', 'png');
p = await file(r.path, [[0.02, 0.02], [0.5, 0.5]]);
check(p.w === 800 && p.h === 800, 'default 800×800', `${p.w}x${p.h}`);
check(p.px[0][3] === 0 && p.px[1][3] === 255, 'round: corners see-through, middle solid', `${p.px[0]} / ${p.px[1]}`);
await pick('Size', '400');
await pick('Shape', 'Square');
await page.waitForTimeout(300);
r = await save('Save picture', 'png');
p = await file(r.path, [[0.02, 0.02]]);
check(p.w === 400 && p.px[0][3] === 255, 'square 400 keeps its corners', `${p.w} ${p.px[0]}`);
check(!(await page.getByLabel('Words round the edge').count()), 'edge words only for circles');
await pick('Shape', 'Circle');
await pick('Ring', 'Colour');
await page.getByLabel('Ring colour code').fill('#ff0000');
await page.waitForTimeout(300);
r = await save('Save picture', 'png');
p = await file(r.path, [[0.5, 0.008], [0.5, 0.5]]);
check(near(p.px[0], [255, 0, 0]) && p.px[0][3] > 200, 'ring drawn round the edge', p.px[0].join(','));
await page.getByLabel('Words round the edge').fill('Hiring');
await page.getByLabel('Band colour code').fill('#0000ff');
await page.waitForTimeout(300);
r = await save('Save picture', 'png');
p = await file(r.path, [[0.5, 0.955]]);
check(near(p.px[0], [0, 0, 255], 90) || near(p.px[0], [255, 255, 255], 60), 'words band at the bottom', p.px[0].join(','));
await pick('Save as', 'JPG');
await page.waitForTimeout(200);
r = await save('Save picture', 'jpg');
p = await file(r.path, [[0.01, 0.01]]);
check(r.name.endsWith('.jpg') && near(p.px[0], [255, 255, 255], 10), 'JPG fills the corners white', `${r.name} ${p.px[0]}`);

// AI background swap (runs the model on this device)
await openTool(page, 'profile-picture-maker');
await upload(page, 'subject.png');
await ready();
await pick('Background', 'Colour');
await page.getByLabel('Colour code').fill('#00ff00');
await page.waitForFunction(() => !document.querySelector('[data-status]'), null, { timeout: 120000 });
await page.waitForTimeout(500);
r = await save('Save picture', 'png');
p = await file(r.path, [[0.2, 0.2], [0.5, 0.5]]);
check(near(p.px[0], [0, 255, 0], 60), 'background replaced with the colour', p.px[0].join(','));
check(!near(p.px[1], [0, 255, 0], 80), 'the subject stays', p.px[1].join(','));
check(await noWrap('Background'), 'background labels stay on one line');

await finish(browser, errors);
