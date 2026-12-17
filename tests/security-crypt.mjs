// Security & Privacy: encrypt and decrypt files and text, and file fingerprints.
// Everything Sarva locks is opened again with the reference age library in Node, and
// files locked by that library and by the real openssl program are opened in Sarva.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { Decrypter, armor } from 'age-encryption';
import { BlobReader, ZipReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { start, BASE, action, check, finish, out } from './lib.mjs';

const sx = (n) => decodeURIComponent(new URL(`./fixtures/security/${n}`, import.meta.url).pathname);
const PASS = 'correct horse battery staple';
const KEYFILE = readFileSync(sx('key.txt'), 'utf8');
const SECRET = KEYFILE.match(/AGE-SECRET-KEY-1\S+/)[0];
const RECIPIENT = readFileSync(sx('recipient.txt'), 'utf8').trim();
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

async function ageOpen(bytes, { pass, key } = {}) {
  const d = new Decrypter();
  if (pass) d.addPassphrase(pass);
  if (key) d.addIdentity(key);
  return d.decrypt(bytes);
}
async function unzip(path) {
  const r = new ZipReader(new BlobReader(new Blob([readFileSync(path)])));
  const out = {};
  for (const e of await r.getEntries()) if (!e.directory) out[e.filename] = await e.getData(new Uint8ArrayWriter());
  await r.close();
  return out;
}

const { browser, page, errors } = await start();
const panel = () => page.locator('aside[aria-label]');
const seg = (legend, label) => panel().locator('fieldset', { hasText: legend }).locator('label', { hasText: label }).first().click();
const field = (label) => panel().getByLabel(label, { exact: true }).and(page.locator('input:not([type=radio]), textarea'));
const fill = async (label, v) => field(label).fill(v);
const open = async (slug, files) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForSelector('main input[type=file]', { state: 'attached' });
  if (files) await page.locator('main input[type=file]').first().setInputFiles(files);
};
const primary = () => page.locator('#tool-actions .btn-primary');

// ── Encrypt File ──
await open('encrypt-file', [sx('photo.jpg'), sx('letter.txt')]);
await page.waitForSelector('[data-files]');
check((await page.locator('[data-count]').textContent()).startsWith('2 files'), 'encrypt file: lists the files');
await fill('Password', PASS);
await fill('Repeat password', 'something else');
check(await primary().isDisabled() && (await page.locator('[data-problem]').textContent()).includes('don’t match'), 'encrypt file: passwords that differ block locking');
await fill('Repeat password', PASS);
await page.screenshot({ path: out('security/encrypt-file.png') });
{
  const { path } = await action(page, 'Lock 2 files', 'locked-two.zip');
  const z = await unzip(path);
  const photo = await ageOpen(z['photo.jpg.age'], { pass: PASS });
  const letter = await ageOpen(z['letter.txt.age'], { pass: PASS });
  check(same(photo, readFileSync(sx('photo.jpg'))) && same(letter, readFileSync(sx('letter.txt'))), 'encrypt file: each file locked; the age library opens both');
  check((await ageOpen(z['photo.jpg.age'], { pass: 'wrong' }).then(() => 'opened', () => 'refused')) === 'refused', 'encrypt file: a wrong password does not open it');
}
await seg('Several files', 'All in one');
await seg('Save as', 'Text');
{
  const { path } = await action(page, 'Lock and save', 'together.zip.age');
  const text = readFileSync(path, 'utf8');
  const zip = await ageOpen(armor.decode(text.trim()), { pass: PASS });
  writeFileSync(out('together.zip'), zip);
  const z = await unzip(out('together.zip'));
  check(text.startsWith('-----BEGIN AGE ENCRYPTED FILE-----') && same(z['photo.jpg'], readFileSync(sx('photo.jpg'))) && same(z['letter.txt'], readFileSync(sx('letter.txt'))), 'encrypt file: all in one, as pasteable text, holds both files');
}
await panel().getByRole('button', { name: 'Make one for me' }).click();
await page.waitForTimeout(300);
{
  const made = await field('Password').inputValue();
  check(made.split('-').length === 6 && (await panel().getByLabel('Repeat password').inputValue()) === made && (await panel().locator('[data-pass-strength]').textContent()).includes('Strong'), 'encrypt file: "Make one for me" fills a 6-word password', made);
}
await seg('Lock with', 'Their age key');
await panel().getByLabel('Their public keys, one per line').fill(`# Sam\n${RECIPIENT}\n`);
await seg('Several files', 'Each on its own');
await seg('Save as', 'File');
await page.getByRole('button', { name: 'Remove letter.txt' }).click();
check((await panel().locator('[data-key-count]').textContent()) === '1 key found', 'encrypt file: finds the key among comments');
{
  const { path } = await action(page, 'Lock and save', 'photo-key.jpg.age');
  check(same(await ageOpen(readFileSync(path), { key: SECRET }), readFileSync(sx('photo.jpg'))), 'encrypt file: locked for a public key; only the secret key opens it');
}

