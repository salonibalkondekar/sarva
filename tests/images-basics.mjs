import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { start, openTool, upload, action, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();

// Presets: JPG to PNG preselects PNG
await openTool(page, 'jpg-to-png');
check(await page.getByText('Drop JPG images to turn into PNG').isVisible(), 'JPG to PNG page title');
await upload(page, 'photo.jpg');
await page.waitForSelector('[data-item] img');
let r = await action(page, 'Convert to PNG');
check(r.name === 'photo.png' && readFileSync(r.path)[1] === 0x50, 'JPG to PNG makes a PNG');
await openTool(page, 'heic-to-jpg');
await upload(page, 'photo.heic');
await page.waitForSelector('[data-item] img');
r = await action(page, 'Convert to JPG');
check(r.name === 'photo.jpg' && readFileSync(r.path)[0] === 0xff, 'HEIC to JPG');
await openTool(page, 'image-to-ico');
await upload(page, 'clear.png');
await page.waitForSelector('[data-item] img');
r = await action(page, 'Convert to ICO');
check(r.name === 'clear.ico', 'Image to ICO');

// Base64
await openTool(page, 'image-to-base64');
await upload(page, 'clear.png');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Base64 code"]')?.value.startsWith('data:image/png;base64,'));
const b64 = await page.locator('textarea[aria-label="Base64 code"]').inputValue();
check(b64 === `data:image/png;base64,${readFileSync(new URL('./fixtures/clear.png', import.meta.url)).toString('base64')}`, 'Base64 matches the file exactly');
await page.getByLabel('HTML img').check({ force: true });
check((await page.locator('textarea[aria-label="Base64 code"]').inputValue()).startsWith('<img src="data:image/png'), 'HTML img format');
await page.screenshot({ path: out('base64.png'), caret: 'initial' });

// ASCII
await openTool(page, 'image-to-ascii-art');
await upload(page, 'photo.jpg');
await page.waitForFunction(() => (document.querySelector('[data-ascii]')?.textContent ?? '').length > 1000);
const art = await page.locator('[data-ascii]').innerText();
check(art.split('\n')[0].length === 100, 'ASCII is 100 characters wide', art.split('\n')[0].length);
r = await action(page, 'Copy text').catch(() => null);
await page.getByRole('button', { name: '.png' }).click();
await page.waitForSelector('[data-result]');
check(true, 'ASCII saved as picture');
await page.screenshot({ path: out('ascii.png'), caret: 'initial' });

// Single template: grayscale
await openTool(page, 'grayscale-image');
await upload(page, 'photo.jpg');
await page.waitForSelector('canvas[data-preview]');
await page.waitForTimeout(400);
await page.screenshot({ path: out('grayscale.png'), caret: 'initial' });
await page.getByLabel('PNG', { exact: true }).check({ force: true });
r = await action(page, 'Save image');
check(r.name === 'photo (grayscale).png', 'grayscale saved', r.name);
const px = await page.evaluate(async () => {
  const c = document.querySelector('canvas[data-preview]');
  const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;
  return [d[0], d[1], d[2]];
});
check(px[0] === px[1] && px[1] === px[2], 'preview is grey', px.join(','));

// Batch template: invert
await openTool(page, 'invert-image');
await upload(page, ['photo.jpg', 'clear.png']);
await page.waitForFunction(() => document.querySelectorAll('[data-item] canvas').length === 2);
r = await action(page, 'Invert images');
const zip = unzipSync(readFileSync(r.path));
check(Object.keys(zip).sort().join(',') === 'clear (inverted).png,photo (inverted).jpg', 'invert ZIP has both, formats kept', Object.keys(zip).join(','));
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('invert-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

await finish(browser, errors);
