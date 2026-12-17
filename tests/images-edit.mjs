import { readFileSync } from 'node:fs';
import { start, openTool, upload, action, check, finish, out, fx } from './lib.mjs';

const { browser, page, errors } = await start();
let n = 0;
const save = (label, ext) => action(page, label, `edit-${(n += 1)}.${ext}`, 120000);

/** Reads pixels (fractions of width/height) and size of a saved image, decoded by the browser. */
async function pixels(path, points) {
  const b64 = readFileSync(path).toString('base64');
  return page.evaluate(async ({ b64, points }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes]));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const px = points.map(([fx, fy]) => Array.from(g.getImageData(Math.min(bmp.width - 1, Math.floor(fx * bmp.width)), Math.min(bmp.height - 1, Math.floor(fy * bmp.height)), 1, 1).data));
    return { w: bmp.width, h: bmp.height, px };
  }, { b64, points });
}
const ready = async () => {
  await page.waitForSelector('canvas[data-preview]');
  await page.waitForTimeout(500);
};
const shot = (name) => page.screenshot({ path: out(name), caret: 'initial' });

// ---- Remove white background
await openTool(page, 'remove-white-background');
await upload(page, 'product-white.png');
await ready();
let r = await save('Save image', 'png');
let p = await pixels(r.path, [[0.02, 0.02], [0.5, 0.3], [0.5, 0.5]]);
check(p.px[0][3] === 0, 'white corner becomes see-through', p.px[0].join(','));
check(p.px[1][3] === 255 && p.px[1][2] > 150, 'blue product kept', p.px[1].join(','));
check(p.px[2][3] === 255, 'white inside the product kept (edges only)', p.px[2].join(','));
await page.getByLabel('Only white touching the edges').uncheck();
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.px[0][3] === 0, 'inside white removed when edges-only is off', p.px[0].join(','));

// ---- Signature extractor
await openTool(page, 'signature-extractor');
await upload(page, 'signature.png');
await ready();
await page.getByLabel('Blue', { exact: true }).check({ force: true });
r = await save('Save signature', 'png');
p = await pixels(r.path, [[0.01, 0.01]]);
check(p.w < 300 && p.h < 120, 'cropped to the signature', `${p.w}x${p.h}`);
check(p.px[0][3] === 0, 'paper becomes see-through', p.px[0].join(','));
const sig = await page.evaluate(async (b64) => {
  const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let ink = 0, blue = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { ink += 1; if (d[i + 2] > d[i] + 60) blue += 1; }
  return { ink, blue };
}, readFileSync(r.path).toString('base64'));
check(sig.ink > 200 && sig.blue / sig.ink > 0.95, 'ink kept and recoloured blue', JSON.stringify(sig));
await shot('edit-signature.png');

// ---- Green screen
await openTool(page, 'green-screen-remover');
await upload(page, 'greenscreen.png');
await ready();
check((await page.locator('[data-key]').getAttribute('data-key')).match(/^#0[0-9a-f]b[0-9a-f]/) !== null, 'green found automatically', await page.locator('[data-key]').getAttribute('data-key'));
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.05, 0.05], [0.5, 0.5]]);
check(p.px[0][3] === 0, 'green becomes see-through', p.px[0].join(','));
check(p.px[1][3] === 255 && p.px[1][0] > 150, 'subject kept', p.px[1].join(','));
// pick a colour by clicking the red subject: then red goes and green stays
const box = await page.locator('canvas[data-preview]').boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(400);
check((await page.getByText('Picked colour').count()) === 1, 'clicking picks a colour');
await page.getByRole('button', { name: 'Auto' }).click();
await page.getByLabel('Colour', { exact: true }).check({ force: true });
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.05, 0.05]]);
check(p.px[0][0] > 250 && p.px[0][3] === 255, 'new white background', p.px[0].join(','));
await shot('edit-greenscreen.png');

