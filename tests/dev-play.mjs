import { readFileSync } from 'node:fs';
import { start, openTool, check, finish, action } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const settle = (ms = 400) => page.waitForTimeout(ms);
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const consoleText = () => page.locator('[data-console]').innerText();
const waitLog = (text, timeout = 8000) => page.locator('[data-console]').getByText(text).first().waitFor({ timeout });
const frame = () => page.frameLocator('[data-preview]');
const editor = (label) => page.getByRole('textbox', { name: label, exact: true });

// ---- HTML playground
await openTool(page, 'html-playground', 'main textarea');
await frame().locator('h1').waitFor();
eq(await frame().locator('h1').innerText(), 'Hello', 'preview shows the page');
await frame().locator('#go').click();
await waitLog('click 1');
check(true, 'page console reaches the console pane');
await pick('Editing', 'JavaScript');
const js = editor('JavaScript code');
await js.fill(
  [
    "console.log({ a: 1, b: [1, 2], s: 'x' }, new Set([1]));",
    "try { parent.document.title; console.log('parent open') } catch (e) { console.log('parent blocked') }",
    "try { localStorage.length; console.log('storage open') } catch (e) { console.log('storage blocked') }",
    "console.warn('careful');",
    "setTimeout(() => { throw new Error('boom') });",
  ].join('\n'),
);
await waitLog('boom');
const out = await consoleText();
check(out.includes("{ a: 1, b: [1, 2], s: \"x\" } Set(1) {1}"), 'objects shown readably', out);
check(out.includes('parent blocked'), 'preview cannot reach this page');
check(out.includes('storage blocked'), 'preview cannot reach saved data');
check((await page.locator('[data-line="warn"]').count()) === 1 && (await page.locator('[data-line="error"]').count()) === 1, 'warnings and errors marked');
await pick('Editing', 'CSS');
await editor('CSS code').fill('h1 { color: rgb(200, 0, 0); }');
await settle(900);
eq(await frame().locator('h1').evaluate((e) => getComputedStyle(e).color), 'rgb(200, 0, 0)', 'CSS applied live');
await pick('Preview width', 'Phone');
eq(await page.locator('[data-preview]').evaluate((e) => e.getBoundingClientRect().width), 375, 'phone width');
await page.getByText('Run as I type').click();
await pick('Editing', 'HTML');
await editor('HTML code').fill('<h1>Changed</h1>');
await settle(900);
eq(await frame().locator('h1').innerText(), 'Hello', 'waits for Run when live is off');
await page.locator('#tool-actions').getByRole('button', { name: 'Run' }).click();
await settle(400);
eq(await frame().locator('h1').innerText(), 'Changed', 'Run updates the preview');
// editor keys
await editor('HTML code').fill('<ul>');
await editor('HTML code').press('End');
await editor('HTML code').press('Enter');
await page.keyboard.type('<li>a</li>');
eq(await editor('HTML code').inputValue(), '<ul>\n  <li>a</li>', 'Enter after an opening tag indents');
await editor('HTML code').press('ControlOrMeta+a');
await editor('HTML code').press('Tab');
eq(await editor('HTML code').inputValue(), '  <ul>\n    <li>a</li>', 'Tab indents the selected lines');
await editor('HTML code').press('Shift+Tab');
eq(await editor('HTML code').inputValue(), '<ul>\n  <li>a</li>', 'Shift+Tab outdents');
const page1 = await action(page, 'Save .html');
const saved = readFileSync(page1.path, 'utf8');
check(saved.includes('<style>') && saved.includes('<ul>') && !saved.includes('__sarva'), 'saved page is clean HTML', saved.slice(0, 200));
// a full document keeps its own head
await editor('HTML code').fill('<!DOCTYPE html><html><head><title>T</title></head><body><h1>Doc</h1></body></html>');
await page.locator('#tool-actions').getByRole('button', { name: 'Run' }).click();
await settle(400);
eq(await frame().locator('h1').evaluate((e) => getComputedStyle(e).color), 'rgb(200, 0, 0)', 'CSS injected into a full document');

// ---- CSS playground
await openTool(page, 'css-playground', 'main textarea');
check(await page.getByRole('radio', { name: 'CSS' }).isChecked(), 'starts on CSS');
await frame().locator('.dot').first().waitFor();
eq(await frame().locator('.dot').count(), 3, 'demo markup shown');
eq(await page.locator('[data-console]').count(), 0, 'no console until something logs');
await editor('CSS code').fill('.dot { width: 40px; height: 40px; background: navy; }');
await settle(900);
eq(await frame().locator('.dot').first().evaluate((e) => e.getBoundingClientRect().width), 40, 'CSS edit applied');

