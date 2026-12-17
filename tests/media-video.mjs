// Video tools. Needs the dev server (npm run dev) and ffmpeg/ffprobe to check the files made.
import { start, openTool, check, finish, upload, action } from './lib.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';

const { browser, page, errors } = await start();
const probe = (path) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }));
const vstream = (path) => probe(path).streams.find((s) => s.codec_type === 'video');
const astream = (path) => probe(path).streams.find((s) => s.codec_type === 'audio');
const duration = (path) => Number(probe(path).format.duration);
const near = (a, b, t) => Math.abs(a - b) <= t;
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
async function open(slug, file = 'clip.mp4') {
  await openTool(page, slug);
  await upload(page, file);
  await page.locator('[data-summary], [data-name]').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}
const save = (label, t = 120000) => action(page, label, undefined, t);
/** Main frequency of a file's sound, by zero crossings. */
function soundFreq(path) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', '48000', '-f', 's16le', '-'], { maxBuffer: 1e8 });
  const n = raw.length / 2;
  let z = 0;
  let prev = 0;
  for (let i = 4800; i < n - 4800; i += 1) {
    const v = raw.readInt16LE(i * 2);
    if (prev < 0 && v >= 0) z += 1;
    prev = v;
  }
  return z / ((n - 9600) / 48000);
}

// ---- Trim
await open('trim-video');
await page.getByRole('textbox', { name: 'Start' }).fill('1');
await page.getByRole('textbox', { name: 'Start' }).press('Enter');
await page.getByRole('textbox', { name: 'End' }).fill('3');
await page.getByRole('textbox', { name: 'End' }).press('Enter');
let dl = await save('Save trimmed video');
check(duration(dl.path) >= 1.95 && duration(dl.path) <= 3.1 && vstream(dl.path).codec_name === 'h264', 'trim instant: about 2 s, copied', String(duration(dl.path)));
await radio('Exact frame');
dl = await save('Save trimmed video');
check(near(duration(dl.path), 2, 0.08) && !!astream(dl.path), 'trim exact: 2 s with sound', String(duration(dl.path)));
check(await page.getByRole('img', { name: 'Result' }).count() === 0 && await page.getByLabel('Result video').isVisible(), 'trim: result can be watched');

// ---- Mute
await open('mute-video');
dl = await save('Save silent video');
check(!astream(dl.path) && vstream(dl.path).codec_name === 'h264' && near(duration(dl.path), 4, 0.1), 'mute: no sound, picture kept');

// ---- Rotate
await open('rotate-video');
dl = await save('Save video');
{
  const v = vstream(dl.path);
  check(v.width === 360 && v.height === 640, 'rotate 90°: baked in, now portrait', `${v.width}x${v.height}`);
}
await page.getByRole('checkbox', { name: /Instant/ }).check();
dl = await save('Save video');
{
  const v = vstream(dl.path);
  const rot = (v.side_data_list ?? []).find((d) => 'rotation' in d)?.rotation;
  check(v.width === 640 && Math.abs(rot) === 90, 'rotate instant: flag only', `${v.width} rot ${rot}`);
}

// ---- Resize
await open('resize-video');
await page.getByLabel('Width').fill('320');
await page.getByLabel('Width').blur();
await page.waitForTimeout(300);
dl = await save('Save resized video');
{
  const v = vstream(dl.path);
  check(v.width === 320 && v.height === 180 && dl.name === 'clip (320x180).mp4', 'resize: 320×180', `${v.width}x${v.height} ${dl.name}`);
}

// ---- Crop
await open('crop-video');
await page.locator('main canvas').first().waitFor({ timeout: 20000 });
await radio('1:1');
dl = await save('Save cropped video');
{
  const v = vstream(dl.path);
  check(v.width === v.height && v.width >= 340, 'crop: square', `${v.width}x${v.height}`);
}

// ---- Speed
await open('change-video-speed');
dl = await save('Save video');
check(near(duration(dl.path), 2, 0.12) && near(soundFreq(dl.path), 500, 25), 'speed 2×: half as long, voice pitch kept', `${duration(dl.path)} ${soundFreq(dl.path).toFixed(0)}Hz`);
await radio('0.5×');
await radio('Shifted');
dl = await save('Save video');
check(near(duration(dl.path), 8, 0.2) && near(soundFreq(dl.path), 250, 20), 'slow 0.5×: twice as long, pitch down', `${duration(dl.path)} ${soundFreq(dl.path).toFixed(0)}Hz`);

