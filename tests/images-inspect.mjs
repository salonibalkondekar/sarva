import { readFileSync } from 'node:fs';
import exifr from 'exifr';
import { start, openTool, upload, action, check, finish, out, fx } from './lib.mjs';

const { browser, page, errors } = await start();
let n = 0;
const save = (label, ext) => action(page, label, `insp-${(n += 1)}.${ext}`, 120000);
const shot = (name, full = false) => page.screenshot({ path: out(name), fullPage: full });
const night = () => page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
const day = () => page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
const dist = (a, b) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
const TEAL = '#0f766e';

// ---- Image metadata: camera, settings and GPS
await openTool(page, 'image-metadata');
await upload(page, 'gps.jpg');
await page.waitForSelector('[data-group]');
const summary = async (k) => ((await page.locator(`[data-summary="${k}"]`).textContent().catch(() => '')) || '').trim();
check((await summary('Camera')).includes('SarvaCam') && (await summary('Camera')).includes('Test Model X'), 'metadata shows camera', await summary('Camera'));
check(/18\.52/.test(await summary('Location')) && /73\.85/.test(await summary('Location')), 'metadata shows GPS location', await summary('Location'));
check(/[fƒ]\/2\.8/.test(await summary('Settings')) && /ISO 200/.test(await summary('Settings')), 'metadata shows settings', await summary('Settings'));
const osm = page.getByRole('link', { name: /OpenStreetMap \(leaves Sarva\)/ });
check((await osm.count()) === 1 && /openstreetmap\.org/.test(await osm.getAttribute('href')), 'map link is labelled as leaving Sarva');
check(await page.locator('[data-group="Location (GPS)"]').isVisible(), 'GPS group listed');
await page.getByLabel('Filter details').fill('ISO');
await page.waitForTimeout(150);
check((await page.locator('[data-group]').count()) === 1, 'filter narrows the list', await page.locator('[data-group]').count());
await page.getByLabel('Filter details').fill('');
let r = await action(page, 'Save as .json', `insp-${(n += 1)}.json`).catch(() => null);
if (!r) {
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as .json' }).click();
  const d = await dl;
  await d.saveAs(out(`insp-${n}.json`));
  r = { path: out(`insp-${n}.json`) };
}
const js = JSON.parse(readFileSync(r.path, 'utf8'));
check(JSON.stringify(js).includes('SarvaCam'), 'JSON export has the details');
await shot('insp-metadata-day.png');
await night();
await shot('insp-metadata-night.png');
await day();
await openTool(page, 'image-metadata');
await upload(page, 'clear.png');
await page.waitForTimeout(1500);
check(await page.locator('[data-empty]').isVisible().catch(() => false) || (await page.locator('[data-group="Location (GPS)"]').count()) === 0, 'PNG without EXIF shows no location');

// ---- Remove metadata: GPS and camera gone, orientation and pixels kept
await openTool(page, 'remove-image-metadata');
await upload(page, 'gps.jpg');
await page.waitForSelector('[data-item]');
await page.waitForTimeout(1200);
check(/location/i.test(await page.locator('[data-item]').first().textContent()), 'scan warns about location');
r = await save('Remove details', 'jpg');
const before = readFileSync(fx('gps.jpg'));
const after = readFileSync(r.path);
check(!after.includes('SarvaCam') && !after.includes('Test Model X') && !after.includes('2024:05:17'), 'camera and date bytes removed');
const m = (await exifr.parse(after, { tiff: true, exif: true, gps: true }).catch(() => null)) || {};
check(m.latitude === undefined && m.GPSLatitude === undefined, 'GPS removed', JSON.stringify(m));
check(m.Orientation === 'Rotate 90 CW' || m.Orientation === 6, 'orientation kept', String(m.Orientation));
const sos = (b) => b.subarray(b.indexOf(Buffer.from([0xff, 0xda])));
check(Buffer.compare(sos(before), sos(after)) === 0, 'image data untouched (lossless)');
check(await page.locator('[data-removed]').isVisible(), 'shows what was removed', await page.locator('[data-removed]').textContent().catch(() => ''));
// several files -> ZIP
await upload(page, ['photo.jpg', 'wide.png']);
await page.waitForTimeout(1500);
r = await save('Remove details', 'zip');
check(r.name === 'cleaned images.zip', 'many files saved as ZIP', r.name);
await shot('insp-remove-day.png');

