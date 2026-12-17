import { readFileSync } from 'node:fs';
import { start, openTool, check, finish, out, fx } from './lib.mjs';

const { browser, page, errors } = await start();
const open = (slug) => openTool(page, slug, 'main textarea');
const input = () => page.getByRole('textbox', { name: 'Text', exact: true });
const res = () => page.getByRole('textbox', { name: 'Result', exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const settle = () => page.waitForTimeout(300);
const put = async (t) => {
  await input().fill(t);
  await settle();
  return (await res().count()) ? res().inputValue() : '';
};
const alertText = async () => ((await page.locator('[role=alert]').count()) ? page.locator('[role=alert]').first().innerText() : '');
const noWrap = async (g) => {
  const hs = await page.getByRole('group', { name: g, exact: true }).locator('label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  return Math.max(...hs) < 44;
};
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

// ---- Base64 (checked against Node's own Buffer)
const hello = 'Hello, wörld! 👋';
await open('base64-encoder');
eq(await put(hello), Buffer.from(hello).toString('base64'), 'Base64 of UTF-8 text');
await page.getByLabel('URL-safe (- and _)').check();
await page.getByLabel('Padding (=)').uncheck();
await settle();
eq(await res().inputValue(), Buffer.from(hello).toString('base64url'), 'URL-safe without padding');
await page.getByLabel('URL-safe (- and _)').uncheck();
await page.getByLabel('Padding (=)').check();
await page.getByLabel('Line break every 76').check();
const long = 'x'.repeat(200);
const wrapped = await put(long);
check(wrapped.split('\n').every((l) => l.length <= 76) && wrapped.replace(/\n/g, '') === Buffer.from(long).toString('base64'), 'line breaks every 76');
await page.getByLabel('Line break every 76').uncheck();
await page.locator('main input[type=file]').first().setInputFiles(fx('photo-small.jpg'));
await settle();
const jpg = readFileSync(fx('photo-small.jpg'));
eq(await res().inputValue(), jpg.toString('base64'), 'a dropped file is encoded byte for byte');
check(await page.locator('[data-file-note]').isVisible(), 'says the file is being encoded, not the text');
await page.getByLabel('As a data: URL').check();
await settle();
check((await res().inputValue()).startsWith('data:image/jpeg;base64,/9j/'), 'data: URL for the file');
await page.getByRole('button', { name: 'Use the text instead' }).click();
await settle();
eq(await res().inputValue(), Buffer.from(long).toString('base64'), 'back to the text box');
check(await noWrap('Direction'), 'direction labels on one line');

await open('base64-decoder');
eq(await put(Buffer.from(hello).toString('base64url')), hello, 'decodes URL-safe Base64 without padding');
eq(await put('SGVs\nbG8='), 'Hello', 'line breaks inside are fine');
await put('SGVsbG8$');
check((await alertText()).includes('“$” at position 8'), 'bad character is pointed at', await alertText());
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAHElEQVR4nGNgYGD4z0AEYBpVOKpwVOGowqGrEAAo/QH/T2c7tQAAAABJRU5ErkJggg==';
await put(`data:image/png;base64,${png}`);
check(await page.locator('[data-binary]').isVisible(), 'binary result offered as a file');
check((await page.locator('[data-binary]').innerText()).includes('PNG image'), 'recognises a PNG');
check((await page.locator('[data-binary] img').count()) === 1, 'shows the decoded picture');
const dl = page.waitForEvent('download');
await page.getByRole('button', { name: 'Save file' }).click();
const d = await dl;
await d.saveAs(out('dev-decoded.png'));
check(readFileSync(out('dev-decoded.png')).equals(Buffer.from(png, 'base64')) && d.suggestedFilename().endsWith('.png'), 'saved file is exactly the bytes', d.suggestedFilename());

// ---- URL
const q = 'name=Jane Doe & co/ä?';
await open('url-encoder');
eq(await put(q), encodeURIComponent(q), 'URL-encodes a value like encodeURIComponent');
await pick('Encode', 'Form (+)');
await settle();
eq(await res().inputValue(), encodeURIComponent(q).replace(/%20/g, '+'), 'form style uses +');
await pick('Encode', 'A whole URL');
eq(await put('https://example.com/a path/ä?x=1&y=2#top'), 'https://example.com/a%20path/%C3%A4?x=1&y=2#top', 'whole URL keeps : / ? & #');
await pick('Encode', 'A value');
eq(await put("it's (ok)!*"), 'it%27s%20%28ok%29%21%2A', 'strict: also encodes !\'()*');
await open('url-decoder');
eq(await put('%E2%82%AC+5%20off'), '€+5 off', 'decodes, + kept by default');
await page.getByLabel('+ means a space').check();
await settle();
eq(await res().inputValue(), '€ 5 off', '+ as space for form data');
await put('100% sure %E2%82 ok');
const urlInfo = await page.locator('main').innerText();
check((await res().inputValue()).startsWith('100% sure') && /broken sequence/.test(urlInfo), 'broken sequences kept and counted');

// ---- HTML
await open('html-encoder');
eq(await put('<a href="x">Tom & Jerry\'s</a>'), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;', 'escapes the five risky characters');
await pick('Encode', 'Non-ASCII too');
eq(await put('Café © 😀'), 'Caf&eacute; &copy; &#x1F600;', 'non-ASCII as names where they exist');
await pick('Write as', 'Decimal');
eq(await res().inputValue(), 'Caf&#233; &#169; &#128512;', 'or as decimal numbers');
await open('html-decoder');
eq(await put('&eacute;&#233;&#xE9; &hearts; &rarr; &NotARealName; &lt;b&gt;'), 'ééé ♥ → &NotARealName; <b>', 'decodes every named and numbered entity');

// ---- Hex
await open('hex-encoder');
eq(await put('Hi!'), '486921', 'hex bytes');
await pick('Between bytes', 'Space');
await pick('Before each', '0x');
await page.getByLabel('Capital letters').check();
await settle();
eq(await res().inputValue(), '0x48 0x69 0x21', 'spaces, 0x and capitals');
eq(await put('é'), '0xC3 0xA9', 'UTF-8 bytes for é');
await open('hex-decoder');
eq(await put('48:69:21'), 'Hi!', 'reads colon-separated hex');
eq(await put('\\x48\\x69'), 'Hi', 'reads \\x hex');
await put('48692');
check((await alertText()).includes("don't split evenly"), 'odd number of digits is explained', await alertText());

// ---- Binary, decimal, octal
await open('binary-converter');
eq(await put('Hi'), '01001000 01101001', 'text to binary');
eq(await put('01001000 01101001 00100001'), 'Hi!', 'binary back to text (auto)');
eq(await put('010010000110100100100001'), 'Hi!', 'binary with no gaps');
await pick('One number per', 'Character');
eq(await put('€'), '0010000010101100', 'per character: one number for €');
check(await noWrap('One number per'), 'unit labels on one line');
await open('ascii-converter');
eq(await put('Hi!'), '72 105 33', 'character codes');
eq(await put('72, 105, 33'), 'Hi!', 'codes back to text');
eq(await put('é'), '195 169', 'per byte: é is two codes');
await pick('One number per', 'Character');
eq(await put('é'), '233', 'per character: é is 233');
await open('octal-converter');
eq(await put('Hi'), '110 151', 'octal codes');
eq(await put('110 151'), 'Hi', 'octal back to text');

// ---- Unicode escapes and code points
const cafe = 'Café ☕ 😀';
await open('unicode-escape-converter');
eq(await put(cafe), 'Caf\\u00E9 \\u2615 \\uD83D\\uDE00', 'JS escapes, emoji as a pair');
await pick('Style', '\\u{…}');
eq(await res().inputValue(), 'Caf\\u{E9} \\u{2615} \\u{1F600}', 'ES6 escapes');
await pick('Style', 'Python');
eq(await res().inputValue(), 'Caf\\u00E9 \\u2615 \\U0001F600', 'Python escapes');
await pick('Style', 'JS / JSON');
eq(await put('Caf\\u00e9\\n\\u{1F600}&#x41;\\uD83D\\uDE00'), 'Café\n😀A😀', 'reads mixed escapes back (auto)');
await open('code-point-converter');
eq(await put('Hi😀'), 'U+0048 U+0069 U+1F600', 'code points');
eq(await put('U+48 U+1F600'), 'H😀', 'code points back to text');
await pick('Format', '65');
await pick('Direction', 'Encode');
eq(await put('Hi'), '72 105', 'decimal code points');

// ---- Base32 (RFC 4648 test vectors)
await open('base32');
eq(await put('foobar'), 'MZXW6YTBOI======', 'Base32 of foobar');
eq(await put('MZXW6YTBOI======'), 'foobar', 'Base32 back (auto)');
await pick('Direction', 'Encode');
await pick('Alphabet', 'Hex');
eq(await put('foobar'), 'CPNMUOJ1E8======', 'Base32hex');
await pick('Alphabet', 'Crockford');
eq(await res().inputValue(), 'CSQPYRK1E8', 'Crockford, no padding');
await pick('Direction', 'Decode');
eq(await put('csqp-yrk1-e8'), 'foobar', 'Crockford reads lower case and hyphens');

// ---- ROT
await open('rot13');
eq(await put('Hello, World'), 'Uryyb, Jbeyq', 'ROT13');
eq(await put('Uryyb, Jbeyq'), 'Hello, World', 'ROT13 twice gives the text back');
await pick('Cipher', 'ROT47');
eq(await put('Hello'), 'w6==@', 'ROT47');
await pick('Cipher', 'ROT18');
eq(await put('abc123'), 'nop678', 'ROT18 shifts digits too');
await pick('Cipher', 'Any shift');
await page.getByRole('slider', { name: 'Shift' }).fill('3');
eq(await put('abc xyz'), 'def abc', 'shift of 3');
await pick('Direction', 'Back');
await settle();
eq(await res().inputValue(), 'xyz uvw', 'shift back');

// ---- Morse
await open('morse-code-translator');
eq(await put('SOS help'), '... --- ... / .... . .-.. .--.', 'text to Morse');
eq(await put('... --- ... / .... . .-.. .--.'), 'SOS HELP', 'Morse back to text (auto)');
eq(await put('·−·· −−−'), 'LO', 'reads · and − too');
await put('.-.-.-.-.- ...');
check((await res().inputValue()) === '?S', 'unknown codes become ?');
await pick('Direction', 'To Morse');
await pick('Write dots as', '· and −');
eq(await put('Hi'), '···· ··', 'writes · and −');
const wav = page.waitForEvent('download');
await page.getByRole('button', { name: 'Save .wav' }).click();
const w = await wav;
await w.saveAs(out('dev-morse.wav'));
const wb = readFileSync(out('dev-morse.wav'));
check(wb.subarray(0, 4).toString() === 'RIFF' && wb.subarray(8, 12).toString() === 'WAVE' && wb.length > 10000, 'saves a WAV file', `${wb.length}`);
await page.getByRole('button', { name: 'Play' }).click();
await page.waitForFunction(() => document.querySelector('[data-lamp]')?.getAttribute('data-lamp') === 'on', null, { timeout: 5000 }).then(() => check(true, 'the light blinks while playing'), () => check(false, 'the light blinks while playing'));
await page.getByRole('button', { name: 'Stop' }).click();

// ---- Unicode inspector
await open('unicode-character-inspector');
await input().fill('pаypal​.com 한一‮😀');
await page.waitForSelector('[data-char="0430"] [data-name]');
await page.waitForTimeout(600);
const nameOf = (hex) => page.locator(`[data-char="${hex}"] [data-name]`).first().innerText();
eq(await nameOf('0430'), 'CYRILLIC SMALL LETTER A', 'names a Cyrillic letter');
check((await page.locator('[data-char="0430"] [data-warn]').innerText()).includes('Latin'), 'warns it looks Latin');
eq(await nameOf('D55C'), 'HANGUL SYLLABLE HAN', 'Hangul names are worked out');
eq(await nameOf('4E00'), 'CJK UNIFIED IDEOGRAPH-4E00', 'CJK names are worked out');
eq(await nameOf('1F600'), 'GRINNING FACE', 'emoji name');
check((await page.locator('[data-char="202E"] [data-warn]').innerText()).includes('direction'), 'flags direction-changing characters');
check((await page.locator('[data-char="200B"] [data-warn]').innerText()) === 'Invisible', 'flags a zero-width space');
await page.getByLabel('Only unusual characters').check();
await settle();
eq(await page.locator('[data-char]').count(), 3, 'only the 3 unusual ones when asked');
const stat = async (k) => (await page.locator(`[data-stat="${k}"]`).innerText()).split('\n')[1];
eq(await stat('UTF-16 units'), '17', 'counts UTF-16 units (emoji is 2)');

await finish(browser, errors);
