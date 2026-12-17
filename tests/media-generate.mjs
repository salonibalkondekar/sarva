// Sound generators. Needs the dev server (npm run dev) and ffmpeg/ffprobe to check the files made.
import { start, openTool, check, finish, action } from './lib.mjs';
import { execFileSync } from 'node:child_process';

const { browser, page, errors } = await start({ media: true });
const probe = (path) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }));
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const near = (a, b, t) => Math.abs(a - b) <= t;
/** Samples of each channel at 48 kHz, -1..1. */
function samples(path) {
  const ch = probe(path).streams[0].channels;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-ar', '48000', '-f', 's16le', '-'], { maxBuffer: 2e8 });
  const n = raw.length / 2 / ch;
  const out = Array.from({ length: ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) out[c][i] = raw.readInt16LE((i * ch + c) * 2) / 32768;
  return out;
}
function freq(x, from = 0, to = x.length) {
  let z = 0;
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) z++;
  return z / ((to - from) / 48000);
}
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
async function open(slug) {
  await openTool(page, slug, 'main section[aria-label=Player]');
  await page.waitForTimeout(400);
}
async function setText(label, value) {
  const box = page.getByRole('textbox', { name: label, exact: true });
  await box.fill(String(value));
  await box.press('Enter');
  await box.blur();
}
async function setNumber(label, value) {
  const box = page.getByRole('spinbutton', { name: label });
  await box.fill(String(value));
  await box.blur();
}