// ---- Image dimensions: table and CSV
await openTool(page, 'image-dimensions');
await upload(page, ['photo.jpg', 'tall.jpg', 'clear.png', 'anim.gif']);
await page.waitForFunction(() => document.querySelectorAll('[data-dims]').length === 4);
const rowDims = await page.locator('[data-dims]').allTextContents();
check(rowDims[0].includes('800') && rowDims[0].includes('495'), 'dimensions row', rowDims.join(' | '));
check((await page.locator('[data-ratio]').nth(2).textContent()).trim() === '1:1', 'square ratio', await page.locator('[data-ratio]').nth(2).textContent());
r = await save('Save as CSV', 'csv');
const csv = readFileSync(r.path, 'utf8').trim().split('\n');
check(csv.length === 5 && csv[1].includes(',800,495,'), 'CSV has a row per image', csv[1]);
check(csv[4].includes(',60,40,') && csv[4].includes('3:2'), 'GIF row', csv[4]);
await page.getByLabel('cm', { exact: true }).check({ force: true });
await page.waitForTimeout(200);
check(/\d+\.\d/.test(await page.locator('[data-dims]').first().textContent()), 'sizes in cm', await page.locator('[data-dims]').first().textContent());
await shot('insp-dimensions-day.png');

// ---- Image compare
await openTool(page, 'image-compare');
await upload(page, ['photo.jpg', 'photo.jpg']);
await page.waitForSelector('[data-diff]');
check(Number(await page.locator('[data-diff]').getAttribute('data-diff')) === 0, 'same image: no pixels differ');
await page.getByRole('button', { name: 'Remove B' }).click();
await upload(page, 'wide.png');
await page.waitForSelector('[data-mismatch]');
await page.waitForTimeout(500);
const share = Number(await page.locator('[data-diff]').getAttribute('data-diff'));
check(share > 0.05, 'different images: share reported', share);
await page.getByLabel('Difference', { exact: true }).check({ force: true });
r = await save('Save difference', 'png');
const pb = readFileSync(r.path);
check(pb.readUInt32BE(16) === 800 && pb.readUInt32BE(20) === 495, 'difference image at A size');
await shot('insp-compare-diff-day.png');
await page.getByLabel('Slider', { exact: true }).check({ force: true });
await page.waitForTimeout(200);
await shot('insp-compare-slider-day.png');
await night();
await page.getByLabel('Side by side', { exact: true }).check({ force: true });
await page.waitForTimeout(200);
await shot('insp-compare-night.png');
await day();

