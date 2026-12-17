// Browser tests for the archive tools: ZIP Extractor, Extract RAR / 7z / TAR,
// Archive Browser and ZIP Creator. Needs: npm run dev, and the fixtures from
// tests/make-files-fixtures.mjs.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ZipReader, BlobReader, Uint8ArrayWriter, configure } from '@zip.js/zip.js';
import { start, openTool, upload, action, check, finish, fx } from './lib.mjs';

configure({ useWebWorkers: false });
const { browser, page, errors } = await start();

async function zipEntries(path, password) {
  const r = new ZipReader(new BlobReader(new Blob([readFileSync(path)])));
  const list = await r.getEntries();
  const out = {};
  for (const e of list) if (!e.directory) out[e.filename] = { enc: e.encrypted, data: () => e.getData(new Uint8ArrayWriter(), { password }) };
  return out;
}
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const sales = readFileSync(fx('project/data/sales.csv'));
const summary = () => page.locator('[data-summary]').textContent();

// ── ZIP Extractor ──
await openTool(page, 'zip-extractor');
await upload(page, 'project.zip');
await page.waitForSelector('[data-summary]');
check(/13 files/.test(await summary()), 'extractor: lists 13 files', await summary());
check((await page.locator('#tool-actions').getByRole('button', { name: 'Save all' }).count()) === 1, 'extractor: everything picked at first');
{
  const { path } = await action(page, 'Save all', 'x-all.zip');
  const e = await zipEntries(path);
  const names = Object.keys(e);
  check(names.length === 13 && names.includes('project/data/sales.csv'), 'extractor: Save all keeps 13 files with folders', names.slice(0, 3).join(','));
  check(same(await e['project/data/sales.csv'].data(), sales), 'extractor: unpacked bytes match the original');
}
await page.getByRole('button', { name: 'Pick none' }).click();
check(await page.locator('#tool-actions').getByRole('button', { name: /Save/ }).last().isDisabled(), 'extractor: nothing picked → save is off');
await page.getByLabel('Find files').fill('sales.csv');
await page.locator('[role=treeitem][data-path="project/data/sales.csv"] input[type=checkbox]').check();
check((await page.locator('[data-picked]').textContent()).includes('1 of 13'), 'extractor: search and tick one file');
{
  const { path, name } = await action(page, 'Save 1 file');
  check(name === 'sales.csv' && same(readFileSync(path), sales), 'extractor: one file saves directly, not zipped', name);
}
await page.getByLabel('Find files').fill('');
await page.locator('[role=treeitem][data-path="project/notes"] input[type=checkbox]').check();
await page.getByText('Keep folders').click();
{
  const { path } = await action(page, /Save 5 files/);
  const names = Object.keys(await zipEntries(path)).sort();
  check(names.length === 5 && names.every((n) => !n.includes('/')), 'extractor: ticking a folder picks its files; Keep folders off flattens', names.join(','));
}

// Locked ZIPs.
for (const f of ['locked-aes.zip', 'locked-zipcrypto.zip']) {
  await openTool(page, 'zip-extractor');
  await upload(page, f);
  await page.waitForSelector('[data-password]');
  check(await page.locator('#tool-actions').getByRole('button', { name: 'Save all' }).isDisabled(), `${f}: saving waits for the password`);
  await page.getByLabel('Password', { exact: true }).fill('wrong one');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.waitForSelector('[data-password] [role=alert]');
  check(true, `${f}: a wrong password is refused`);
  await page.getByLabel('Password', { exact: true }).fill('open sesame');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.waitForSelector('[data-password]', { state: 'detached' });
  const { path } = await action(page, 'Save all', `x-${f}`);
  const e = await zipEntries(path);
  check(Object.keys(e).length === 13 && same(await e['project/data/sales.csv'].data(), sales), `${f}: unlocks and unpacks every file`);
}

// Unsafe paths.
await openTool(page, 'zip-extractor');
await upload(page, 'zipslip.zip');
await page.waitForSelector('[data-summary]');
check((await page.locator('main').textContent()).includes('climb out of the folder'), 'zip-slip: warns about a path escaping the folder');
{
  const { path } = await action(page, 'Save all', 'x-slip.zip');
  const names = Object.keys(await zipEntries(path));
  check(names.length === 2 && names.every((n) => !n.includes('..')), 'zip-slip: saved paths stay inside', names.join(','));
}

// ── Extract RAR / 7z / TAR ──
for (const [f, expect] of [
  ['project.7z', 13],
  ['project.tar.gz', 13],
  ['project.tar', 13],
  ['sample.rar', 2],
]) {
  await openTool(page, 'extract-archive');
  await upload(page, f);
  await page.waitForSelector('[data-summary]', { timeout: 20000 });
  const { path } = await action(page, 'Save all', `x-${f}.zip`);
  const e = await zipEntries(path);
  const names = Object.keys(e);
  let ok = names.length === expect;
  if (expect === 13) ok = ok && same(await e['project/data/sales.csv'].data(), sales);
  if (f === 'sample.rar') ok = ok && Buffer.from(await e['test.txt'].data()).toString().startsWith('test text');
  check(ok, `${f}: unpacked and turned into a ZIP (${names.length} files)`, names.slice(0, 4).join(','));
}
for (const [f, name, test] of [
  ['sample5.rar', 'test.bin', (b) => b.length === 1200],
  ['notes.txt.gz', 'notes.txt', (b) => same(b, readFileSync(fx('notes.txt')))],
]) {
  await openTool(page, 'extract-archive');
  await upload(page, f);
  await page.waitForSelector('[data-summary]', { timeout: 20000 });
  const { path, name: got } = await action(page, 'Save 1 file');
  check(got === name && test(readFileSync(path)), `${f}: single file unpacked (${got})`);
}