// ── Decrypt File ──
await open('decrypt-file', [sx('notes.md.age')]);
await page.waitForSelector('[data-kind]');
await page.waitForFunction(() => !document.querySelector('[data-kind]').textContent.includes('Checking'));
check((await page.locator('[data-kind]').textContent()) === 'age · password', 'decrypt file: sees a password-locked age file');
await fill('Password', 'not it');
await primary().click();
await page.waitForSelector('aside[aria-label] [role=alert]', { timeout: 30000 });
check((await panel().locator('[role=alert]').textContent()).includes('doesn’t open this file'), 'decrypt file: wrong password says so');
await fill('Password', PASS);
{
  const { path, name } = await action(page, 'Unlock and save', 'notes-unlocked.md');
  check(name === 'notes.md' && same(readFileSync(path), readFileSync(sx('notes.md'))), 'decrypt file: opens a file the age library locked, under its own name');
}
await open('decrypt-file', [sx('photo.jpg.age')]);
await page.waitForFunction(() => document.querySelector('[data-kind]')?.textContent.includes('key'));
check((await page.locator('[data-kind]').textContent()) === 'age · one age key' && (await panel().getByLabel('Your secret key').count()) === 1, 'decrypt file: a key-locked file asks for the secret key');
await panel().getByLabel('Key file').setInputFiles(sx('key.txt'));
await page.waitForTimeout(200);
{
  const { path } = await action(page, 'Unlock and save', 'photo-unlocked.jpg');
  check(same(readFileSync(path), readFileSync(sx('photo.jpg'))), 'decrypt file: key file loaded, photo opens exactly');
}
await open('decrypt-file', [sx('damaged.md.age')]);
await page.waitForFunction(() => document.querySelector('[data-kind]')?.textContent.includes('password'));
await fill('Password', PASS);
await primary().click();
await page.waitForSelector('aside[aria-label] [role=alert]', { timeout: 30000 });
check((await panel().locator('[role=alert]').textContent()).includes('changed or damaged'), 'decrypt file: a damaged file is refused, not half-opened', await panel().locator('[role=alert]').textContent());
await open('decrypt-file', [sx('letter-pbkdf2.txt.enc'), sx('letter-iter250k.txt.enc'), sx('letter-old-sha256.txt.enc'), sx('letter-old-md5.txt.enc'), sx('letter.txt')]);
await page.waitForFunction(() => [...document.querySelectorAll('[data-kind]')].every((e) => !e.textContent.includes('Checking')));
{
  const kinds = await page.locator('[data-kind]').allTextContents();
  check(kinds.filter((k) => k === 'OpenSSL · password').length === 4 && kinds[4].startsWith('Not a locked'), 'decrypt file: sees OpenSSL files and skips a plain one');
}
await fill('Password', PASS);
await panel().getByLabel('OpenSSL rounds (-iter)').fill('250000');
await page.screenshot({ path: out('security/decrypt-file.png') });
{
  const { path } = await action(page, 'Unlock 4 files', 'openssl.zip');
  const z = await unzip(path);
  const want = readFileSync(sx('letter.txt'));
  const names = Object.keys(z).sort();
  check(names.length === 4 && names.every((n) => same(z[n], want)), 'decrypt file: opens all four kinds of openssl enc file', names.join(','));
}
// Sarva → Sarva, all-in-one ZIP, then straight to the ZIP Extractor.
await open('decrypt-file', [out('together.zip.age')]);
await page.waitForFunction(() => document.querySelector('[data-kind]')?.textContent.includes('age text'));
await fill('Password', PASS);
await action(page, 'Unlock and save', 'together-unlocked.zip');
await panel().getByRole('button', { name: /Open together\.zip in ZIP Extractor/ }).click();
await page.waitForURL(/zip-extractor/);
await page.waitForSelector('[data-summary]', { timeout: 15000 });
check(/2 files/.test(await page.locator('[data-summary]').textContent()), 'decrypt file: a locked ZIP opens straight in the ZIP Extractor');

