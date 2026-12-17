import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { start, openTool, check, finish, action, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const settle = (ms = 300) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const lib = (path, fn, arg) => page.evaluate(async ([p, f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(await import(p), a), [path, fn.toString(), arg]);
const SVG = '/sarva/src/lib/design/svg.ts';
const open = async (slug) => {
  await openTool(page, slug, 'main');
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:design')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector('main input[type=file]', { state: 'attached' });
  await settle(500);
};
const files = async (paths) => page.locator('main input[type=file]').first().setInputFiles(paths);
const sample = async () => {
  await page.getByRole('button', { name: 'Use a sample' }).click();
  await settle(600);
};
/** Decode a saved picture in the page: size and some pixels. */
const picture = (path, pts = []) =>
  page.evaluate(
    async ([b64, type, pts]) => {
      const img = new Image();
      img.src = `data:${type};base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return { w: img.width, h: img.height, px: pts.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]) };
    },
    [readFileSync(path).toString('base64'), path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.webp') ? 'image/webp' : 'image/png', pts],
  );

// ---- fixtures
const write = (name, text) => (writeFileSync(out(name), text), out(name));
const ICON = write('icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" stroke="#0f766e" stroke-width="2"/></svg>');
const RISKY = write(
  'risky.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" onload="top.document.title='HACKED'">
  <style>@import url(https://example.com/x.css); .a { fill: purple }</style>
  <script>top.document.title = 'HACKED'; fetch('https://example.com/steal')</script>
  <rect class="a" width="200" height="100" onclick="alert(1)"/>
  <image href="https://example.com/track.png" width="10" height="10"/>
  <foreignObject width="50" height="50"><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>
  <a xlink:href="javascript:alert(1)"><circle cx="50" cy="50" r="10" fill="gold"/></a>
  <use href="#local"/>
</svg>`,
);
const BROKEN = write('broken.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"></svg>');
const NONS = write('no-ns.svg', '<svg width="10" height="10"><rect width="10" height="10"/></svg>');
const NOTSVG = write('notes.txt', 'just text');
const SAMPLE = await (async () => {
  await open('svg-viewer');
  return lib('/sarva/src/tools/design-svg/common.tsx', (m) => m.SAMPLE);
})();
const HILLS = write('hills.svg', SAMPLE);
const SVGZ = out('hills-zipped.svgz');
writeFileSync(SVGZ, gzipSync(Buffer.from(SAMPLE)));
const title = await page.title();

// ---- library
const errs = await lib(SVG, (m) =>
  ['', 'hello', '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>', '<svg width="1"/>', '<?xml version="1.0"?><html><svg xmlns="http://www.w3.org/2000/svg"/></html>'].map((t) => {
    try {
      m.readSvg(t);
      return 'ok';
    } catch (e) {
      return e.message;
    }
  }),
);
check(errs[0].includes('no SVG'), 'empty text explained', errs[0]);
check(errs[1].includes('no <svg> tag'), 'not SVG explained', errs[1]);
check(errs[2].includes('mistake'), 'broken XML explained', errs[2]);
check(errs[3].includes('xmlns'), 'missing namespace explained', errs[3]);
check(errs[4].includes('outer tag'), 'SVG inside another tag explained', errs[4]);
const sizes = await lib(SVG, (m) =>
  ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20" width="200"/>', '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="1in"/>', '<svg xmlns="http://www.w3.org/2000/svg"/>', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,24,24" width="100%"/>'].map((t) => {
    const n = m.naturalSize(m.readSvg(t).documentElement);
    return `${Math.round(n.w * 100) / 100}x${Math.round(n.h * 100) / 100}`;
  }),
);
eq(sizes.join(' '), '200x100 37.8x96 300x150 24x24', 'natural sizes: width with viewBox, mm and inches, browser default, percent');
const clean = await lib(SVG, (m, t) => m.serialize(m.sanitize(m.readSvg(t))), readFileSync(RISKY, 'utf8'));
check(!/<script|onload|onclick|foreignObject|example\.com|javascript:/i.test(clean), 'safe copy has no scripts, handlers, HTML or outside links');
check(clean.includes('href="#local"') && clean.includes('fill="gold"'), 'safe copy keeps drawing and inside links');
const info = await lib(SVG, (m, t) => m.inspect(m.readSvg(t), t.length).risks.map((r) => r.kind).join(' '), readFileSync(RISKY, 'utf8'));
eq(info, 'script handler foreign external import', 'every kind of risk found');
const cols = await lib(SVG, (m) => [...m.colorsIn(m.readSvg('<svg xmlns="http://www.w3.org/2000/svg"><style>.x{fill:Red}</style><rect fill="#f00"/><rect style="stroke: rgb(0, 0, 255); fill:none"/><stop stop-color="navy"/><rect fill="url(#g)"/></svg>'))].map(([k, v]) => `${k}:${v.uses}`).join(' '));
eq(cols, '#ff0000:2 #0000ff:1 #000080:1', 'colours from attributes, style and <style>');
const rec = await lib(SVG, (m) => m.serialize(m.recolor(m.readSvg('<svg xmlns="http://www.w3.org/2000/svg"><style>.x{fill:red}</style><rect fill="#f00"/><rect style="fill:rgb(255,0,0);stroke:blue"/></svg>'), '#ff0000', '#00aa00')));
check(!/red|#f00\b|255,0,0/.test(rec) && (rec.match(/#00aa00/g) ?? []).length === 3 && rec.includes('stroke:blue'), 'recolour everywhere, other colours left', rec);
const sun = await lib(SVG, async (m, t) => {
  const c = await m.rasterize(t, 480, 320);
  return [...c.getContext('2d').getImageData(360, 110, 1, 1).data];
}, SAMPLE);
eq(sun.join(','), '255,138,61,255', 'drawn picture has the right pixel');
const diff = await lib(SVG, async (m) => {
  const a = await m.rasterize('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>', 20, 20);
  const b = await m.rasterize('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="10" fill="red"/></svg>', 20, 20);
  return [m.pixelDiff(a, a).changed, m.pixelDiff(a, b).changed];
});
eq(diff.join(' '), '0 0.5', 'pixel compare finds the changed half');

// ---- Viewer
await sample();
check(await page.locator('[data-stage] img').isVisible(), 'sample shown');
eq(await page.locator('[data-size]').innerText(), '480 × 320', 'size');
const imgText = () => page.locator('[data-stage] img').evaluate((i) => fetch(i.src).then((r) => r.text()));
const code = page.locator('#sv-code');
await code.fill((await code.inputValue()).replace('#FF8A3D', '#2563eb'));
await settle();
check((await imgText()).includes('#2563eb'), 'editing the code redraws the picture');
await code.fill((await code.inputValue()).replace('</svg>', ''));
await settle();
check((await page.getByRole('alert').first().innerText()).includes('mistake'), 'broken code explained');
await code.fill(SAMPLE);
await pick('Zoom', 'Set size');
await page.getByRole('slider', { name: /^Size/ }).fill('200');
eq(await page.locator('[data-stage] img').evaluate((i) => i.getBoundingClientRect().width), 960, 'zoom 200%');
const sv = await action(page, 'Save SVG');
eq(readFileSync(sv.path, 'utf8'), SAMPLE, 'saved SVG is the code');
await topBtn('Copy code').click();
await settle(150);
eq(await clip(), SAMPLE, 'copy code');
await page.locator('main input[type=file]').nth(0).setInputFiles([ICON, SVGZ, NOTSVG]);
await settle(600);
eq(await page.locator('[data-file]').count(), 4, 'four files open');
await page.locator('[data-file="hills-zipped.svg"]').click();
eq(await page.locator('[data-bytes]').innerText(), '1.4 KB', 'compressed .svgz opened');
await page.locator('[data-file="notes.txt"]').click();
check((await page.getByRole('alert').first().innerText()).includes('isn’t an SVG'), 'non-SVG file explained');
await page.getByRole('button', { name: 'Close notes.txt' }).click();
eq(await page.locator('[data-file]').count(), 3, 'file closed');
await page.locator('main input[type=file]').nth(0).setInputFiles([RISKY]);
await settle(800);
check(!(await page.title()).includes('HACKED'), 'risky SVG’s script never runs in the viewer');
await page.getByRole('button', { name: 'Close all' }).click();
check(await page.getByRole('button', { name: 'Use a sample' }).isVisible(), 'close all returns to the start');
await page.getByLabel('Or paste SVG code').fill(readFileSync(NONS, 'utf8'));
await page.getByRole('button', { name: 'Use this code' }).click();
check((await page.getByRole('alert').first().innerText()).includes('xmlns'), 'pasted code without namespace explained');

// ---- Optimizer
await open('svg-optimizer');
await sample();
await page.waitForSelector('[data-look="same"]', { timeout: 15000 });
const saved = parseFloat(await page.locator('[data-saved]').first().innerText());
check(saved > 40, 'sample shrinks by more than 40%', String(saved));
const opt = () => page.locator('[data-out]').innerText();
const o1 = await opt();
check(!o1.includes('inkscape') && !o1.includes('<!--') && !o1.includes('unused') && o1.includes('<title>Hills at sunrise</title>'), 'drops editor data, comments, unused defs; keeps title');
check(o1.includes('viewBox="0 0 480 320"'), 'keeps the viewBox');
const waitOut = async (fn, label) => {
  for (let i = 0; i < 40; i++) {
    if (fn(await opt())) return check(true, label);
    await page.waitForTimeout(150);
  }
  check(false, label, (await opt()).slice(0, 200));
};
await page.getByRole('checkbox', { name: 'Keep IDs' }).check();
await waitOut((t) => t.includes('id="sky"'), 'keep IDs');
await page.getByRole('checkbox', { name: 'Remove width and height' }).check();
await waitOut((t) => !/<svg[^>]* width=/.test(t), 'width and height removed');
await page.getByRole('checkbox', { name: 'Keep title and description' }).uncheck();
await waitOut((t) => !t.includes('<title>'), 'title removed');
await page.getByRole('checkbox', { name: 'Readable layout' }).check();
await waitOut((t) => t.split('\n').length > 8, 'readable layout');
await page.getByRole('button', { name: 'Reset options' }).click();
await waitOut((t) => t === o1, 'reset options');
await pick('Code', 'Before');
eq(await opt(), SAMPLE, 'before code');
await pick('Code', 'After');
await files([ICON, RISKY, BROKEN]);
await page.waitForSelector('[data-row="risky.svg"] [data-look]:not([data-look=""])', { timeout: 15000 });
check((await page.locator('[data-row="broken.svg"]').innerText()).includes('mistake'), 'broken file explained in its row');
await page.locator('[data-row="risky.svg"] button').first().click();
await settle();
check(!/<script|onload|onclick/.test(await opt()), 'scripts and handlers removed');
check((await page.locator('[data-total]').count()) === 1, 'total row for many files');
check(!(await page.title()).includes('HACKED'), 'risky SVG’s script never runs in the optimiser');
const zip = await action(page, 'Save all (ZIP)');
const names = Object.keys(unzipSync(readFileSync(zip.path))).sort();
eq(names.join(' '), 'hills.min.svg icon.min.svg risky.min.svg', 'ZIP has the optimised files');
await topBtn('Copy code').click();
await settle(150);
eq(await clip(), await opt(), 'copy optimised code');

// ---- SVG to PNG
await open('svg-to-png');
await sample();
await page.waitForSelector('[data-result]');
eq(await page.locator('[data-dims]').innerText().then((t) => t.split(' ·')[0]), '960 × 640 px', 'twice the size by default');
let p = await action(page, 'Save PNG');
let pic = await picture(p.path, [[720, 220]]);
eq(`${pic.w}x${pic.h}`, '960x640', 'PNG size');
eq(pic.px[0].join(','), '255,138,61,255', 'PNG pixels are the drawing');
eq(p.name, 'hills.png', 'PNG name');
await page.getByRole('button', { name: 'Remove hills.svg' }).click();
await files([ICON]);
await settle(600);
await pick('Times', '1×');
p = await action(page, 'Save PNG');
pic = await picture(p.path, [[0, 0], [12, 12]]);
eq(`${pic.w}x${pic.h} ${pic.px[0][3]}`, '24x24 0', 'viewBox-only icon at 1×, see-through corner');
eq(pic.px[1].slice(0, 3).join(','), '15,118,110', 'icon line drawn');
await pick('Background', 'A colour');
await page.getByLabel('Background colour', { exact: true }).fill('#fde047');
await pick('Size', 'Width');
await page.getByRole('textbox', { name: 'Width' }).fill('300');
p = await action(page, 'Save PNG');
pic = await picture(p.path, [[0, 0]]);
eq(`${pic.w}x${pic.h} ${pic.px[0].join(',')}`, '300x300 253,224,71,255', 'width 300 on a coloured background');
await pick('Format', 'JPG');
await pick('Background', 'White');
await page.getByRole('slider', { name: /^Quality/ }).fill('80');
p = await action(page, 'Save JPG');
pic = await picture(p.path, [[0, 0]]);
check(p.name === 'icon.jpg' && pic.px[0][0] > 250 && pic.px[0][3] === 255, 'JPG on white', p.name);
await pick('Format', 'WebP');
p = await action(page, 'Save WebP');
check(readFileSync(p.path).subarray(8, 12).toString() === 'WEBP', 'real WebP file');
await page.getByRole('textbox', { name: 'Width' }).fill('20000');
check((await page.getByRole('alert').first().innerText()).includes('16,384'), 'too wide is explained');
await pick('Format', 'PNG');
await pick('Size', 'Icon set');
const icons = await action(page, 'Save 9 (ZIP)');
const inZip = unzipSync(readFileSync(icons.path));
eq(Object.keys(inZip).length, 9, 'nine icon sizes');
check('icon-512x512.png' in inZip && 'icon-16x16.png' in inZip, 'icon files named by size');
await files([RISKY]);
await settle(800);
check(!(await page.title()).includes('HACKED'), 'risky SVG’s script never runs when drawn to PNG');

// ---- Inspector
await open('svg-inspector');
await sample();
eq(await page.locator('[data-safety]').getAttribute('data-safety'), 'clean', 'sample is safe');
const facts = await page.locator('[data-facts]').innerText();
check(facts.includes('480 × 320 px') && facts.includes('0 0 480 320') && facts.includes('Hills at sunrise'), 'facts');
eq(await page.locator('[data-color]').count(), 7, 'seven colours');
eq(await page.locator('[data-count="path"]').innerText(), 'path 2', 'element counts');
check((await page.locator('[data-text]').innerText()).includes('Good morning'), 'text found');
check((await page.locator('[data-ids]').innerText()).includes('#sky'), 'IDs listed');
await page.locator('[data-node]').filter({ hasText: 'circle' }).click();
await settle();
const box = await page.locator('[data-frame]').evaluate((f) => {
  const hl = f.contentDocument.getElementById('hl');
  return hl.style.display === 'block' ? [parseFloat(hl.style.width), parseFloat(hl.style.height)] : null;
});
check(box && Math.abs(box[0] - box[1]) < 1 && box[0] > 40, 'picked part is boxed in the preview', JSON.stringify(box));
check((await page.locator('[data-attrs]').innerText()).includes('#FF8A3D'), 'its attributes shown');
await page.locator('[data-color="#ff8a3d"]').click();
await page.getByLabel('New colour', { exact: true }).fill('#2563eb');
await page.getByRole('button', { name: 'Change colour' }).click();
await settle();
check((await page.locator('[data-color="#2563eb"]').count()) === 1 && (await page.locator('[data-color="#ff8a3d"]').count()) === 0, 'colour changed');
const si = await action(page, 'Save SVG');
check(readFileSync(si.path, 'utf8').includes('fill="#2563eb"'), 'saved with the new colour');
await topBtn('Open another').click().catch(() => {});
await page.locator('main input[type=file]').first().setInputFiles([RISKY]);
await settle(800);
eq(await page.locator('[data-safety]').getAttribute('data-safety'), 'risky', 'risky file flagged');
eq((await page.locator('[data-risk]').allInnerTexts()).length, 5, 'five warnings');
eq(await page.locator('[data-frame]').getAttribute('sandbox'), 'allow-same-origin', 'preview frame cannot run scripts');
const inFrame = await page.locator('[data-frame]').evaluate((f) => f.contentDocument.body.innerHTML);
check(!/<script|onload=|onclick=|example\.com/.test(inFrame), 'preview copy is cleaned');
check(!(await page.title()).includes('HACKED'), 'risky SVG’s script never runs in the inspector');
const safe = await action(page, 'Save a safe copy');
check(safe.name === 'risky-safe.svg' && !/<script|onload|example\.com|foreignObject/.test(readFileSync(safe.path, 'utf8')), 'safe copy saved');

// ---- phones
await page.setViewportSize({ width: 390, height: 844 });
for (const s of ['svg-viewer', 'svg-optimizer', 'svg-to-png', 'svg-inspector']) {
  await openTool(page, s, 'main');
  await settle(400);
  await sample();
  await settle(800);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${s} fits a phone`, `${wide}px too wide`);
}

await finish(browser, errors, 'design-svg');