// ---- Colour extractor: click the teal circle
await openTool(page, 'color-extractor');
await upload(page, 'clear.png');
const cv = page.getByLabel('Click to pick a colour');
await cv.waitFor();
await page.waitForTimeout(600);
const box = await cv.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(100);
await shot('insp-colour-hover-day.png');
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForSelector('[data-colour]');
const picked = await page.locator('[data-colour]').first().getAttribute('data-colour');
check(dist(picked, TEAL) < 12, 'picks the teal', picked);
await page.getByLabel('HSL', { exact: true }).check({ force: true });
check(/hsl\(/.test(await page.locator('[data-colour]').first().textContent()), 'shows as HSL');
r = await save('Save colours', 'txt');
check(readFileSync(r.path, 'utf8').startsWith(picked), 'colour list saved', readFileSync(r.path, 'utf8'));
await night();
await shot('insp-colour-night.png');
await day();

// ---- Palette from image
await openTool(page, 'palette-from-image');
await upload(page, 'clear.png');
await page.waitForSelector('[data-swatch]');
await page.waitForTimeout(300);
const sw = await page.locator('[data-swatch]').evaluateAll((els) => els.map((e) => ({ hex: e.getAttribute('data-swatch'), share: Number(e.getAttribute('data-share')) })));
check(sw.length >= 1 && sw.length <= 6, 'palette has colours', sw.length);
check(sw.length === 6 || await page.locator('[data-few]').isVisible(), 'says when there are fewer colours');
check(dist(sw[0].hex, TEAL) < 30 && sw[0].share > 0.5, 'main colour is the teal circle', JSON.stringify(sw[0]));
await openTool(page, 'palette-from-image');
await upload(page, 'photo.jpg');
await page.waitForSelector('[data-swatch]');
await page.waitForTimeout(300);
check((await page.locator('[data-swatch]').count()) === 6, 'six colours by default');
const total = (await page.locator('[data-swatch]').evaluateAll((els) => els.reduce((s, e) => s + Number(e.getAttribute('data-share')), 0)));
check(Math.abs(total - 1) < 0.01, 'shares add up to 100%', total);
check((await page.locator('[data-code]').textContent()).includes('--color-1: #'), 'CSS variables');
await page.getByLabel('Tailwind', { exact: true }).check({ force: true });
check((await page.locator('[data-code]').textContent()).includes("100: '#"), 'Tailwind snippet');
r = await save('Save swatch image', 'png');
const pal = readFileSync(r.path);
check(pal.readUInt32BE(16) === 720, 'swatch image width', pal.readUInt32BE(16));
await shot('insp-palette-day.png');
await night();
await shot('insp-palette-night.png');
await day();

// ---- Viewer: open several, navigate, zoom
await openTool(page, 'image-viewer');
await upload(page, ['photo.jpg', 'tall.tiff', 'logo.svg', 'photo.heic']);
await page.waitForSelector('[data-position]');
await page.waitForTimeout(1200);
check((await page.locator('[data-position]').textContent()).trim() === '1 / 4', 'viewer shows first of 4');
check((await page.locator('[data-dims]').textContent()).includes('800 × 495'), 'viewer shows size');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(800);
check((await page.locator('[data-position]').textContent()).trim() === '2 / 4', 'arrow key goes to next');
check((await page.locator('[data-info]').textContent()).includes('TIFF'), 'TIFF opens', await page.locator('[data-info]').textContent());
await page.getByRole('button', { name: '100%' }).click();
check((await page.locator('[data-zoom]').textContent()).trim() === '100%', 'actual size zoom');
await page.getByRole('button', { name: 'Zoom in' }).click();
check((await page.locator('[data-zoom]').textContent()).trim() === '125%', 'zoom in');
await page.getByRole('button', { name: 'Show photo.heic' }).click();
await page.waitForTimeout(2500);
check((await page.locator('[data-position]').textContent()).trim() === '4 / 4', 'thumbnail strip selects');
await page.getByRole('button', { name: 'Show photo.jpg' }).click();
await page.waitForTimeout(500);
const vb = await page.locator('canvas[role=img]').boundingBox();
await page.mouse.move(vb.x + vb.width * 0.1, vb.y + vb.height * 0.1);
await page.waitForTimeout(100);
check(/#[0-9a-f]{6}/.test(await page.locator('[data-pixel]').textContent()), 'pixel colour under pointer', await page.locator('[data-pixel]').textContent());
await shot('insp-viewer-day.png');
await night();
await shot('insp-viewer-night.png');
await day();

// ---- Phone width
await page.setViewportSize({ width: 390, height: 800 });
const phone = { 'image-viewer': ['photo.jpg', 'tall.jpg'], 'image-metadata': 'gps.jpg', 'remove-image-metadata': ['gps.jpg', 'photo.jpg'], 'image-dimensions': ['photo.jpg', 'tall.jpg'], 'image-compare': ['photo.jpg', 'wide.png'], 'color-extractor': 'photo.jpg', 'palette-from-image': 'photo.jpg' };
for (const [slug, files] of Object.entries(phone)) {
  await openTool(page, slug);
  await upload(page, files);
  await page.waitForTimeout(1500);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll at phone width`, w);
  if (slug === 'image-metadata' || slug === 'image-compare') await shot(`insp-${slug}-phone.png`, true);
}

await finish(browser, errors, 'inspect');