// ── Encrypt Text / Decrypt Text ──
await page.goto(`${BASE}/tools/encrypt-text/`);
await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Hello, world 🌍 — ünïcödé');
await fill('Password', PASS);
await fill('Repeat password', PASS);
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
const block = await page.getByLabel('Result').inputValue();
check(block.startsWith('-----BEGIN AGE ENCRYPTED FILE-----') && new TextDecoder().decode(await ageOpen(armor.decode(block), { pass: PASS })) === 'Hello, world 🌍 — ünïcödé', 'encrypt text: a standard age text block the library opens');
await page.screenshot({ path: out('security/encrypt-text.png') });
await seg('Write as', 'One line');
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
const line = await page.getByLabel('Result').inputValue();
check(/^[A-Za-z0-9+/]+=*$/.test(line) && new TextDecoder().decode(await ageOpen(Buffer.from(line, 'base64'), { pass: PASS })) === 'Hello, world 🌍 — ünïcödé', 'encrypt text: one line of Base64');

await page.goto(`${BASE}/tools/decrypt-text/`);
const msg = readFileSync(sx('message.txt'), 'utf8');
await page.getByLabel('Locked text').fill(msg.replace(/\n/g, ' '));
await fill('Password', 'wrong');
await primary().click();
await page.waitForSelector('[role=alert]', { timeout: 30000 });
check((await page.locator('[role=alert]').textContent()).includes('doesn’t open'), 'decrypt text: wrong password says so');
await fill('Password', PASS);
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
check((await page.getByLabel('Result').inputValue()) === 'Meet at the old bridge at noon.', 'decrypt text: opens a block even after a chat squashed its lines');
await page.getByLabel('Locked text').fill(line);
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
check((await page.getByLabel('Result').inputValue()) === 'Hello, world 🌍 — ünïcödé', 'decrypt text: opens the one-line form too');
// For a key, both ways in the browser.
await page.goto(`${BASE}/tools/encrypt-text/`);
await page.getByRole('textbox', { name: 'Text', exact: true }).fill('for your eyes only');
await seg('Lock with', 'Their age key');
await panel().getByLabel('Their public keys, one per line').fill(RECIPIENT);
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
const forKey = await page.getByLabel('Result').inputValue();
await page.goto(`${BASE}/tools/decrypt-text/`);
await page.getByLabel('Locked text').fill(forKey);
await seg('Open with', 'My age key');
await panel().getByLabel('Your secret key').fill(SECRET);
await primary().click();
await page.waitForFunction(() => document.querySelector('textarea[aria-label=Result]')?.value.length > 0, null, { timeout: 30000 });
check((await page.getByLabel('Result').inputValue()) === 'for your eyes only', 'encrypt/decrypt text: with a key pair');

