import { readFileSync } from 'node:fs';
import { start, openTool, check, finish, action } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const settle = (ms = 300) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const lib = (path, fn, arg) => page.evaluate(async ([p, f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(await import(p), a), [path, fn.toString(), arg]);
const BG = '/sarva/src/lib/design/backgrounds.ts';
const TEX = '/sarva/src/lib/design/texture.ts';
const open = async (slug, ready) => {
  await openTool(page, slug, ready);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:design')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector(ready, { state: 'attached' });
  await settle(600);
};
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
      const d = g.getImageData(0, 0, img.width, img.height).data;
      // seam: change across the wrap-around edge against the usual change between neighbours
      let edge = 0, inner = 0;
      for (let y = 0; y < img.height; y++) {
        const a = (y * img.width) * 4, b = (y * img.width + img.width - 1) * 4, c2 = (y * img.width + 1) * 4;
        edge += Math.abs(d[a] - d[b]);
        inner += Math.abs(d[a] - d[c2]);
      }
      return { w: img.width, h: img.height, px: pts.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]), seam: edge / Math.max(1, inner) };
    },
    [readFileSync(path).toString('base64'), path.endsWith('.webp') ? 'image/webp' : 'image/png', pts],
  );

await open('background-generator', '[data-stage] img');

// ---- library: backgrounds
const bgs = await lib(BG, async (m) => {
  const svgLib = await import('/sarva/src/lib/design/svg.ts');
  const out = [];
  for (const k of m.BG_KINDS) {
    const b = { kind: k.value, colors: ['#ffffff', '#ff0000', '#0000ff', '#00aa00'], seed: 5, amount: 5, wildness: 60, flip: false };
    const svg = m.backgroundSvg(b, 320, 180);
    const bad = !!new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror');
    const c = await svgLib.rasterize(svg, 320, 180);
    const d = c.getContext('2d').getImageData(0, 0, 320, 180).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 37) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`);
    out.push({ k: k.value, bad, colours: seen.size, same: svg === m.backgroundSvg(b, 320, 180), other: svg !== m.backgroundSvg({ ...b, seed: 6 }, 320, 180) });
  }
  return out;
});
for (const b of bgs) check(!b.bad && b.colours >= 3 && b.same && (b.other || b.k === 'rings'), `${b.k}: valid SVG, draws several colours, same seed same picture`, JSON.stringify(b));
const inj = await lib(BG, (m) => m.backgroundSvg({ kind: 'blobs', colors: ['"/><script>alert(1)</script>', 'red'], seed: 1, amount: 2, wildness: 10, flip: false }, 100, 100));
check(!inj.includes('<script') && inj.includes('#000000'), 'colours are cleaned before going into the SVG');
const flip = await lib(BG, (m) => {
  const b = { kind: 'peaks', colors: ['#fff', '#000'], seed: 2, amount: 3, wildness: 50, flip: true };
  return m.backgroundSvg(b, 100, 100).includes('L100,0L0,0Z');
});
check(flip, 'peaks can hang from the top');

// ---- library: tiles
const tiles = await lib(BG, async (m) => {
  const svgLib = await import('/sarva/src/lib/design/svg.ts');
  const out = [];
  for (const k of m.TILE_KINDS) {
    const t = { kind: k.value, fg: '#000000', fg2: '#ff0000', bg: '#ffffff', clear: false, size: 30, stroke: 3, scale: 80, seed: 4 };
    const one = m.tileSvg(t);
    const bad = !!new DOMParser().parseFromString(one.svg, 'image/svg+xml').querySelector('parsererror');
    // draw 2 × 2 tiles; the right half must match the left half, and the bottom the top
    const W = Math.round(one.w * 2), H = Math.round(one.h * 2);
    const c = await svgLib.rasterize(m.tiledSvg(t, W, H), W, H);
    const d = c.getContext('2d').getImageData(0, 0, W, H).data;
    let ink = 0, diff = 0, n = 0;
    const tw = W / 2, th = H / 2;
    for (let y = 0; y < Math.floor(th); y++)
      for (let x = 0; x < Math.floor(tw); x++) {
        const a = (y * W + x) * 4, b = (y * W + x + Math.round(tw)) * 4;
        if (d[a] < 128) ink++;
        diff += Math.abs(d[a] - d[b]);
        n++;
      }
    out.push({ k: k.value, bad, ink: ink / n, rep: diff / n });
  }
  return out;
});
for (const t of tiles) check(!t.bad && t.ink > 0.01 && t.rep < 12, `${t.k} tile: valid, draws, repeats`, JSON.stringify(t));

// ---- library: textures
const tex = await lib(TEX, (m) =>
  m.TEX_KINDS.map((k) => {
    const t = { kind: k.value, dark: '#000000', light: '#ffffff', scale: 5, detail: 4, contrast: 60, grain: 0, seed: 9 };
    const a = m.paintTexture(t, 128).data;
    const b = m.paintTexture(t, 128).data;
    let edge = 0, inner = 0, lo = 255, hi = 0, same = true;
    for (let y = 0; y < 128; y++) {
      edge += Math.abs(a[y * 512] - a[y * 512 + 127 * 4]);
      inner += Math.abs(a[y * 512] - a[y * 512 + 4]);
      edge += Math.abs(a[y * 4] - a[127 * 512 + y * 4]);
      inner += Math.abs(a[y * 4] - a[512 + y * 4]);
    }
    for (let i = 0; i < a.length; i += 4) {
      lo = Math.min(lo, a[i]);
      hi = Math.max(hi, a[i]);
      if (a[i] !== b[i]) same = false;
    }
    return { k: k.value, seam: edge / Math.max(1, inner), range: hi - lo, same };
  }),
);
for (const t of tex) check(t.seam < 2.5 && t.range > 40 && t.same, `${t.k} texture: no seam, has detail, repeatable`, JSON.stringify(t));

// ---- Background page
const svgOf = () => page.locator('[data-stage] img').evaluate((i) => fetch(i.src).then((r) => r.text()));
const s1 = await svgOf();
check(s1.startsWith('<svg') && s1.includes('width="1920" height="1080"'), 'desktop size by default');
await topBtn('New shapes').click();
await settle();
check((await svgOf()) !== s1, 'new shapes');
for (const k of ['Peaks', 'Blobs', 'Rings', 'Glow', 'Bands']) {
  await page.getByRole('button', { name: k, exact: true }).click();
  await settle(150);
  check((await svgOf()).length > 200, `${k} style`);
}
await page.getByRole('button', { name: 'Waves', exact: true }).click();
await page.getByRole('button', { name: 'Add a colour' }).click();
eq(await page.locator('[data-colors] input.field').count(), 6, 'colour added');
check(await page.getByRole('button', { name: 'Add a colour' }).isDisabled(), 'six colours at most');
for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^Remove colour/ }).first().click();
eq(await page.locator('[data-colors] input.field').count(), 2, 'down to two');
check(await page.getByRole('button', { name: /^Remove colour/ }).first().isDisabled(), 'two colours at least');
await page.getByLabel('Base colour', { exact: true }).fill('#112233');
await page.getByLabel('Colour 2', { exact: true }).fill('#ffcc00');
await settle();
check((await svgOf()).includes('fill="#112233"') && (await svgOf()).includes('fill="#ffcc00"'), 'your colours used');
let png = await action(page, 'Save PNG');
let pic = await picture(png.path, [[5, 5], [5, 1075]]);
eq(`${pic.w}x${pic.h}`, '1920x1080', 'PNG size');
eq(`${pic.px[0].slice(0, 3)} ${pic.px[1].slice(0, 3)}`, '17,34,51 255,204,0', 'base on top, wave at the bottom');
await page.getByRole('checkbox', { name: 'Hang from the top' }).check();
png = await action(page, 'Save PNG');
pic = await picture(png.path, [[5, 5], [5, 1075]]);
eq(`${pic.px[0].slice(0, 3)} ${pic.px[1].slice(0, 3)}`, '255,204,0 17,34,51', 'flipped');
await page.getByRole('button', { name: 'Phone 1080 × 1920' }).click();
eq(await page.locator('[data-dims]').innerText(), '1080 × 1920 px', 'phone size');
await page.getByRole('button', { name: 'Your own size' }).click();
await page.getByLabel('Width').fill('9000');
check((await page.getByRole('alert').first().innerText()).includes('8,192'), 'too big explained');
await page.getByLabel('Width').fill('800');
await page.getByLabel('Height').fill('200');
const svgFile = await action(page, 'Save SVG');
check(readFileSync(svgFile.path, 'utf8').includes('width="800" height="200"') && svgFile.name === 'background-waves-800x200.svg', 'SVG at your size');
await page.getByRole('button', { name: 'Copy CSS' }).click();
await settle(150);
check((await clip()).startsWith('background: url("data:image/svg+xml,%3Csvg'), 'CSS with the SVG inside');
await topBtn('New colours').click();
await settle();
check(!(await svgOf()).includes('#112233'), 'new colours');

// ---- Pattern page
await open('pattern-generator', '[data-out]');
const tileCode = async () => {
  await pick('Code', 'SVG tile');
  const t = await page.locator('[data-out]').innerText();
  await pick('Code', 'CSS');
  return t;
};
for (const k of ['dots', 'grid', 'zigzag', 'bricks', 'confetti']) {
  await page.locator(`[data-kind="${k}"]`).click();
  const t = await tileCode();
  const ok = await page.evaluate((s) => !new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'), t);
  check(ok && (await page.locator('[data-preview]').evaluate((e) => getComputedStyle(e).backgroundImage)).startsWith('url("data:image/svg+xml'), `${k} pattern shown and valid`);
}
check(await topBtn('Scatter again').isVisible(), 'confetti can be scattered again');
const c1 = await tileCode();
await topBtn('Scatter again').click();
check((await tileCode()) !== c1, 'scattered again');
await page.locator('[data-kind="diamonds"]').click();
const css = await page.locator('[data-out]').innerText();
check(css.startsWith('background-color: #ecfdf5;') && css.includes('background-size: 40px 40px;'), 'CSS for the tile');
const cv = await page.evaluate((c) => {
  const el = document.createElement('div');
  el.style.cssText = c;
  return el.style.backgroundImage.startsWith('url(');
}, css);
check(cv, 'CSS is valid');
await page.getByRole('slider', { name: /^Tile size/ }).fill('60');
check((await page.locator('[data-tile]').innerText()) === 'Tile 60 × 60 px', 'tile size');
let t = await action(page, 'Save tile');
check(readFileSync(t.path, 'utf8').includes('width="60" height="60"'), 'SVG tile saved');
const dl = page.waitForEvent('download');
await page.getByRole('button', { name: 'Save full picture (PNG)' }).click();
const full = await dl;
const fullPath = `${process.cwd()}/tests/out/${full.suggestedFilename()}`;
await full.saveAs(fullPath);
pic = await picture(fullPath, [[0, 0]]);
eq(`${pic.w}x${pic.h}`, '1920x1080', 'full picture size');
await page.getByRole('checkbox', { name: 'See-through background' }).check();
check(!(await page.locator('[data-out]').innerText()).includes('background-color'), 'no background colour when see-through');
const dl2 = page.waitForEvent('download');
await page.getByRole('button', { name: 'Save tile (PNG, 2×)' }).click();
const tp = await dl2;
const tpPath = `${process.cwd()}/tests/out/${tp.suggestedFilename()}`;
await tp.saveAs(tpPath);
pic = await picture(tpPath, [[1, 1], [60, 60]]);
eq(`${pic.w}x${pic.h} ${pic.px[0][3]} ${pic.px[1][3]}`, '120x120 0 255', 'tile PNG at 2×, see-through corner, shape in the middle');
await topBtn('Swap colours').click();
await page.getByRole('checkbox', { name: 'See-through background' }).uncheck();
check((await page.locator('[data-out]').innerText()).startsWith('background-color: #0f766e;'), 'swap colours');
await topBtn('Copy CSS').click();
await settle(150);
eq(await clip(), await page.locator('[data-out]').innerText(), 'copy CSS');

// ---- Texture page
await open('noise-texture-generator', 'canvas[data-drawn]');
const texPx = () => page.locator('[data-tex]').evaluate((c) => [...c.getContext('2d').getImageData(10, 10, 1, 1).data].join(','));
const before = await texPx();
await topBtn('New pattern').click();
await settle(400);
check((await texPx()) !== before, 'new pattern');
await page.getByRole('button', { name: 'Wood', exact: true }).click();
await settle(400);
eq(await page.getByLabel('Dark colour', { exact: true }).inputValue(), '#6b4226', 'wood colours');
await pick('Size', '256');
png = await action(page, 'Save PNG');
pic = await picture(png.path);
check(pic.w === 256 && pic.h === 256 && pic.seam < 2.5, 'wood PNG 256 without a seam', JSON.stringify(pic));
eq(png.name, 'texture-wood-256.png', 'file name');
await page.getByRole('button', { name: 'Marble', exact: true }).click();
await pick('Format', 'WebP');
const wp = await action(page, 'Save WebP');
check(readFileSync(wp.path).subarray(8, 12).toString() === 'WEBP', 'WebP saved');
await page.getByRole('button', { name: 'Copy CSS' }).click();
await settle(150);
check((await clip()).includes('url("texture-marble-256.webp")') && (await clip()).includes('background-size: 128px 128px;'), 'CSS names the saved file');
eq(await page.locator('[data-stage] canvas').count(), 4, 'shown repeating');
await page.getByRole('checkbox', { name: 'Show it repeating' }).uncheck();
eq(await page.locator('[data-stage] canvas').count(), 1, 'one tile');
await page.getByRole('button', { name: 'Film grain', exact: true }).click();
eq(await page.getByRole('slider', { name: /^Detail/ }).count(), 0, 'grain has no detail setting');

// ---- phones
await page.setViewportSize({ width: 390, height: 844 });
for (const [s, r] of [['background-generator', '[data-stage] img'], ['pattern-generator', '[data-out]'], ['noise-texture-generator', 'canvas[data-drawn]']]) {
  await openTool(page, s, r);
  await settle(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${s} fits a phone`, `${wide}px too wide`);
}

await finish(browser, errors, 'design-bg');