// ---- AI remove background
await openTool(page, 'remove-background');
await upload(page, 'subject.png');
await page.waitForFunction(() => !document.querySelector('[role=status]')?.textContent?.match(/Loading|Finding|Opening/), null, { timeout: 120000 });
await page.waitForTimeout(500);
check((await page.locator('[role=alert]').count()) === 0, 'AI model ran', (await page.locator('[role=alert]').allInnerTexts()).join(' '));
await shot('edit-removebg.png');
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.03, 0.05], [0.5, 0.55]]);
check(p.px[0][3] < 40, 'AI: background see-through', p.px[0].join(','));
check(p.px[1][3] > 200, 'AI: subject kept', p.px[1].join(','));
check(p.w === 320 && p.h === 240, 'AI: full size kept', `${p.w}x${p.h}`);
// erase brush over the subject centre
await page.getByLabel('Erase').check({ force: true });
const b2 = await page.locator('canvas[data-preview]').boundingBox();
await page.mouse.move(b2.x + b2.width * 0.5, b2.y + b2.height * 0.55);
await page.mouse.down();
await page.mouse.move(b2.x + b2.width * 0.52, b2.y + b2.height * 0.55);
await page.mouse.up();
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.5, 0.55]]);
check(p.px[0][3] < 30, 'AI: erase brush works', p.px[0].join(','));

await page.click('[data-theme-set="dark"]');
await shot('edit-removebg-night.png');
await page.click('[data-theme-set="light"]');

// ---- Helpers for the edit tools
/** Decodes a saved image and counts near-white / near-black pixels in a 4×4 grid (rows top→bottom). */
async function grid(path) {
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const white = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    const dark = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let y = 0; y < c.height; y += 1) for (let x = 0; x < c.width; x += 1) {
      const i = (y * c.width + x) * 4;
      const r = Math.floor((y / c.height) * 4), q = Math.floor((x / c.width) * 4);
      if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) white[r][q] += 1;
      if (d[i] < 40 && d[i + 1] < 40 && d[i + 2] < 40) dark[r][q] += 1;
    }
    const sum = (m) => m.flat().reduce((a, b) => a + b, 0);
    return { w: c.width, h: c.height, white, dark, whiteAll: sum(white), darkAll: sum(dark) };
  }, readFileSync(path).toString('base64'));
}
const rowSum = (m, r) => m[r].reduce((a, b) => a + b, 0);
const previewBox = () => page.locator('canvas[data-preview]').boundingBox();
async function dragOn(x0, y0, x1, y1) {
  const b = await previewBox();
  await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * ((x0 + x1) / 2), b.y + b.height * ((y0 + y1) / 2), { steps: 4 });
  await page.mouse.move(b.x + b.width * x1, b.y + b.height * y1, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
async function noSideScroll(label) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 391, `${label}: no sideways scroll on a phone`, `scrollWidth ${sw}`);
  await shot(`edit-${label}-phone.png`);
  await page.setViewportSize({ width: 1360, height: 900 });
}
async function night(label) {
  await page.click('[data-theme-set="dark"]');
  await page.waitForTimeout(200);
  await shot(`edit-${label}-night.png`);
  await page.click('[data-theme-set="light"]');
}

// ---- Image redact
await openTool(page, 'image-redact');
await upload(page, 'pattern.png');
await ready();
await dragOn(0.05, 0.1, 0.4, 0.9);
check((await page.getByText('1 area').count()) === 1, 'redact: drawing adds an area');
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.2, 0.5], [0.2 + 1 / 300, 0.5], [0.47, 0.5], [0.47 + 1 / 300, 0.5]]);
check(p.px.slice(0, 2).every((q) => q[0] > 90 && q[0] < 170), 'redact: checker detail blurred away', JSON.stringify(p.px.slice(0, 2)));
check(Math.abs(p.px[2][0] - p.px[3][0]) > 200, 'redact: outside the area untouched', JSON.stringify(p.px.slice(2)));
await page.getByLabel('Pixelate').check({ force: true });
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.2, 0.5], [0.2 + 1 / 300, 0.5]]);
check(p.px[0][0] === p.px[1][0] && p.px[0][0] > 90 && p.px[0][0] < 170, 'redact: pixelate makes flat blocks', JSON.stringify(p.px));
await page.getByLabel('Solid box').check({ force: true });
await dragOn(0.6, 0.2, 0.9, 0.5);
check((await page.getByText('2 areas').count()) === 1, 'redact: second area');
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.2, 0.5], [0.75, 0.35], [0.75, 0.8]]);
check(p.px[0].slice(0, 3).join() === '0,0,0' && p.px[1].slice(0, 3).join() === '0,0,0', 'redact: solid black boxes', JSON.stringify(p.px));
check(p.px[2][0] === 128, 'redact: grey outside kept', p.px[2].join(','));
// move the first area by dragging it
const area = page.locator('[data-region="0"]');
const ab = await area.boundingBox();
await page.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2);
await page.mouse.down();
await page.mouse.move(ab.x + ab.width / 2 + 20, ab.y + ab.height / 2, { steps: 5 });
await page.mouse.up();
const ab2 = await area.boundingBox();
check(ab2.x > ab.x + 10, 'redact: area can be dragged', `${ab.x} → ${ab2.x}`);
await page.waitForTimeout(500);
await shot('edit-redact.png');
await night('redact');
await noSideScroll('redact');

