// Speech to Text and Subtitle Generator (Whisper, on the device). Needs the dev server (npm run dev).
import { start, openTool, check, finish, upload, action } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors } = await start();
const outside = [];
page.on('request', (r) => !/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url()) && outside.push(r.url()));
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const doneText = () => page.locator('[data-done]').textContent();
async function runAndWait(label) {
  await page.getByRole('button', { name: label }).click();
  await page.waitForFunction(() => /line|stopped/.test(document.querySelector('[data-done]')?.textContent ?? ''), null, { timeout: 300000 });
}
const lines = () => page.locator('[data-seg] textarea').evaluateAll((a) => a.map((x) => x.value));
const times = () => page.locator('[data-seg] button').evaluateAll((a) => a.map((x) => x.getAttribute('data-at')));

// ---- English
await openTool(page, 'speech-to-text');
await upload(page, 'speech.m4a');
await runAndWait('Write it down');
let text = (await lines()).join(' ').toLowerCase();
check(/english/i.test(await doneText()), 'stt: finds out it is English', await doneText());
check(['hello', 'short test', 'private', 'speech to text', 'computer'].every((w) => text.includes(w)), 'stt: writes down what was said', text);
let r = await action(page, /Save \.txt/);
check(readFileSync(r.path, 'utf8').toLowerCase().includes('everything stays on this computer'), 'stt: saves a .txt', r.name);
await page.getByLabel('Show times').check();
r = await action(page, /Save \.txt/);
check(/^\[0:0\d\] Hello/.test(readFileSync(r.path, 'utf8')), 'stt: Show times puts [m:ss] before lines', readFileSync(r.path, 'utf8').slice(0, 30));
await page.getByLabel('Line 1').fill('Edited first line.');
r = await action(page, /Save \.txt/);
check(readFileSync(r.path, 'utf8').includes('Edited first line.'), 'stt: lines can be corrected before saving');

// ---- French, then translated
await page.getByRole('button', { name: 'Change file' }).click();
await upload(page, 'speech-fr.m4a');
await page.getByRole('button', { name: 'Write it down' }).waitFor();
await runAndWait('Write it down');
text = (await lines()).join(' ');
check(/french/i.test(await doneText()), 'stt: finds out it is French', await doneText());
check(/bonjour/i.test(text) && /paris/i.test(text) && /promener/i.test(text), 'stt: French written in French', text);
await radio('English');
check((await page.getByRole('button', { name: 'Run again with new options' }).count()) === 1, 'stt: offers to run again when options change');
await runAndWait('Run again with new options');
text = (await lines()).join(' ');
check(/paris/i.test(text) && /\b(today|weather|beautiful|walk|hello|good morning)\b/i.test(text) && !/bonjour/i.test(text), 'stt: translated to English', text);
check(/French → English/.test(await doneText()), 'stt: says it was translated', await doneText());

// ---- A longer recording, cut into windows at quiet moments
await page.getByRole('button', { name: 'Change file' }).click();
await upload(page, 'speech-long.m4a');
await page.getByRole('button', { name: 'Write it down' }).waitFor();
await radio('As spoken');
await runAndWait('Write it down');
text = (await lines()).join(' ').toLowerCase();
check(['weather', 'raining', 'sunny', 'soup', 'onion', 'carrots', 'trains', 'countryside', 'book'].every((w) => text.includes(w)), 'stt: 47 s recording fully written down', text);
const ts = (await times()).map(Number);
check(ts.length === 3 && Math.abs(ts[1] - 15.6) <= 1 && Math.abs(ts[2] - 32.1) <= 1, 'stt: lines start when the speech starts, not in the silence before (0, 15.6, 32.1 s)', ts.join(','));

// ---- Subtitles
await openTool(page, 'subtitle-generator');
await upload(page, 'speech-long.m4a');
await runAndWait('Make subtitles');
r = await action(page, /Save \.srt/);
let srt = readFileSync(r.path, 'utf8');
const cards = srt.trim().split(/\n\n/);
const ok = cards.every((c, i) => {
  const [n, t, ...body] = c.split('\n');
  return Number(n) === i + 1 && /^\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}$/.test(t) && body.length >= 1 && body.length <= 2 && body.every((b) => b.length <= 42);
});
check(ok && cards.length >= 6, 'subs: valid SRT, numbered, at most 2 lines of 42', `${cards.length} cards`);
const starts = cards.map((c) => c.split('\n')[1].slice(0, 12)).map((t) => { const [h, m, s] = t.replace(',', '.').split(':'); return h * 3600 + m * 60 + Number(s); });
check(starts.every((t, i) => !i || t >= starts[i - 1]) && starts[starts.length - 1] > 30, 'subs: cards in time order across the whole file');
await radio('VTT');
await radio('32');
await radio('1');
r = await action(page, /Save \.vtt/);
const vtt = readFileSync(r.path, 'utf8');
const body = vtt.split('\n').filter((l) => l && !l.includes('-->') && l !== 'WEBVTT');
check(vtt.startsWith('WEBVTT\n\n') && /\d\d:\d\d:\d\d\.\d{3} --> /.test(vtt), 'subs: valid VTT');
check(body.every((l) => l.length <= 32) && vtt.trim().split('\n\n').slice(1).every((c) => c.split('\n').length === 2), 'subs: 1 line of at most 32 per card', body.find((l) => l.length > 32) ?? vtt.slice(0, 200));
check(outside.length === 0, 'nothing is fetched from outside this site', outside.slice(0, 3).join(' '));

await finish(browser, errors, 'speech');
