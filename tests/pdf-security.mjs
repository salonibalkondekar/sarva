import { start, openTool, upload, action, check, finish, out } from './lib.mjs';
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument } from '@cantoo/pdf-lib';

const { browser, page, errors } = await start();

async function opens(path, password) {
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), password, verbosity: 0, isEvalSupported: false });
  try {
    const doc = await task.promise;
    const p = await doc.getPermissions();
    const perms = p ? [...p] : null;
    const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => i.str).join(' ');
    await task.destroy();
    return { ok: true, perms, text };
  } catch (e) {
    await task.destroy().catch(() => {});
    return { ok: false, err: e.name };
  }
}
async function encrypted(path) {
  try {
    await PDFDocument.load(readFileSync(path));
    return false;
  } catch {
    return true;
  }
}
const pw = (label) => page.locator('label', { hasText: label }).locator('input').first();

// Protect
await openTool(page, 'protect-pdf');
await upload(page, 'sample.pdf');
await pw('Password to open').fill('tiger-77-Moon');
await pw('Type it again').fill('tiger-77-Moo');
await page.locator('#tool-actions button').click();
check(await page.locator('[role=alert]').innerText().then((t) => /different/.test(t)), 'protect refuses mismatched passwords');
await pw('Type it again').fill('tiger-77-Moon');
await page.getByLabel('Copy text and pictures').uncheck();
await page.screenshot({ path: out('protect.png'), caret: 'initial' });
let r = await action(page, 'Protect PDF');
let o = await opens(r.path);
check(!o.ok && o.err === 'PasswordException', 'protected PDF needs a password', JSON.stringify(o));
o = await opens(r.path, 'tiger-77-Moon');
check(o.ok && o.text.includes('Page 1'), 'protected PDF opens with the password');
check(o.ok && o.perms && !o.perms.includes(16) && o.perms.includes(4), 'copy blocked, print allowed', JSON.stringify(o.perms));
const protectedPath = r.path;

// Unlock our protected file
await openTool(page, 'unlock-pdf');
await upload(page, protectedPath);
await pw('Password').fill('tiger-77-Moon');
await page.getByRole('button', { name: 'Open' }).click();
await page.waitForSelector('[data-lock-state="password"]');
r = await action(page, 'Unlock PDF');
o = await opens(r.path);
check(o.ok && o.text.includes('Page 1') && !(await encrypted(r.path)), 'unlocked copy opens without a password');
// Unlock owner-only restricted file, no password asked
await openTool(page, 'unlock-pdf');
await upload(page, 'restricted.pdf');
await page.waitForSelector('[data-lock-state="limits"]');
r = await action(page, 'Unlock PDF');
o = await opens(r.path);
check(o.ok && !o.perms && !(await encrypted(r.path)), 'restricted PDF unlocked without asking', JSON.stringify(o.perms));
// Not locked
await openTool(page, 'unlock-pdf');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-lock-state="none"]');
check(true, 'plain PDF is reported as not locked');

// Change password: locked.pdf (secret) → newpass
await openTool(page, 'change-pdf-password');
await upload(page, 'locked.pdf');
await pw('Password').fill('secret');
await page.getByRole('button', { name: 'Open' }).click();
await pw('New password').fill('newpass-123');
await pw('Type it again').fill('newpass-123');
r = await action(page, 'Save with new password');
check(!(await opens(r.path, 'secret')).ok, 'old password no longer works');
o = await opens(r.path, 'newpass-123');
check(o.ok && o.text.includes('Page 1'), 'new password works');
check(o.ok && o.perms && !o.perms.includes(16), 'limits kept', JSON.stringify(o.perms));
// Remove password
await page.getByLabel('Remove the password').check();
await page.getByLabel('Keep the current limits').uncheck();
r = await action(page, 'Save with new password');
o = await opens(r.path);
check(o.ok && !(await encrypted(r.path)), 'password removed');

// Restrict
await openTool(page, 'restrict-pdf-permissions');
await upload(page, 'sample.pdf');
await pw('Owner password').fill('boss-pass');
await pw('Type it again').fill('boss-pass');
await page.screenshot({ path: out('restrict.png'), caret: 'initial' });
r = await action(page, 'Apply limits');
o = await opens(r.path);
check(o.ok && o.text.includes('Page 1'), 'restricted PDF opens without a password');
check(o.ok && o.perms && !o.perms.includes(16) && !o.perms.includes(8) && o.perms.includes(4) && (await encrypted(r.path)), 'restricted PDF is encrypted with limits', JSON.stringify(o.perms));

await page.click('[data-theme-set="dark"]');
await openTool(page, 'protect-pdf');
await upload(page, 'sample.pdf');
await pw('Password to open').fill('abc');
await page.screenshot({ path: out('protect-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

await finish(browser, errors);