// ---- Add text to image
await openTool(page, 'add-text-to-image');
await upload(page, 'grey.png');
await ready();
await page.waitForTimeout(400);
r = await save('Save image', 'png');
let gr = await grid(r.path);
check(gr.whiteAll > 300 && gr.darkAll > 100, 'text: white text with dark outline drawn', `white ${gr.whiteAll} dark ${gr.darkAll}`);
check(rowSum(gr.white, 0) === 0 && rowSum(gr.white, 1) + rowSum(gr.white, 2) > 300, 'text: in the middle at first', JSON.stringify(gr.white));
// drag the box up
const tb = await page.locator('[data-box]').first().boundingBox();
const pb = await previewBox();
await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
await page.mouse.down();
await page.mouse.move(tb.x + tb.width / 2, pb.y + pb.height * 0.12, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(300);
r = await save('Save image', 'png');
gr = await grid(r.path);
check(rowSum(gr.white, 0) > 200 && rowSum(gr.white, 2) === 0, 'text: dragged to the top', JSON.stringify(gr.white));
await page.getByRole('button', { name: '+ Add text' }).click();
await page.locator('aside[aria-label=Options] textarea').fill('Second line here');
await page.getByLabel('Box behind text').check();
await page.waitForTimeout(300);
r = await save('Save image', 'png');
const gr2 = await grid(r.path);
check(gr2.whiteAll > gr.whiteAll + 200, 'text: second box added', `${gr.whiteAll} → ${gr2.whiteAll}`);
check(await page.locator('[data-box]').count() === 2, 'text: two draggable boxes');
await shot('edit-addtext.png');
await night('addtext');
await noSideScroll('addtext');

// ---- Meme generator
await openTool(page, 'meme-generator');
await upload(page, 'grey.png');
await ready();
await page.waitForTimeout(400);
r = await save('Save meme', 'jpg');
check(r.name.endsWith('(meme).jpg'), 'meme: saved as JPG', r.name);
gr = await grid(r.path);
check(rowSum(gr.white, 0) > 300 && rowSum(gr.white, 3) > 300, 'meme: top and bottom text', JSON.stringify(gr.white));
check(rowSum(gr.white, 1) + rowSum(gr.white, 2) < 50, 'meme: middle left clear', JSON.stringify(gr.white));
await page.locator('aside[aria-label=Options] textarea').first().fill('when the tests finally pass after a very long day of fixing everything');
await page.waitForTimeout(400);
r = await save('Save meme', 'jpg');
gr = await grid(r.path);
check(rowSum(gr.white, 2) < 50 && rowSum(gr.white, 0) > 300, 'meme: long text shrinks to fit at the top', JSON.stringify(gr.white));
await shot('edit-meme.png');
await night('meme');
await noSideScroll('meme');

// ---- Add caption
await openTool(page, 'add-caption-to-image');
await upload(page, 'grey.png');
await ready();
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.01, 0.99], [0.5, 0.2]]);
check(p.w === 300 && p.h > 215, 'caption: bar adds height below', `${p.w}x${p.h}`);
check(p.px[0][0] > 250 && p.px[1][0] === 120, 'caption: white bar under the picture', JSON.stringify(p.px));
gr = await grid(r.path);
check(rowSum(gr.dark, 3) > 50, 'caption: dark text in the bar', JSON.stringify(gr.dark));
await page.locator('aside[aria-label=Options] textarea').fill('A much longer caption that will surely need to wrap onto a second and maybe third line of text');
await page.waitForTimeout(300);
const r2 = await save('Save image', 'png');
const p2 = await pixels(r2.path, [[0.5, 0.5]]);
check(p2.h > p.h + 10, 'caption: long text wraps to more lines', `${p.h} → ${p2.h}`);
await page.getByLabel('Bar above').check({ force: true });
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.01, 0.01], [0.5, 0.95]]);
check(p.px[0][0] > 250 && p.px[1][0] === 120, 'caption: bar above', JSON.stringify(p.px));
await page.getByLabel('On, bottom').check({ force: true });
r = await save('Save image', 'png');
p = await pixels(r.path, [[0.5, 0.1]]);
check(p.h === 200, 'caption: overlay keeps the size', `${p.w}x${p.h}`);
await shot('edit-caption.png');
await night('caption');
await noSideScroll('caption');

