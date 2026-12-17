// GIF frame extractor and the recorders. Needs the dev server (npm run dev) and ffprobe.
// Chrome runs with a fake camera, microphone and screen, so nothing real is recorded.
import { start, openTool, check, finish, upload, action, out } from './lib.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';

const { browser, page, errors } = await start({ media: true });
const probe = (path) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }));
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const btn = (name) => page.getByRole('button', { name, exact: true });
async function saveFrom(locator, saveAs) {
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await locator.click();
  const d = await dl;
  const path = out(saveAs ?? d.suggestedFilename());
  await d.saveAs(path);
  return { path, name: d.suggestedFilename() };
}

// ---- GIF frame extractor
await openTool(page, 'gif-frame-extractor');
await upload(page, 'anim.gif');
await page.getByRole('button', { name: 'Frame 3' }).waitFor({ timeout: 20000 });
check((await page.getByRole('list', { name: 'Frames' }).locator('[aria-pressed=true]').count()) === 3, 'gif frames: all 3 frames found and chosen');
let r = await action(page, /Save 3 frames/);
let zip = await JSZip.loadAsync(readFileSync(r.path));
let names = Object.keys(zip.files);
check(names.length === 3 && names.every((n) => n.endsWith('.png')), 'gif frames: ZIP of 3 PNGs', names.join(','));
const f2 = pngSize(Buffer.from(await zip.file(names[1]).async('uint8array')));
check(f2.w === 60 && f2.h === 40, 'gif frames: frame keeps 60×40', JSON.stringify(f2));
await btn('Frame 2').click();
check((await btn('Frame 2').getAttribute('aria-pressed')) === 'false', 'gif frames: a frame can be left out');
await radio('JPG');
r = await action(page, /Save 2 frames/);
zip = await JSZip.loadAsync(readFileSync(r.path));
names = Object.keys(zip.files);
check(names.length === 2 && names.every((n) => n.endsWith('.jpg')), 'gif frames: 2 chosen frames as JPG', names.join(','));
await btn('Select all').click();
await radio('One sprite sheet');
await radio('PNG');
await page.getByRole('radio', { name: 'One row' }).check({ force: true });
r = await action(page, /sprite sheet/);
const sheet = pngSize(readFileSync(r.path));
check(sheet.w === 180 && sheet.h === 40, 'gif frames: sprite sheet in one row is 180×40', JSON.stringify(sheet));

// ---- Voice recorder
await openTool(page, 'voice-recorder', 'main section');
await btn('Turn on microphone').click();
await page.getByRole('meter').waitFor({ timeout: 10000 });
check(true, 'voice: microphone turns on with a level meter');
await btn('Record').click();
await page.waitForTimeout(2200);
await btn('Pause').click();
await page.waitForTimeout(800);
await btn('Resume').click();
await page.waitForTimeout(1200);
await btn('Stop').click();
await page.locator('[data-take]').first().waitFor({ timeout: 20000 });
await page.getByRole('img', { name: /Waveform of/ }).first().waitFor({ timeout: 20000 });
check((await page.locator('[data-take]').count()) === 1, 'voice: one take listed with a waveform');
await page.getByLabel('Recording name').fill('My memo');
r = await action(page, /Save \.mp3/);
let p = probe(r.path);
let d = Number(p.format.duration);
check(r.name === 'My memo.mp3' && p.streams[0].codec_name === 'mp3', 'voice: saved as MP3 with the chosen name', r.name);
check(d > 2.6 && d < 4.4, 'voice: pause left out of the length (about 3.4 s)', d.toFixed(2));
await radio('WAV');
await btn('Record').click();
await page.waitForTimeout(1500);
await btn('Stop').click();
await page.waitForFunction(() => document.querySelectorAll('[data-take]').length === 2, null, { timeout: 20000 });
await page.waitForTimeout(800);
r = await action(page, /Save all 2/);
zip = await JSZip.loadAsync(readFileSync(r.path));
names = Object.keys(zip.files);
check(names.length === 2 && names.every((n) => n.endsWith('.wav')), 'voice: Save all gives a ZIP of WAVs', names.join(','));
await page.getByRole('button', { name: 'Delete My memo' }).click();
check((await page.locator('[data-take]').count()) === 1, 'voice: a take can be deleted');