// ---- JavaScript playground
await openTool(page, 'javascript-playground', 'main textarea');
await waitLog('Top-level await works too.');
check((await consoleText()).includes('Average age: 31'), 'sample runs');
eq(await page.locator('[data-console] table tbody tr').count(), 3, 'console.table drawn as a table');
const code = editor('JavaScript code');
await code.fill("const a = 1;\nconst b = null;\nconsole.log(b.x);");
await waitLog('TypeError');
check((await consoleText()).includes('(line 3)'), 'error points at the right line', await consoleText());
await code.fill(
  [
    "console.log(typeof localStorage, typeof document);",
    "try { indexedDB.open('x'); console.log('idb open') } catch (e) { console.log('idb blocked') }",
    "console.count(); console.count();",
    "console.assert(1 === 2, 'maths');",
    "return 6 * 7;",
  ].join('\n'),
);
await waitLog('default: 2');
const j = await consoleText();
check(j.includes('undefined undefined'), 'no page or storage in the runner');
check(j.includes('idb blocked'), 'no database access in the runner', j);
check(j.includes('Assertion failed maths'), 'console.assert');
check((await page.locator('[data-line="result"]').innerText()).includes('42'), 'returned value shown');
await code.fill('while (true) {}');
await page.locator('[data-status="stopped"]').waitFor({ timeout: 9000 });
check((await page.locator('[data-status]').innerText()).includes('Stopped after 5 s'), 'endless loop stopped');
await page.getByText('Run as I type').click();
await code.fill("console.log('manual')");
await settle(900);
check(!(await consoleText()).includes('manual'), 'waits when live is off');
await code.press('Control+Enter');
await waitLog('manual');
check(true, 'Ctrl+Enter runs');
await code.fill('setInterval(() => console.log("tick"), 50)');
await page.locator('#tool-actions').getByRole('button', { name: 'Run' }).click();
await waitLog('tick');
await page.locator('#tool-actions').getByRole('button', { name: 'Stop' }).click().catch(() => {});
const ticks = (await consoleText()).length;
await settle(400);
check((await consoleText()).length === ticks, 'Stop ends timers too');

// ---- Code to image
await openTool(page, 'code-to-image', 'main textarea');
await page.locator('[data-size]').waitFor();
eq(await page.locator('[data-lang]').getAttribute('data-lang'), 'typescript', 'TypeScript guessed');
const size = async () => (await page.locator('[data-size]').innerText()).split(' × ').map((n) => parseInt(n));
const [w2, h2] = await size();
const px = (x, y) => page.locator('[data-image]').evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
eq((await px(0, 0)).join(','), '15,118,110,255', 'gradient starts at the first colour');
await pick('Sharpness', '3×');
await settle(300);
const [w3] = await size();
eq(w3, Math.round((w2 / 2) * 3), '3× is half as big again as 2×');
await page.getByText('Line numbers').click();
await settle(300);
check((await size())[0] > w3, 'line numbers widen the image');
await page.getByRole('button', { name: 'None', exact: true }).click();
await settle(300);
eq((await px(0, 0))[3], 0, 'no background is see-through');
await page.getByRole('button', { name: 'Lagoon' }).click();
await page.getByLabel('Mark lines').fill('2-3');
await pick('Theme', 'GitHub Light');
await settle(500);
const png = await action(page, 'Save PNG');
const bytes = readFileSync(png.path);
eq(bytes.subarray(1, 4).toString(), 'PNG', 'PNG saved');
eq(bytes.readUInt32BE(16), (await size())[0], 'saved width matches the preview');
eq(png.name, 'greet.png', 'named after the title');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy image' }).click();
await page.getByRole('button', { name: 'Copied' }).waitFor();
const types = await page.evaluate(async () => (await navigator.clipboard.read())[0].types);
check(types.includes('image/png'), 'image copied to the clipboard');
await page.locator('[data-lang]').click();
await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Python', exact: true }).click();
await page.getByRole('textbox', { name: 'Code', exact: true }).fill('def add(a, b):\n    return a + b\n');
await settle(800);
eq(await page.locator('[data-lang]').getAttribute('data-lang'), 'python', 'language chosen by hand');
check((await page.locator('[data-lang]').innerText()).includes('Python') && !(await page.locator('[data-lang]').innerText()).includes('guessed'), 'not marked as a guess');

// the thrown 'boom' above is on purpose
for (let i = errors.length - 1; i >= 0; i--) if (/Error: boom/.test(errors[i])) errors.splice(i, 1);
await finish(browser, errors, 'dev-play');
