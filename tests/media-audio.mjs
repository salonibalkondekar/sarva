// Audio tools. Needs the dev server (npm run dev) and ffmpeg/ffprobe to check the files made.
import { start, openTool, check, finish, upload, action } from './lib.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';

const { browser, page, errors } = await start();

const ffprobe = (path, entries) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', entries, '-of', 'default=nw=1:nk=1', path], { encoding: 'utf8' }).trim();
const duration = (path) => Number(ffprobe(path, 'format=duration'));
const codec = (path) => ffprobe(path, 'stream=codec_name').split('\n')[0];
const channels = (path) => Number(ffprobe(path, 'stream=channels').split('\n')[0]);
const tag = (path, t) => ffprobe(path, `format_tags=${t}:stream_tags=${t}`).split('\n').find(Boolean) ?? '';
const lufs = (path) => {
  const out = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  return out;
};
const integrated = (path) => {
  try {
    execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    /* ignore */
  }
  const r = (() => {
    try {
      return execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${path}" -af ebur128 -f null - 2>&1 | grep -A2 "Integrated loudness" | grep "I:"`], { encoding: 'utf8' });
    } catch {
      return '';
    }
  })();
  return Number((r.match(/I:\s*(-?[\d.]+)/) ?? [])[1]);
};
void lufs;
/** 16-bit PCM WAV → first channel as numbers -1..1. */
function wav(path) {
  const b = readFileSync(path);
  let o = 12;
  let ch = 1;
  let sr = 0;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      ch = b.readUInt16LE(o + 10);
      sr = b.readUInt32LE(o + 12);
    }
    if (id === 'data') {
      const n = Math.floor(size / 2 / ch);
      const s = new Float32Array(n);
      for (let i = 0; i < n; i += 1) s[i] = b.readInt16LE(o + 8 + i * 2 * ch) / 32768;
      return { s, sr, ch };
    }
    o += 8 + size;
  }
  throw new Error('no data');
}
const freq = (s, sr, from, to) => {
  let z = 0;
  for (let i = Math.round(from * sr) + 1; i < Math.round(to * sr); i += 1) if (s[i - 1] < 0 && s[i] >= 0) z += 1;
  return z / (to - from);
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const info = () => page.locator('[data-info]').innerText();
async function openWith(slug, files) {
  await openTool(page, slug);
  await upload(page, files);
  await page.getByRole('img', { name: /Waveform of the result|Waveform$|Spectrogram|Waveform, zoomed/ }).first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !/Working/.test(document.querySelector('[data-info]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
}
async function settle() {
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !/Working/.test(document.querySelector('[data-info]')?.textContent ?? ''), null, { timeout: 30000 });
}
async function slider(label, value) {
  await page.getByLabel(label, { exact: false }).first().evaluate((el, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await settle();
}

// ---- Trimmer
await openWith('audio-trimmer', 'tone.wav');
await page.getByLabel('Start').fill('0.5');
await page.getByLabel('Start').press('Enter');
await page.getByLabel('End').fill('1.5');
await page.getByLabel('End').press('Enter');
await settle();
let dl = await action(page, 'Save .wav');
check(near(duration(dl.path), 1, 0.01) && dl.name === 'tone (trimmed).wav', 'trim: keeps the selected second', `${duration(dl.path)} ${dl.name}`);
await radio('Cut it out');
await settle();
dl = await action(page, 'Save .wav');
check(near(duration(dl.path), 2, 0.02), 'trim: cuts the selection out', String(duration(dl.path)));
await page.getByLabel('End').fill('9');
await page.getByLabel('End').press('Enter');
check((await page.getByLabel('End').getAttribute('aria-invalid')) === 'true', 'trim: time past the end is refused');

// ---- Volume
await openWith('change-audio-volume', 'tone.wav');
await radio('MP3');
dl = await action(page, 'Save .mp3');
const vol = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${dl.path}" -af volumedetect -f null - 2>&1 | grep max_volume`], { encoding: 'utf8' });
const maxDb = Number((vol.match(/max_volume:\s*(-?[\d.]+)/) ?? [])[1]);
check(codec(dl.path) === 'mp3' && maxDb <= 0 && maxDb > -1.5, 'volume: +6 dB as MP3, held under clipping', `${codec(dl.path)} max ${maxDb}`);
check(/loudest point -0\.[0-9] dB/.test(await info()), 'volume: shows the new loudest point', await info());

// ---- Fade
await openWith('audio-fade', 'tone.wav');
await slider('Fade in', 0.5);
dl = await action(page, 'Save .wav');
{
  const { s, sr } = wav(dl.path);
  const rms = (a, b) => Math.sqrt(s.slice(Math.round(a * sr), Math.round(b * sr)).reduce((x, v) => x + v * v, 0) / ((b - a) * sr));
  check(rms(0, 0.05) < rms(0.6, 0.7) * 0.3 && rms(2.95, 3) < 0.05, 'fade: quiet at both ends, full in the middle');
}

// ---- Speed, tempo, pitch, reverse
await openWith('change-audio-speed', 'tone.wav');
await radio('2×');
await settle();
dl = await action(page, 'Save .wav');
{
  const { s, sr } = wav(dl.path);
  check(near(duration(dl.path), 1.5, 0.02) && near(freq(s, sr, 0.05, 0.45), 880, 15), 'speed 2×: half as long, an octave up', `${duration(dl.path)} ${freq(s, sr, 0.05, 0.45)}`);
}
await openWith('audio-tempo', 'tone.wav');
await radio('1.5×');
await settle();
dl = await action(page, 'Save .wav');
{
  const { s, sr } = wav(dl.path);
  check(near(duration(dl.path), 2, 0.02) && near(freq(s, sr, 0.05, 0.6), 440, 10), 'tempo 1.5×: shorter, same pitch', `${duration(dl.path)} ${freq(s, sr, 0.05, 0.6)}`);
}
await openWith('pitch-shifter', 'tone.wav');
await slider('Semitones', 12);
dl = await action(page, 'Save .wav');
{
  const { s, sr } = wav(dl.path);
  check(near(duration(dl.path), 3, 0.02) && near(freq(s, sr, 0.1, 0.9), 880, 15), 'pitch +12: same length, an octave up', `${duration(dl.path)} ${freq(s, sr, 0.1, 0.9)}`);
}
await openWith('reverse-audio', 'tone.wav');
dl = await action(page, 'Save .wav');
{
  const { s, sr } = wav(dl.path);
  check(near(freq(s, sr, 0.1, 0.9), 880, 10) && near(freq(s, sr, 2.1, 2.9), 440, 10), 'reverse: the end comes first');
}

// ---- Normalize
await openWith('normalize-audio', 'tone.wav');
check(/now -14\.0 LUFS/.test(await info()), 'normalize: reaches -14 LUFS', await info());
dl = await action(page, 'Save .wav');
const I = integrated(dl.path);
check(near(I, -14, 0.6), 'normalize: ffmpeg measures about -14 LUFS', String(I));
await radio('Peak');
await settle();
dl = await action(page, 'Save .wav');
{
  const { s } = wav(dl.path);
  const pk = 20 * Math.log10(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  check(near(pk, -1, 0.15), 'normalize: peak to -1 dB', pk.toFixed(2));
}

// ---- Remove silence
await openWith('remove-silence', 'tone.wav');
check(/removed 0\.8 s from 1 place/.test(await info()), 'silence: finds the quiet second', await info());
dl = await action(page, 'Save .wav');
check(near(duration(dl.path), 2.19, 0.03), 'silence: file is shorter', String(duration(dl.path)));
await radio('Ends only');
await settle();
check(/no silence found/.test(await info()), 'silence: nothing at the ends', await info());

// ---- Stereo / mono
await openWith('stereo-mono', 'tone.wav');
dl = await action(page, 'Save .wav');
check(channels(dl.path) === 1, 'stereo → mono');
await openWith('stereo-mono', 'song.mp3');
check((await page.getByRole('radio', { name: 'Stereo', exact: true }).isChecked()), 'mono file opens on Stereo');

// ---- Converter
await openTool(page, 'audio-converter');
await upload(page, ['song.mp3', 'clip.mp4', 'tone.wav']);
await page.waitForFunction(() => [...document.querySelectorAll('[data-item]')].every((li) => !/Reading/.test(li.textContent ?? '')));
check(/video 640×360 · AAC/.test(await page.locator('[data-item="clip.mp4"]').innerText()), 'converter: reads what is inside');
dl = await action(page, 'Convert');
{
  const zip = await JSZip.loadAsync(readFileSync(dl.path));
  check(dl.name === 'sounds.zip' && Object.keys(zip.files).sort().join() === 'clip.mp3,song.mp3,tone.mp3', 'converter: three MP3s in a ZIP', Object.keys(zip.files).join());
}
check(/copied, no quality lost/.test(await page.locator('[data-item="song.mp3"]').innerText()), 'converter: MP3 to MP3 is copied untouched');
await page.getByRole('button', { name: 'Remove all' }).click();
await upload(page, 'song.mp3');
await page.waitForTimeout(800);
await radio('OGG');
dl = await action(page, 'Convert');
check(codec(dl.path) === 'opus' && tag(dl.path, 'title') === 'Test Song' && near(duration(dl.path), 4.05, 0.1), 'converter: OGG with song details kept', `${codec(dl.path)} ${tag(dl.path, 'title')}`);
await radio('FLAC');
await radio('Mono');
dl = await action(page, 'Convert');
check(codec(dl.path) === 'flac' && channels(dl.path) === 1, 'converter: FLAC, mono');
await radio('M4A');
dl = await action(page, 'Convert');
check(codec(dl.path) === 'aac' && dl.name === 'song.m4a', 'converter: M4A (AAC)', `${codec(dl.path)} ${dl.name}`);

await openTool(page, 'mp4-to-mp3');
await upload(page, 'clip.mp4');
await page.waitForTimeout(800);
dl = await action(page, 'Convert');
check(codec(dl.path) === 'mp3' && near(duration(dl.path), 4, 0.15) && dl.name === 'clip.mp3', 'MP4 to MP3', `${codec(dl.path)} ${duration(dl.path)}`);
await openTool(page, 'extract-audio-from-video');
await upload(page, 'clip.webm');
await page.waitForTimeout(800);
await radio('WAV');
dl = await action(page, 'Convert');
check(codec(dl.path) === 'pcm_s16le' && near(duration(dl.path), 2, 0.1), 'WebM video sound to WAV');

// ---- Joiner
await openTool(page, 'audio-joiner');
await upload(page, ['tone.wav', 'song.mp3']);
await page.waitForFunction(() => /2 parts/.test(document.querySelector('[data-info]')?.textContent ?? ''), null, { timeout: 20000 });
dl = await action(page, 'Join & save .wav');
check(near(duration(dl.path), 7.05, 0.05), 'join: back to back', String(duration(dl.path)));
await radio('Silence');
await page.waitForTimeout(700);
dl = await action(page, 'Join & save .wav');
check(near(duration(dl.path), 8.05, 0.05), 'join: with a second of silence', String(duration(dl.path)));
await page.getByRole('button', { name: 'Move song.mp3 up' }).click();
check((await page.getByRole('list', { name: 'Sounds in order' }).locator('li').first().innerText()).includes('song.mp3'), 'join: reorder');

// ---- Inspector
await openTool(page, 'audio-inspector');
await upload(page, 'song.mp3');
await page.locator('[data-stat="Loudness"]').waitFor({ timeout: 20000 });
const loud = await page.locator('[data-stat="Loudness"] span').nth(1).innerText();
check(/-2\d\.\d LUFS/.test(loud), 'inspector: loudness', loud);
check((await page.getByRole('table', { name: 'Song details' }).innerText()).includes('Sarva Band'), 'inspector: song details');
check(await page.getByRole('img', { name: 'Cover art' }).isVisible(), 'inspector: cover art');
dl = await action(page, 'Save report');
check(JSON.parse(readFileSync(dl.path, 'utf8')).loudness.integratedLufs < -20, 'inspector: JSON report');

// ---- Waveform and spectrogram pictures
await openTool(page, 'waveform-viewer');
await upload(page, 'tone.wav');
await page.getByRole('img', { name: 'Waveform, zoomed' }).waitFor({ timeout: 20000 });
dl = await action(page, 'Save .png');
{
  const b = readFileSync(dl.path);
  check(b.readUInt32BE(16) === 1600 && b.readUInt32BE(20) === 300, 'waveform: PNG 1600×300');
}
await radio('Bars');
dl = await action(page, 'Save .svg');
check(/<svg[\s\S]*<rect/.test(readFileSync(dl.path, 'utf8')), 'waveform: SVG bars');
await openTool(page, 'audio-spectrogram');
await upload(page, 'speech.m4a');
await page.waitForFunction(() => !document.querySelector('main [role=status]'), null, { timeout: 30000 });
dl = await action(page, 'Save .png');
check(readFileSync(dl.path).readUInt32BE(16) > 2000, 'spectrogram: large PNG');

// ---- Phone
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['audio-trimmer', 'audio-converter', 'audio-inspector']) {
  await openTool(page, slug);
  await upload(page, 'tone.wav');
  await page.waitForTimeout(1500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `phone: ${slug} fits`, `${over}px`);
}

await finish(browser, errors);
