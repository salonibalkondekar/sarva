import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { start, openTool, upload, action, check, finish, out, BASE } from './lib.mjs';

const pngSize = (b) => [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
const isPng = (b) => b[0] === 0x89 && b[1] === 0x50;
const { browser, page, errors } = await start();

// Favicon from an image
await openTool(page, 'favicon-generator');
await upload(page, 'logo.svg');
await page.waitForSelector('canvas[aria-label="Icon preview"]');
await page.waitForTimeout(300);
await page.screenshot({ path: out('icon-favicon.png'), caret: 'initial' });
let r = await action(page, 'Download favicon set', 'icon-1.zip');
let zip = unzipSync(readFileSync(r.path));
const want = ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'apple-touch-icon.png', 'site.webmanifest', 'favicon-html.txt'];
check(want.every((f) => zip[f]), 'favicon ZIP has every file', Object.keys(zip).join(','));
const ico = zip['favicon.ico'];
check(ico[2] === 1 && ico[4] === 3, 'favicon.ico holds 3 sizes', ico[4]);
check(ico[6] === 16 && ico[22] === 32 && ico[38] === 48, 'ICO sizes are 16, 32, 48');
for (const [f, s] of [['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['apple-touch-icon.png', 180], ['android-chrome-192x192.png', 192], ['android-chrome-512x512.png', 512]]) {
  const [w, h] = pngSize(zip[f]);
  check(isPng(zip[f]) && w === s && h === s, `${f} is ${s}×${s}`, `${w}x${h}`);
}
const manifest = JSON.parse(strFromU8(zip['site.webmanifest']));
check(manifest.icons.length === 2 && manifest.name === 'My site', 'web manifest is valid');
check((await page.locator('[data-snippet]').innerText()).includes('apple-touch-icon'), 'HTML snippet shown');

// Letter favicon
await page.goto(`${BASE}/tools/text-favicon/`);
await page.waitForSelector('canvas[aria-label="Icon preview"]');
await page.getByLabel('Letters or emoji').fill('AB');
await page.getByLabel('Circle').check({ force: true });
await page.waitForTimeout(200);
const inkCenter = await page.evaluate(() => {
  const c = document.querySelector('canvas[aria-label="Icon preview"]');
  const g = c.getContext('2d');
  const corner = g.getImageData(1, 1, 1, 1).data[3];
  return corner;
});
check(inkCenter === 0, 'circle shape leaves corners transparent', inkCenter);
await page.screenshot({ path: out('icon-text.png'), caret: 'initial' });
r = await action(page, 'Download favicon set', 'icon-2.zip');
zip = unzipSync(readFileSync(r.path));
check(Object.keys(zip).length === 8, 'letter favicon ZIP has 8 files');
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('icon-text-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

// App icons
await openTool(page, 'app-icon-generator');
await upload(page, 'photo.jpg');
await page.waitForSelector('canvas[aria-label="iPhone icon"]');
await page.screenshot({ path: out('icon-app.png'), caret: 'initial' });
r = await action(page, 'Download app icons', 'icon-3.zip', 120000);
zip = unzipSync(readFileSync(r.path));
const contents = JSON.parse(strFromU8(zip['ios/AppIcon.appiconset/Contents.json']));
check(contents.images.length === 18 && contents.images.every((i) => zip[`ios/AppIcon.appiconset/${i.filename}`]), 'iOS set: 18 icons listed and present');
const big = zip['ios/AppIcon.appiconset/icon-1024@1x-marketing.png'];
check(pngSize(big)[0] === 1024, 'iOS marketing icon is 1024');
check(pngSize(zip['ios/AppIcon.appiconset/icon-83.5@2x-ipad.png'])[0] === 167, 'iPad Pro icon is 167');
check(pngSize(zip['android/res/mipmap-xxxhdpi/ic_launcher.png'])[0] === 192 && pngSize(zip['android/res/mipmap-xxxhdpi/ic_launcher_foreground.png'])[0] === 432, 'Android sizes right');
check(!!zip['android/res/mipmap-anydpi-v26/ic_launcher.xml'] && strFromU8(zip['android/res/values/ic_launcher_background.xml']).includes('#ffffff'), 'Android adaptive files');
check(pngSize(zip['web/icon-maskable-512.png'])[0] === 512 && !!zip['web/manifest-icons.json'], 'web icons');
await page.getByRole('checkbox', { name: 'iPhone and iPad', exact: true }).uncheck();
await page.getByRole('checkbox', { name: 'Android', exact: true }).uncheck();
r = await action(page, 'Download app icons', 'icon-4.zip');
zip = unzipSync(readFileSync(r.path));
check(Object.keys(zip).every((k) => k.startsWith('web/')), 'only web icons when only web is ticked');

// Placeholder
await page.goto(`${BASE}/tools/placeholder-image-generator/`);
await page.waitForSelector('canvas[data-preview]');
r = await action(page, 'Download image', 'icon-5.png');
check(r.name === 'placeholder-1200x630.png' && pngSize(readFileSync(r.path)).join('x') === '1200x630', 'placeholder PNG 1200×630', r.name);
await page.getByLabel('Width').fill('300');
await page.getByLabel('Height').fill('250');
await page.getByLabel('SVG', { exact: true }).check({ force: true });
r = await action(page, 'Download image', 'icon-6.svg');
const svg = readFileSync(r.path, 'utf8');
const ok = await page.evaluate((s) => {
  const d = new DOMParser().parseFromString(s, 'image/svg+xml');
  return !d.querySelector('parsererror') && d.documentElement.getAttribute('width') === '300' && d.querySelector('text').textContent === '300×250';
}, svg);
check(ok, 'SVG is valid with size and label');
check((await page.locator('textarea[aria-label="Data URI"]').inputValue()).startsWith('data:image/svg+xml'), 'data URI ready to copy');
await page.getByLabel('PNG', { exact: true }).check({ force: true });
await page.getByRole('button', { name: 'Add this size' }).click();
await page.getByRole('button', { name: '1080×1080' }).click();
await page.getByRole('button', { name: 'Add this size' }).click();
r = await action(page, 'Download 2 sizes', 'icon-7.zip');
zip = unzipSync(readFileSync(r.path));
check(Object.keys(zip).sort().join(',') === 'placeholder-1080x1080.png,placeholder-300x250.png', 'batch of 2 sizes in a ZIP', Object.keys(zip).join(','));
await page.screenshot({ path: out('icon-placeholder.png'), caret: 'initial' });

await page.setViewportSize({ width: 390, height: 844 });
check((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'no sideways scroll on a phone');

await finish(browser, errors);