// ── Archive Browser ──
await openTool(page, 'archive-browser');
await upload(page, 'project.zip');
await page.waitForSelector('[data-summary]');
check((await page.locator('[data-kinds]').textContent()).includes('Images 3'), 'browser: counts files by kind');
await page.locator('[role=treeitem][data-path="project/data"]').click();
await page.keyboard.press('ArrowRight');
await page.locator('[role=treeitem][data-path="project/data/sales.csv"]').click();
await page.waitForSelector('[data-preview=text]');
check((await page.locator('[data-preview=text]').textContent()).includes('Date,Region'), 'browser: text file preview');
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowDown');
check((await page.locator('[role=treeitem][aria-selected=true]').getAttribute('data-path')) === 'project/docs', 'browser: arrow keys move through the tree');
await page.getByLabel('Find files').fill('photo');
await page.locator('[role=treeitem][data-path="project/images/photo.jpg"]').click();
await page.waitForSelector('[data-preview=image]');
check(await page.locator('[data-preview=image]').evaluate((img) => img.complete && img.naturalWidth > 0), 'browser: picture preview');
{
  const { name, path } = await action(page, 'Save this file');
  check(name === 'photo.jpg' && same(readFileSync(path), readFileSync(fx('project/images/photo.jpg'))), 'browser: save the file in view');
}
await page.getByText('By size').click();
await page.getByLabel('Find files').fill('');
check((await page.locator('[role=treeitem]').nth(1).getAttribute('data-path')) === 'project/docs', 'browser: sort by size puts the biggest folder first');

await openTool(page, 'archive-browser');
await upload(page, 'nested.zip');
await page.waitForSelector('[data-summary]');
await page.locator('[role=treeitem][data-path="inner"]').click();
await page.keyboard.press('ArrowRight');
await page.locator('[role=treeitem][data-path="inner/project.zip"]').click();
await page.getByRole('button', { name: 'Open it' }).click();
await page.waitForSelector('[data-crumbs]');
check((await page.locator('[data-crumbs]').textContent()).includes('project.zip') && (await page.locator('[role=treeitem][data-path="project"]').count()) === 1, 'browser: opens an archive inside the archive');
await page.locator('[data-crumbs] button').first().click();
check((await page.locator('[role=treeitem][data-path="inner"]').count()) === 1, 'browser: back to the outer archive');

// ── ZIP Creator ──
await openTool(page, 'zip-creator');
await page.locator('input[aria-label="Choose folder"]').setInputFiles(fx('project'));
await page.waitForSelector('[data-count]');
check((await page.locator('[data-count]').textContent()).startsWith('13 files'), 'creator: a whole folder is added');
check((await page.getByLabel('Name').inputValue()) === 'project', 'creator: named after the folder');
{
  const { path, name } = await action(page, 'Make ZIP');
  const e = await zipEntries(path);
  check(name === 'project.zip' && Object.keys(e).length === 13 && same(await e['project/data/sales.csv'].data(), sales), 'creator: ZIP keeps folders and bytes', name);
}
await page.getByText('Lock with a password').click();
await page.locator('input[type=password]').fill('short');
check(await page.locator('#tool-actions').getByRole('button', { name: 'Make ZIP' }).isDisabled(), 'creator: refuses a password under 8 characters');
await page.locator('input[type=password]').fill('correct horse');
{
  const { path } = await action(page, 'Make ZIP', 'c-locked.zip');
  const e = await zipEntries(path, 'correct horse');
  const enc = Object.values(e).every((x) => x.enc);
  check(enc && same(await e['project/data/sales.csv'].data(), sales), 'creator: every file locked, opens with the password');
  let refused = false;
  try {
    await (await zipEntries(path, 'nope'))['project/README.md'].data();
  } catch {
    refused = true;
  }
  check(refused, 'creator: the wrong password does not open it');
}
await page.getByText('Lock with a password').click();
for (const [label, kind, list] of [['TAR.GZ', 'Make TAR.GZ', (p) => execFileSync('tar', ['-tzf', p], { encoding: 'utf8' })], ['TAR', 'Make TAR', (p) => execFileSync('tar', ['-tf', p], { encoding: 'utf8' })]]) {
  await page.locator('fieldset', { hasText: 'Kind' }).getByText(label, { exact: true }).click();
  const { path, name } = await action(page, kind).catch(async (e) => {
    console.log('ASIDE:', await page.locator('aside[aria-label=Archive]').innerText());
    throw e;
  });
  const files = list(path).trim().split('\n').filter((l) => !l.endsWith('/'));
  check(files.length === 13 && files.includes('project/data/sales.csv'), `creator: ${label} has all 13 files (${name})`, files.slice(0, 3).join(','));
}
await page.locator('[role=treeitem][data-path="project/big"]').hover();
await page.getByRole('button', { name: 'Remove big' }).click();
check((await page.locator('[data-count]').textContent()).startsWith('12 files'), 'creator: remove a folder from the list');

await finish(browser, errors, 'archives');