// ---- Tone
await open('tone-generator');
await page.getByRole('button', { name: '1 kHz' }).click();
check((await page.locator('[data-readout]').textContent()) === '1 kHz', 'tone: preset sets 1 kHz');
await radio('WAV');
await radio('10 s');
let r = await action(page, /Save \.wav/);
let p = probe(r.path);
let [l, rr] = samples(r.path);
check(near(Number(p.format.duration), 10, 0.02) && p.streams[0].channels === 1, 'tone: 10 s mono WAV', `${p.format.duration} ${p.streams[0].channels}`);
check(near(freq(l), 1000, 3), 'tone: plays 1000 Hz', freq(l).toFixed(1));
check(near(20 * Math.log10(rms(l) * Math.SQRT2), -12, 0.3), 'tone: level is -12 dB', (20 * Math.log10(rms(l) * Math.SQRT2)).toFixed(2));
await setText('Frequency', '261.63');
check((await page.getByText('C4', { exact: true }).count()) >= 1, 'tone: names the note (C4)');
await radio('Left');
await radio('Square');
await setText('Exact length', '2');
r = await action(page, /Save \.wav/);
[l, rr] = samples(r.path);
check(rr && rms(rr) < 0.001 && rms(l) > 0.1, 'tone: left ear only, right is silent');
check(near(freq(l), 261.63, 2), 'tone: square wave keeps its pitch', freq(l).toFixed(1));
await radio('MP3');
r = await action(page, /Save \.mp3/);
check(probe(r.path).streams[0].codec_name === 'mp3', 'tone: saves MP3');
await page.getByRole('button', { name: 'Play', exact: true }).click();
await page.getByRole('button', { name: 'Stop', exact: true }).waitFor({ timeout: 5000 });
await page.waitForTimeout(800);
await page.getByRole('button', { name: 'One octave up' }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Stop', exact: true }).click();
check(await page.getByRole('button', { name: 'Play', exact: true }).isVisible(), 'tone: plays live and stops');

// ---- Noise
await open('noise-generator');
await radio('WAV');
await radio('10 s');
r = await action(page, /Save \.wav/);
[l, rr] = samples(r.path);
let corr = l.reduce((s, v, i) => s + v * rr[i], 0) / (rms(l) * rms(rr) * l.length);
check(rr && Math.abs(corr) < 0.05, 'noise: wide stereo has different noise in each ear', corr.toFixed(3));
const pinkZ = freq(l);
await radio('White');
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
const whiteZ = freq(l);
await radio('Brown');
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
const brownZ = freq(l);
check(brownZ < pinkZ && pinkZ < whiteZ, 'noise: brown is deeper than pink, pink deeper than white', `${brownZ.toFixed(0)} < ${pinkZ.toFixed(0)} < ${whiteZ.toFixed(0)}`);
check(near(20 * Math.log10(rms(l)), -32, 2), 'noise: level follows the volume (-18 dB)', (20 * Math.log10(rms(l))).toFixed(1));
await page.getByLabel('Wide stereo').uncheck();
await radio('MP3');
await radio('1 h');
check(/1:00:00 · about 8[0-9]\.\d MB/.test(await page.locator('[data-plan]').textContent()), 'noise: shows the size of a 1 hour file', await page.locator('[data-plan]').textContent());
await radio('10 s');
r = await action(page, /Save \.mp3/);
p = probe(r.path);
check(p.streams[0].channels === 1 && near(Number(p.format.duration), 10, 0.1), 'noise: 10 s mono MP3', `${p.streams[0].channels} ${p.format.duration}`);

// ---- Sweep
await open('frequency-sweep');
await setText('From', '100');
await setText('To', '2000');
await setNumber('Sweep time', 2);
await radio('WAV');
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
check(near(l.length / 48000, 2, 0.01), 'sweep: lasts 2 s', (l.length / 48000).toFixed(3));
const f0 = freq(l, 0, 4800);
const f1 = freq(l, l.length - 4800);
check(near(f0, 110, 25) && near(f1, 1900, 150), 'sweep: rises from about 100 Hz to 2 kHz', `${f0.toFixed(0)} → ${f1.toFixed(0)}`);
const mid = freq(l, 48000 - 2400, 48000 + 2400);
check(near(mid, Math.sqrt(100 * 2000), 40), 'sweep: halfway is the middle octave (447 Hz)', mid.toFixed(0));
await page.getByLabel('Sweep back again').check();
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
check(near(l.length / 48000, 4, 0.01) && freq(l, l.length - 4800) < 200, 'sweep: back again doubles the time and ends low');

// ---- Binaural
await open('binaural-beats');
await radio('Theta');
await radio('WAV');
await radio('10 s');
r = await action(page, /Save \.wav/);
[l, rr] = samples(r.path);
check(near(freq(l), 197, 1) && near(freq(rr), 203, 1), 'binaural: 197 Hz left, 203 Hz right (6 Hz beat)', `${freq(l).toFixed(1)} / ${freq(rr).toFixed(1)}`);

// ---- DTMF
await open('dtmf-tone-generator');
await page.getByRole('button', { name: 'Clear' }).click();
check((await page.getByRole('button', { name: /Save/ }).isDisabled()), 'dtmf: nothing to save when empty');
for (const k of ['5', '#']) await page.getByRole('button', { name: `Key ${k}` }).click();
check((await page.locator('[data-readout]').textContent()) === '5#', 'dtmf: keypad adds keys', await page.locator('[data-readout]').textContent());
await setNumber('Tone length', 200);
await setNumber('Gap', 100);
await radio('WAV');
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
check(near(l.length / 48000, 0.5, 0.01), 'dtmf: 2 tones of 200 ms with a 100 ms gap = 0.5 s', (l.length / 48000).toFixed(3));
// Goertzel at the keypad frequencies for the first key (5 = 770 + 1336 Hz).
const power = (x, f) => {
  const k = 2 * Math.cos((2 * Math.PI * f) / 48000);
  let a = 0, b = 0;
  for (const v of x) [a, b] = [v + k * a - b, a];
  return a * a + b * b - k * a * b;
};
const first = l.subarray(480, 9000);
check(power(first, 770) > 50 * power(first, 697) && power(first, 1336) > 50 * power(first, 1209), 'dtmf: key 5 is 770 + 1336 Hz');
check(rms(l.subarray(10600, 14000)) < 0.001, 'dtmf: silent in the gap');

// ---- Metronome
await open('metronome');
await page.getByRole('slider', { name: 'Tempo' }).fill('120');
await radio('WAV');
await setNumber('Bars to save', 2);
check((await page.locator('[data-plan]').textContent()).startsWith('0:04'), 'metronome: 2 bars of 4 at 120 bpm = 4 s');
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
const ticks = [];
for (let i = 1; i < l.length; i++) if (Math.abs(l[i]) > 0.1 && (!ticks.length || i - ticks[ticks.length - 1] > 4800)) ticks.push(i);
check(ticks.length === 8 && ticks.every((t, i) => near(t, i * 24000, 30)), 'metronome: 8 ticks exactly half a second apart', ticks.map((t) => t / 48000).join(','));
const pk = (t) => Math.max(...l.subarray(t, t + 2000).map(Math.abs));
check(near(freq(l, ticks[0], ticks[0] + 2400), 2000, 120) && near(freq(l, ticks[1], ticks[1] + 2400), 1300, 120), 'metronome: first beat is stressed (higher click)');
void pk;
await page.getByRole('group', { name: 'Clicks per beat' }).getByRole('radio', { name: '2' }).check({ force: true });
r = await action(page, /Save \.wav/);
[l] = samples(r.path);
let n2 = 0;
for (let i = 1, last = -1e9; i < l.length; i++) if (Math.abs(l[i]) > 0.05 && i - last > 4800) { n2++; last = i; }
check(n2 === 16, 'metronome: 2 clicks per beat gives 16 clicks', String(n2));
for (let i = 0; i < 3; i++) {
  await page.getByRole('button', { name: 'Tap tempo' }).click();
  await page.waitForTimeout(500);
}
const bpm = Number(await page.locator('[data-readout]').textContent());
check(near(bpm, 120, 12), 'metronome: tap tempo about 120', String(bpm));
await page.getByRole('button', { name: 'Play', exact: true }).click();
await page.waitForFunction(() => Number(document.querySelector('[data-beat]')?.getAttribute('data-beat')) >= 1, null, { timeout: 5000 });
check(true, 'metronome: beat lights move while playing');
await page.getByRole('button', { name: 'Stop', exact: true }).click();

await finish(browser, errors, 'generators');
