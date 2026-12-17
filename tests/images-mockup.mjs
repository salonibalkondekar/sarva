import { readFileSync } from 'node:fs';
import { start, openTool, upload, action, check, finish, out } from './lib.mjs';

/** Width and height from a PNG header. */
const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const pngAlpha = (b) => b[25] === 6 || b[25] === 4;

const { browser, page, errors } = await start();
let n = 0;
const save = async () => {
  n += 1;
  const r = await action(page, 'Save image', `mock-${n}.png`);
  return { ...r, buf: readFileSync(r.path) };
};
const ready = async () => {
  await page.waitForSelector('canvas[data-preview]');
  await page.waitForTimeout(300);
};

// Screenshot Studio: default gradient, 2x export
await openTool(page, 'screenshot-studio');
await upload(page, 'photo.jpg');
await ready();
let r = await save();
let [w, h] = pngSize(r.buf);
check(r.name === 'photo (styled).png' && w > 1600 && w < 2200, 'studio exports at 2×', `${r.name} ${w}x${h}`);
await page.getByLabel('1:1', { exact: true }).check({ force: true });
await page.getByLabel('Browser', { exact: true }).check({ force: true });
await ready();
await page.screenshot({ path: out('mock-studio.png'), caret: 'initial' });
r = await save();
[w, h] = pngSize(r.buf);
check(Math.abs(w - h) <= 1, 'square shape gives a square image', `${w}x${h}`);
await page.getByLabel('None', { exact: true }).first().check({ force: true });
await page.getByLabel('Auto', { exact: true }).check({ force: true });
await page.locator('fieldset', { hasText: 'Background' }).getByLabel('None', { exact: true }).check({ force: true });
await page.getByLabel(/^1× ·/).check({ force: true });
r = await save();
[w] = pngSize(r.buf);
check(pngAlpha(r.buf) && w < 1100, 'no background keeps transparency, 1× size', `${w} alpha=${pngAlpha(r.buf)}`);

// Browser mockup with custom URL and tab
await openTool(page, 'browser-mockup');
await upload(page, 'photo.jpg');
await ready();
await page.getByLabel('Address').fill('sarva.example/hello');
await page.getByLabel('Show a tab').check();
await page.getByLabel('Dark', { exact: true }).check({ force: true });
await ready();
await page.screenshot({ path: out('mock-browser.png'), caret: 'initial' });
r = await save();
[w, h] = pngSize(r.buf);
check(r.name === 'photo (browser).png' && h > 495 * 2, 'browser frame adds a bar', `${w}x${h}`);

// Window frames
for (const [slug, title] of [['macos-window-frame', ''], ['windows-window-frame', 'Report']]) {
  await openTool(page, slug);
  await upload(page, 'photo.jpg');
  await ready();
  if (title) await page.getByLabel('Window title').fill(title);
  r = await save();
  [w, h] = pngSize(r.buf);
  check(r.name === 'photo (window).png' && w > 1600, `${slug} saves`, `${w}x${h}`);
}
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('mock-windows-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

// Phone: portrait is tall, landscape is wide
await openTool(page, 'phone-mockup');
await upload(page, 'tall.jpg');
await ready();
await page.screenshot({ path: out('mock-phone.png'), caret: 'initial' });
r = await save();
[w, h] = pngSize(r.buf);
check(h > w * 1.6, 'phone portrait is tall', `${w}x${h}`);
await page.getByLabel('Landscape').check({ force: true });
await page.getByLabel('Notch', { exact: true }).check({ force: true });
r = await save();
[w, h] = pngSize(r.buf);
check(w > h * 1.6, 'phone landscape is wide', `${w}x${h}`);

// Laptop
await openTool(page, 'laptop-mockup');
await upload(page, 'photo.jpg');
await ready();
await page.getByLabel('Graphite').check({ force: true });
await ready();
await page.screenshot({ path: out('mock-laptop.png'), caret: 'initial' });
r = await save();
[w, h] = pngSize(r.buf);
check(r.name === 'photo (laptop).png' && w > h, 'laptop saves wide', `${w}x${h}`);
// JPG export
await page.getByLabel('JPG', { exact: true }).check({ force: true });
n += 1;
r = await action(page, 'Save image', `mock-${n}.jpg`);
check(readFileSync(r.path)[0] === 0xff, 'laptop as JPG');

await page.setViewportSize({ width: 390, height: 844 });
check((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scroll on a phone');

await finish(browser, errors);