// ---- Watermark
await openTool(page, 'image-watermark');
await upload(page, 'grey.png');
await page.waitForSelector('[data-item] canvas');
await page.getByLabel('Opacity').fill('100');
r = await save('Watermark', 'png');
check(r.name === 'grey (watermarked).png', 'watermark: keeps PNG', r.name);
gr = await grid(r.path);
check(gr.white[3][3] + gr.white[3][2] > 100 && gr.white[0][0] === 0, 'watermark: text in the bottom right', JSON.stringify(gr.white));
await page.getByLabel('Tiled').check({ force: true });
r = await save('Watermark', 'png');
gr = await grid(r.path);
check([0, 1, 2, 3].every((k) => rowSum(gr.white, k) > 20), 'watermark: tiled over the whole picture', JSON.stringify(gr.white));
await page.getByLabel('Logo', { exact: true }).check({ force: true });
await page.locator('[data-logo]').setInputFiles(fx('subject.png'));
await page.getByLabel('One', { exact: true }).check({ force: true });
await page.getByLabel('Centre', { exact: true }).check({ force: true });
await page.waitForTimeout(300);
r = await save('Watermark', 'png');
p = await pixels(r.path, [[0.5, 0.54], [0.05, 0.05]]);
check(p.px[0][0] > 180 && p.px[0][2] < 90, 'watermark: logo in the centre', JSON.stringify(p.px));
check(p.px[1][0] === 120, 'watermark: corners untouched', p.px[1].join(','));
await page.locator('section input[type=file]').first().setInputFiles(fx('photo.jpg'));
await page.waitForFunction(() => document.querySelectorAll('[data-item] canvas').length === 2);
r = await action(page, 'Watermark', 'edit-watermark.zip', 120000);
const { execSync } = await import('node:child_process');
const list = execSync(`unzip -l "${r.path}"`).toString();
check(list.includes('photo (watermarked).jpg') && list.includes('grey (watermarked).png'), 'watermark: many images, each keeps its format', list.split('\n').filter((l) => l.includes('watermarked')).join(' | '));
await shot('edit-watermark.png');
await night('watermark');
await noSideScroll('watermark');

// ---- Photo editor
await openTool(page, 'photo-editor');
await upload(page, 'grey.png');
await ready();
await page.getByLabel('Brightness').fill('60');
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.px[0][0] > 140, 'photo: brightness up', p.px[0].join(','));
await page.getByLabel('Brightness').fill('0');
await page.getByLabel('Warmth').fill('80');
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.px[0][0] > p.px[0][2] + 30, 'photo: warmth makes it warmer', p.px[0].join(','));
await page.getByLabel('Warmth').fill('0');
await page.getByLabel('Vignette').fill('100');
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5], [0.01, 0.01]]);
check(p.px[1][0] < p.px[0][0] - 40, 'photo: vignette darkens corners', JSON.stringify(p.px));
await page.getByLabel('Vignette').fill('0');
await page.getByLabel('Filters').check({ force: true });
await page.getByLabel('Sepia').check({ force: true });
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.px[0][0] > p.px[0][2] + 20, 'photo: sepia filter', p.px[0].join(','));
await page.getByLabel('Crop', { exact: true }).check({ force: true });
await page.getByLabel('1:1').check({ force: true });
await page.waitForTimeout(300);
check(await page.locator('[data-crop]').count() === 1, 'photo: crop box shown');
await shot('edit-photo-crop.png');
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.w === 200 && p.h === 200, 'photo: square crop', `${p.w}x${p.h}`);
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Rotate right' }).click();
await page.waitForTimeout(500);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.w === 200 && p.h === 300, 'photo: rotate right', `${p.w}x${p.h}`);
await page.getByRole('button', { name: 'Undo' }).click();
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.w === 200 && p.h === 200, 'photo: undo brings back the crop', `${p.w}x${p.h}`);
await page.getByRole('button', { name: 'Reset all' }).click();
await page.waitForTimeout(300);
r = await save('Save photo', 'png');
p = await pixels(r.path, [[0.5, 0.5]]);
check(p.w === 300 && p.h === 200 && Math.abs(p.px[0][0] - 120) < 4, 'photo: reset all', `${p.w}x${p.h} ${p.px[0].join(',')}`);
await page.getByLabel('Adjust').check({ force: true });
await shot('edit-photo.png');
await night('photo');
await noSideScroll('photo');

await finish(browser, errors);