// ---- Compress
await open('compress-video');
dl = await save('Compress video');
check(readFileSync(dl.path).length < 433_000 && vstream(dl.path).codec_name === 'h264', 'compress: smaller H.264', String(readFileSync(dl.path).length));
await radio('A file size');
await page.getByLabel('Or exactly').fill('0.15');
await page.getByLabel('Or exactly').blur();
await page.waitForTimeout(300);
check(/Expected about 1\d\d KB/.test(await page.locator('[data-plan]').innerText()), 'compress: shows the expected size', await page.locator('[data-plan]').innerText());
dl = await save('Compress video');
check(readFileSync(dl.path).length <= 150_000, 'compress: lands under the target size', String(readFileSync(dl.path).length));
await open('compress-video-for-whatsapp');
check(await page.getByRole('radio', { name: '16 MB' }).isChecked(), 'whatsapp: 16 MB preset');
dl = await save('Compress video');
check(readFileSync(dl.path).length < 16_000_000 && vstream(dl.path).codec_name === 'h264' && astream(dl.path).codec_name === 'aac', 'whatsapp: MP4 H.264 + AAC under 16 MB');

// ---- Converter
await openTool(page, 'video-converter');
await upload(page, ['clip.mp4', 'clip.webm']);
await page.waitForFunction(() => [...document.querySelectorAll('[data-item]')].every((li) => !/Reading/.test(li.textContent ?? '')));
await radio('WebM');
dl = await save('Convert');
{
  const zip = await JSZip.loadAsync(readFileSync(dl.path));
  check(dl.name === 'videos.zip' && Object.keys(zip.files).length === 2, 'converter: two videos in a ZIP', Object.keys(zip.files).join());
}
check(/picture copied/.test(await page.locator('[data-item="clip.webm"]').innerText()), 'converter: VP9 WebM → WebM is copied');
await page.getByRole('button', { name: 'Remove clip.webm' }).click();
await radio('MOV');
dl = await save('Convert');
check(dl.name === 'clip.mov' && vstream(dl.path).codec_name === 'h264', 'converter: MP4 → MOV');

// ---- GIF
await open('video-to-gif');
await radio('320px');
await radio('8 fps');
dl = await save('Make GIF');
{
  const b = readFileSync(dl.path);
  const v = vstream(dl.path);
  check(b.toString('ascii', 0, 6) === 'GIF89a' && v.width === 320 && v.height === 180, 'GIF: 320×180', `${v.width}x${v.height}`);
  const frames = Number(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', dl.path], { encoding: 'utf8' }).trim());
  check(near(frames, 32, 2), 'GIF: 8 fps for 4 s', String(frames));
}
check(await page.getByRole('img', { name: 'Result' }).isVisible(), 'GIF: shown after making');

// ---- Frames and thumbnails
await open('video-frame-extractor');
dl = await save('Save frames');
check(dl.name.endsWith('.png') && readFileSync(dl.path).readUInt32BE(16) === 640, 'frames: this frame as a full-size PNG', dl.name);
await radio('A number');
await radio('JPG (smaller)');
dl = await save('Save frames');
{
  const zip = await JSZip.loadAsync(readFileSync(dl.path));
  check(Object.keys(zip.files).filter((n) => n.endsWith('.jpg')).length === 10, 'frames: 10 JPGs in a ZIP');
}
await open('video-thumbnails');
dl = await save('Save sheet');
{
  const v = vstream(dl.path);
  check(v.width === 1600 && dl.name === 'clip thumbnails.jpg', 'thumbnails: 1600 px sheet', `${v.width}`);
}

// ---- Metadata
await openTool(page, 'video-metadata');
await upload(page, 'clip.mp4');
await page.getByRole('table', { name: 'Tracks' }).waitFor({ timeout: 20000 });
const t = await page.getByRole('table', { name: 'Tracks' }).innerText();
check(/H\.264[\s\S]*640×360 · 30 fps/.test(t) && /AAC/.test(t), 'metadata: tracks listed', t);
dl = await save('Save report');
check(JSON.parse(readFileSync(dl.path, 'utf8')).tracks.length === 2, 'metadata: JSON report');
await openTool(page, 'video-metadata');
await upload(page, 'song.mp3');
check(/no picture|sound but no picture/i.test(await page.getByRole('alert').innerText()), 'metadata: sound file refused kindly');

// ---- Phone
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['trim-video', 'compress-video', 'video-to-gif']) {
  await open(slug);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `phone: ${slug} fits`, `${over}px`);
}

await finish(browser, errors);