// ── File Hash ──
const files = ['photo.jpg', 'letter.txt', 'notes.md'];
await open('file-hash', files.map(sx));
await page.waitForFunction(() => document.querySelectorAll('[data-hex]').length === 6 && [...document.querySelectorAll('[data-hex]')].every((e) => e.textContent !== '…'), null, { timeout: 30000 });
const hexOf = (file, algo) => page.locator(`[data-file="${file}"] [data-sum="${algo}"] [data-hex]`).textContent();
const node = (algo, f) => createHash(algo).update(readFileSync(sx(f))).digest('hex');
check((await hexOf('photo.jpg', 'sha256')) === node('sha256', 'photo.jpg') && (await hexOf('letter.txt', 'md5')) === node('md5', 'letter.txt'), 'file hash: SHA-256 and MD5 match Node');
for (const a of ['CRC-32', 'SHA-1', 'SHA-384', 'SHA-512', 'SHA3-256', 'BLAKE2b-512', 'BLAKE3']) await panel().getByRole('button', { name: a, exact: true }).click();
await page.locator('input[aria-label="Choose files"]').setInputFiles({ name: 'empty.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) });
await page.waitForFunction(() => document.querySelectorAll('[data-hex]').length === 36 && [...document.querySelectorAll('[data-hex]')].every((e) => e.textContent !== '…'), null, { timeout: 30000 });
{
  let ok = true;
  const bad = [];
  for (const f of files) {
    for (const [algo, nodeAlgo] of [['sha1', 'sha1'], ['sha384', 'sha384'], ['sha512', 'sha512'], ['sha3_256', 'sha3-256'], ['blake2b', 'blake2b512']]) {
      if ((await hexOf(f, algo)) !== node(nodeAlgo, f)) (ok = false), bad.push(`${f}:${algo}`);
    }
    if ((await hexOf(f, 'crc32')) !== crc32(readFileSync(sx(f))).toString(16).padStart(8, '0')) (ok = false), bad.push(`${f}:crc32`);
  }
  check(ok, 'file hash: SHA-1, SHA-384, SHA-512, SHA3-256, BLAKE2b and CRC-32 all match Node', bad.join(' '));
  check((await hexOf('empty.bin', 'blake3')) === 'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262', 'file hash: BLAKE3 matches the published value');
}
await panel().getByLabel('Check a checksum').fill(`SHA256 (photo.jpg) = ${node('sha256', 'photo.jpg')}`);
check((await panel().locator('[data-check]').textContent()) === 'Matches the SHA-256 of photo.jpg' && (await page.locator('[data-file="photo.jpg"] [data-sum="sha256"]').getAttribute('class')).includes('bg-accent-soft'), 'file hash: a pasted checksum is found and marked');
await panel().getByLabel('Check a checksum').fill('d41d8cd98f00b204e9800998ecf8427f0');
await panel().getByLabel('Check a checksum').fill('ffffffffffffffffffffffffffffffff');
check((await panel().locator('[data-check]').textContent()).includes('No file here'), 'file hash: an unknown checksum says no match');
await panel().getByLabel('Check a checksum').fill('');
await panel().getByLabel('Checksum list').setInputFiles(sx('SHA256SUMS'));
await page.waitForSelector('[data-list-verdict]');
check(
  (await page.locator('[data-file="photo.jpg"] [data-verdict]').getAttribute('data-verdict')) === 'ok' &&
    (await page.locator('[data-file="letter.txt"] [data-verdict]').getAttribute('data-verdict')) === 'ok' &&
    (await page.locator('[data-file="notes.md"] [data-verdict]').getAttribute('data-verdict')) === 'bad' &&
    (await page.locator('[data-file="empty.bin"] [data-verdict]').getAttribute('data-verdict')) === 'none' &&
    (await panel().locator('[data-list-verdict]').textContent()) === '2 matches, 1 different, 1 listed but not added' &&
    (await page.locator('[data-missing]').textContent()).includes('missing.bin'),
  'file hash: checks files against a SHA256SUMS list from shasum',
  await panel().locator('[data-list-verdict]').textContent(),
);
await page.screenshot({ path: out('security/file-hash.png') });
await page.getByRole('button', { name: 'Remove empty.bin' }).click();
{
  const { path } = await action(page, 'Save checksums', 'CHECKSUMS.txt');
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  writeFileSync(out('sha256-only.txt'), lines.filter((l) => l.startsWith('SHA256 ')).join('\n') + '\n');
  let verified = '';
  try {
    verified = execFileSync('shasum', ['-a', '256', '-c', out('sha256-only.txt')], { cwd: sx(''), encoding: 'utf8' });
  } catch (e) {
    verified = String(e.stdout);
  }
  check(lines.length === 27 && (verified.match(/: OK/g) || []).length === 3, 'file hash: saved checksums pass "shasum -c"', verified.trim());
}
{
  const dl = page.waitForEvent('download');
  await panel().getByRole('button', { name: 'Save table' }).click();
  const path = out('checksums.csv');
  await (await dl).saveAs(path);
  const csv = readFileSync(path, 'utf8').trim().split('\n');
  check(csv.length === 4 && csv[0] === 'file,bytes,CRC-32,MD5,SHA-1,SHA-256,SHA-384,SHA-512,SHA3-256,BLAKE2b-512,BLAKE3', 'file hash: table saved as CSV', csv[0]);
}

await finish(browser, errors);