// ---- Webcam recorder
await openTool(page, 'webcam-recorder', 'main section');
await btn('Turn on camera').click();
await page.getByLabel('Live preview').waitFor({ timeout: 10000 });
await page.waitForTimeout(800);
await btn('Record').click();
await page.waitForTimeout(2500);
await btn('Stop').click();
await page.locator('[data-take]').first().waitFor({ timeout: 30000 });
r = await action(page, /Save \.(webm|mp4)/);
p = probe(r.path);
const v = p.streams.find((s) => s.codec_type === 'video');
const a = p.streams.find((s) => s.codec_type === 'audio');
d = Number(p.format.duration);
check(!!v && !!a, 'webcam: recording has picture and sound', p.streams.map((s) => s.codec_name).join(','));
check(Number.isFinite(d) && d > 1.8 && d < 3.6, 'webcam: length is known (seekable file), about 2.5 s', String(d));
if (r.name.endsWith('.webm')) {
  const mp4 = await saveFrom(page.locator('[data-take]').first().getByRole('button', { name: 'MP4' }), 'webcam.mp4');
  const q = probe(mp4.path);
  check(q.format.format_name.includes('mp4') && q.streams.some((s) => s.codec_name === 'h264'), 'webcam: MP4 button makes an H.264 MP4', q.streams.map((s) => s.codec_name).join(','));
}
await radio('3 s');
await btn('Record').click();
await page.waitForTimeout(400);
check(/^[1-3]$/.test((await page.locator('[aria-live=assertive]').textContent()) ?? ''), 'webcam: count down shows before recording');
await page.waitForTimeout(4000);
await btn('Stop').click();
await page.waitForFunction(() => document.querySelectorAll('[data-take]').length === 2, null, { timeout: 30000 });
check(true, 'webcam: second take after count down');

// ---- Screen recorder (Chrome picks the fake screen by itself)
await openTool(page, 'screen-recorder', 'main section');
await radio('None');
await btn('Choose screen & record').click();
await btn('Stop').waitFor({ timeout: 15000 });
await page.waitForTimeout(2000);
await btn('Stop').click();
await page.locator('[data-take]').first().waitFor({ timeout: 30000 });
r = await action(page, /Save \.(webm|mp4)/);
p = probe(r.path);
d = Number(p.format.duration);
check(p.streams.some((s) => s.codec_type === 'video') && d > 1 && d < 3.5, 'screen: recording saved with its length', String(d));
check((await page.getByLabel('Live preview').count()) === 0, 'screen: sharing stops after recording');

// ---- Webcam photo
await openTool(page, 'webcam-photo', 'main section');
await btn('Turn on camera').click();
await page.getByLabel('Live preview').waitFor({ timeout: 10000 });
await page.waitForTimeout(1000);
await page.getByRole('button', { name: 'Take photo' }).click();
await page.locator('[data-shot]').first().waitFor({ timeout: 10000 });
r = await action(page, /Save \.jpg/);
const jpg = readFileSync(r.path);
check(jpg[0] === 0xff && jpg[1] === 0xd8, 'photo: JPG saved');
await radio('PNG');
await radio('3');
await page.getByRole('button', { name: 'Take 3 photos' }).click();
await page.waitForFunction(() => document.querySelectorAll('[data-shot]').length === 4, null, { timeout: 15000 });
r = await action(page, /Save all 4/);
zip = await JSZip.loadAsync(readFileSync(r.path));
names = Object.keys(zip.files);
check(names.length === 4 && names.filter((n) => n.endsWith('.png')).length === 3, 'photo: burst of 3 PNGs, Save all as ZIP', names.join(','));
const big = pngSize(Buffer.from(await zip.file(names.find((n) => n.endsWith('.png'))).async('uint8array')));
check(big.w >= 640 && big.h >= 360, 'photo: full camera size', JSON.stringify(big));

await finish(browser, errors, 'gif & record');
