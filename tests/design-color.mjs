import { readFileSync, writeFileSync } from 'node:fs';
import { start, openTool, check, finish, action, fx, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const near = (a, b, tol, label) => check(Math.abs(a - b) <= tol, label, `got ${a} want ${b}`);
const settle = (ms = 250) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const row = (id) => page.locator(`[data-row="${id}"] [data-v]`).first().innerText();
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const lib = (path, fn, arg) => page.evaluate(async ([p, f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(await import(p), a), [path, fn.toString(), arg]);
const COLOR = '/sarva/src/lib/design/color.ts';

// a solid-colour picture with a known pixel
await openTool(page, 'color-picker', 'main input');
const solid = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 60;
  c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#c0392b';
  g.fillRect(0, 0, 60, 40);
  g.fillStyle = '#2980b9';
  g.fillRect(30, 0, 30, 40);
  return c.toDataURL('image/png').split(',')[1];
});
const solidPath = out('two-colours.png');
writeFileSync(solidPath, Buffer.from(solid, 'base64'));

// ---- library checks inside the browser
const named = await lib(COLOR, (m) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const bad = [];
  for (const [name, hex] of Object.entries(m.NAMED)) {
    c.fillStyle = '#000';
    c.fillStyle = name;
    if (c.fillStyle !== '#' + hex) bad.push(name);
  }
  return { n: Object.keys(m.NAMED).length, bad };
});
eq(named.n, 148, 'all 148 CSS colour names');
eq(named.bad.join(' '), '', 'every name matches the browser');
const cvd = await lib(COLOR, (m) => {
  const w = m.simulate({ r: 1, g: 1, b: 1, a: 1 }, 'deuteranopia');
  const g = m.simulate({ r: 0.5, g: 0.5, b: 0.5, a: 1 }, 'tritanopia');
  return [m.toHex(w), m.toHex(g)];
});
eq(cvd.join(' '), '#ffffff #808080', 'white and grey stay put in every simulation');

// ---- Color picker
await page.goto(page.url());
await page.waitForSelector('main input', { state: 'attached' });
await settle(500);
const colour = page.getByRole('textbox', { name: 'Colour', exact: true });
eq(await row('hex'), '#3b82f6', 'starting colour');
eq(await row('rgb'), 'rgb(59 130 246)', 'RGB');
eq(await row('hsl'), 'hsl(217.2 91.2% 59.8%)', 'HSL');
// every CSS format the page writes really means this colour to the browser
const formats = ['hex', 'rgb', 'hsl', 'hwb', 'oklch', 'oklab', 'lab', 'lch', 'p3'];
const vals = [];
for (const f of formats) vals.push(await row(f));
const drawn = await page.evaluate((vs) => {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  return vs.map((v) => {
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = v;
    g.fillRect(0, 0, 1, 1);
    return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(',');
  });
}, vals);
check(drawn.every((d) => d === '59,130,246'), 'browser reads every format back as the same colour', drawn.join(' | '));
eq(await page.locator('[data-name]').innerText(), 'Close to dodgerblue', 'nearest name');
await colour.fill('rebeccapurple');
await settle();
eq(await row('hex'), '#663399', 'reads a name');
eq(await page.locator('[data-name]').innerText(), 'rebeccapurple', 'exact name');
await colour.fill('oklch(70% 0.3 140)');
await settle();
check((await page.locator('[data-gamut]').innerText()).startsWith('Beyond'), 'out-of-range colour said so');
const mapped = await row('hex');
const ref = await lib(COLOR, (m, h) => m.toHex(m.toGamut(m.parse('oklch(70% 0.3 140)'))) === h, mapped);
check(ref, 'hex is the gamut-mapped colour', mapped);
await colour.fill('color(display-p3 1 0 0)');
await settle();
check((await page.locator('[data-gamut]').innerText()).startsWith('Wide colour'), 'P3 red is wide colour');
await colour.fill('nonsense(1)');
await settle();
check((await page.getByRole('alert').innerText()).includes('colour'), 'bad colour explained');
await colour.fill('#3b82f6');
await settle();
await page.getByLabel('Lightness').fill('40');
await settle();
check((await colour.inputValue()).startsWith('oklch(40%'), 'OKLCH slider writes OKLCH');
eq(await page.locator('[data-shades] [aria-pressed="true"]').count(), 1, 'the colour sits in its scale');
await pick('Sliders', 'HSL');
await colour.fill('#3b82f6');
await page.getByLabel('Lightness').fill('30');
await settle();
eq(await row('hsl'), 'hsl(217.2 91.2% 30%)', 'HSL slider');
check((await colour.inputValue()).startsWith('hsl('), 'HSL slider writes HSL');
await page.getByLabel('Opacity').fill('50');
await settle();
eq((await row('hex')).length, 9, 'opacity gives 8-digit hex');
await page.getByText('Commas in rgb() and hsl()').click();
await settle();
check((await row('rgb')).startsWith('rgba(') && (await row('rgb')).includes(', 0.5)'), 'comma syntax with alpha', await row('rgb'));
await page.locator('[data-shades] button').nth(2).click();
await settle();
eq((await row('hex')).length, 7, 'picking a shade');
await page.locator('input[type=file]').first().setInputFiles(solidPath);
await page.waitForSelector('[data-image] canvas');
await settle(300);
const cv = page.locator('[data-image] canvas');
const box = await cv.boundingBox();
await cv.click({ position: { x: box.width * 0.25, y: box.height / 2 } });
eq(await row('hex'), '#c0392b', 'picked from a picture');
await cv.click({ position: { x: box.width * 0.75, y: box.height / 2 } });
eq(await row('hex'), '#2980b9', 'picked the other side');
await settle(1400);
check((await page.locator('[data-recent] button').count()) >= 1, 'recent colours kept');
await topBtn('Copy hex').click();
eq(await clip(), '#2980b9', 'copy hex');

// ---- Contrast checker
await openTool(page, 'contrast-checker', 'main input');
const fgIn = page.getByLabel('Text', { exact: true });
const bgIn = page.getByLabel('Background', { exact: true });
eq(await page.locator('[data-ratio]').innerText(), '7.58:1', 'slate on white');
eq(await page.locator('[data-lc]').innerText(), 'Lc 86.3', 'APCA');
eq(await page.locator('[data-check="aaa"]').innerText().then((t) => t.includes('Pass')), true, 'AAA passes');
await fgIn.fill('#999999');
await settle();
eq(await page.locator('[data-ratio]').innerText(), '2.85:1', 'light grey fails');
check((await page.locator('[data-check="ui"]').innerText()).includes('Fail'), 'even icons fail');
await page.locator('[data-fix="Text for AA"]').click();
await settle();
const fixed = parseFloat(await page.locator('[data-ratio]').innerText());
check(fixed >= 4.5 && fixed < 4.7, 'closest passing colour is just enough', String(fixed));
await page.getByRole('button', { name: 'Swap text and background' }).click();
await settle();
eq(await fgIn.inputValue(), '#ffffff', 'swap');
await fgIn.fill('rgb(0 0 0 / 50%)');
await bgIn.fill('#ffffff');
await settle();
eq(await page.locator('[data-ratio]').innerText(), '3.98:1', 'see-through text blended first');
check((await page.locator('[data-blend]').innerText()).includes('#808080'), 'blend shown');
await topBtn('Copy result').click();
check((await clip()).includes('3.98:1'), 'copy result');
await pick('Check', 'A palette');
await settle();
eq(await page.locator('[data-summary]').innerText(), '10 of 30 text and background pairs pass AA.', 'palette count');
await pick('Must pass', 'AAA');
await settle();
check((await page.locator('[data-summary]').innerText()).includes('AAA'), 'AAA level');
await page.getByRole('textbox', { name: 'Colours' }).fill('rgb(255, 255, 255), #000, banana');
await settle();
check((await page.getByRole('alert').innerText()).includes('banana'), 'bad entries named, rgb() commas kept');
eq(await page.locator('[data-cell]').count(), 2, 'two colours give two cells');

// ---- Palette generator
await openTool(page, 'palette-generator', 'main input');
const swHex = () => page.locator('[data-swatch] [data-copy]').evaluateAll((b) => b.map((x) => x.dataset.copy));
eq((await swHex()).length, 5, 'neighbours: five colours');
check((await swHex()).includes('#2a7de1'), 'includes the starting colour');
await page.getByRole('button', { name: 'Opposite', exact: true }).click();
await settle();
const opp = await swHex();
const hues = await lib(COLOR, (m, h) => h.map((x) => m.toOklch(m.parse(x))[2]), opp);
near(((hues[1] - hues[0] + 360) % 360), 180, 0.5, 'opposite is 180° round the OKLCH wheel');
await pick('Make it from', 'Shades 50–950');
await settle();
eq((await swHex()).length, 11, 'eleven shades');
check((await page.locator('[data-out]').innerText()).includes('--brand-500:'), 'scale names in CSS');
await page.locator('[data-code]').getByText('Tailwind', { exact: true }).click();
check((await page.locator('[data-out]').innerText()).startsWith('@theme {\n  --color-brand-50:'), 'Tailwind theme');
await page.locator('[data-code]').getByText('JSON', { exact: true }).click();
eq(Object.keys(JSON.parse(await page.locator('[data-out]').innerText())).join(','), '50,100,200,300,400,500,600,700,800,900,950', 'JSON keys');
const scaleL = await lib(COLOR, (m, h) => h.map((x) => m.toOklch(m.parse(x))[0]), await swHex());
check(scaleL.every((l, i) => i === 0 || l < scaleL[i - 1]), 'scale gets darker step by step');
await pick('Make it from', 'Random');
await settle();
const r1 = await swHex();
await page.locator('[data-swatch="0"] button[aria-pressed]').click();
await topBtn('New palette').click();
await settle();
const r2 = await swHex();
eq(r2[0], r1[0], 'locked colour kept');
check(r2.slice(1).join() !== r1.slice(1).join(), 'others changed');
await page.locator('main').click({ position: { x: 5, y: 600 } });
await page.keyboard.press('Space');
await settle();
check((await swHex()).slice(1).join() !== r2.slice(1).join(), 'Space rolls again');
await pick('Make it from', 'A picture');
await page.locator('input[type=file]').first().setInputFiles(solidPath);
await page.getByRole('slider', { name: 'Colours' }).fill('2');
await settle(800);
eq((await swHex()).sort().join(' '), '#2980b9 #c0392b', 'picture colours found');
const png = await action(page, 'Save PNG');
const dim = await page.evaluate(async (b64) => {
  const i = new Image();
  i.src = 'data:image/png;base64,' + b64;
  await i.decode();
  return `${i.width}x${i.height}`;
}, readFileSync(png.path).toString('base64'));
eq(dim, '360x300', 'palette PNG size');
await page.getByLabel('Name in code').fill('Sea Green');
await page.locator('[data-code]').getByText('CSS', { exact: true }).click();
check((await page.locator('[data-out]').innerText()).includes('--sea-green-1:'), 'name made safe');

// ---- CSS and canvas draw the same picture
async function sameAsCss(bg, paintFn, arg, label) {
  await page.evaluate((b) => {
    let d = document.getElementById('cmp');
    if (!d) {
      d = document.createElement('div');
      d.id = 'cmp';
      document.body.append(d);
    }
    d.setAttribute('style', `position:fixed;left:0;top:0;width:300px;height:200px;z-index:99999;${b}`);
  }, bg);
  const shot = (await page.locator('#cmp').screenshot()).toString('base64');
  const diff = await page.evaluate(
    async ([b64, f, a]) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const mk = () => {
        const c = document.createElement('canvas');
        c.width = 300;
        c.height = 200;
        return c.getContext('2d', { willReadFrequently: true });
      };
      const x = mk();
      x.drawImage(img, 0, 0);
      const y = mk();
      await new Function('ctx', 'a', `return (${f})(ctx, a)`)(y, a);
      const p = x.getImageData(0, 0, 300, 200).data;
      const q = y.getImageData(0, 0, 300, 200).data;
      let sum = 0;
      for (let i = 0; i < p.length; i += 4) sum += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
      return sum / (p.length / 4) / 3;
    },
    [shot, paintFn.toString(), arg],
  );
  check(diff < 2, label, `mean difference ${diff.toFixed(2)}`);
  await page.evaluate(() => document.getElementById('cmp')?.remove());
}
const G = '/sarva/src/lib/design/gradient.ts';
const base = { type: 'linear', angle: 135, shape: 'ellipse', x: 50, y: 50, stops: [{ color: '#ff7a59', pos: 0 }, { color: '#7b3fe4', pos: 100 }], blend: 'srgb', repeat: false, size: 40 };
const variants = [
  ['linear 135°', {}],
  ['linear in OKLCH, 3 stops', { angle: 20, blend: 'oklch', stops: [{ color: '#f9d423', pos: 0 }, { color: '#ff4e50', pos: 40 }, { color: '#1e4fd8', pos: 100 }] }],
  ['radial ellipse off-centre', { type: 'radial', x: 30, y: 70 }],
  ['radial circle', { type: 'radial', shape: 'circle', x: 60, y: 40 }],
  ['conic', { type: 'conic', angle: 45, x: 40, y: 50 }],
  ['repeating linear', { repeat: true, size: 50, angle: 90 }],
  ['repeating radial', { type: 'radial', repeat: true, size: 30 }],
  ['repeating conic', { type: 'conic', repeat: true, size: 60, angle: 10 }],
];
for (const [name, v] of variants) {
  const g = { ...base, ...v };
  const css = await lib(G, (m, gg) => m.toCss(gg).value, g);
  await sameAsCss(`background:${css}`, async (c, gg) => (await import('/sarva/src/lib/design/gradient.ts')).paint(c, gg, 300, 200), g, `PNG matches CSS: ${name}`);
}
const mesh = { bg: '#f4e9ff', points: [{ x: 12, y: 18, color: '#ff9a8b', size: 55 }, { x: 85, y: 10, color: '#8ec5fc', size: 50 }, { x: 70, y: 85, color: '#a18cd1', size: 55 }] };
const meshBg = await lib('/sarva/src/lib/design/mesh.ts', (m, mm) => `background-color:${mm.bg};background-image:${m.meshImages(mm).join(',')}`, mesh);
await sameAsCss(meshBg, async (c, mm) => (await import('/sarva/src/lib/design/mesh.ts')).paintMesh(c, mm, 300, 200), mesh, 'PNG matches CSS: mesh');

// ---- Gradient generator
await openTool(page, 'gradient-generator', 'main input');
const code = () => page.locator('[data-out]').innerText();
check((await code()).includes('in oklab') && (await code()).split('\n').length === 2, 'OKLab with a plain fallback first');
const bar = page.locator('[data-bar]');
const bb = await bar.boundingBox();
await bar.click({ position: { x: bb.width / 2, y: bb.height / 2 } });
eq(await page.locator('[data-stop]').count(), 3, 'click the bar adds a stop');
await settle(100);
check(await page.evaluate(() => document.activeElement?.dataset.stop === '2'), 'new stop has the keyboard');
check((await code()).includes(' 50%'), 'new stop at 50%');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('Shift+ArrowRight');
await settle();
check((await code()).includes(' 61%'), 'arrow keys move a stop', await code());
await page.keyboard.press('Delete');
eq(await page.locator('[data-stop]').count(), 2, 'Delete removes a stop');
await pick('Mix colours in', 'sRGB');
eq((await code()).split('\n').length, 1, 'sRGB needs no fallback');
await pick('Type', 'Conic');
check((await code()).startsWith('background: conic-gradient(from 135deg at 50% 50%'), 'conic CSS');
await page.locator('[data-code]').getByText('Tailwind', { exact: true }).click();
check((await code()).startsWith('bg-[conic-gradient(from_135deg_at_50%_50%,'), 'Tailwind class');
await page.getByRole('button', { name: 'Lagoon' }).click();
await page.locator('[data-code]').getByText('CSS', { exact: true }).click();
check((await code()).endsWith('background: linear-gradient(90deg in oklab, #00c6a7 0%, #1e4fd8 100%);'), 'preset');
await pick('PNG size', '1080 × 1080');
const gp = await action(page, 'Save PNG');
eq(gp.name, 'gradient-1080x1080.png', 'gradient PNG');
await topBtn('Copy CSS').click();
eq(await clip(), await code(), 'copy CSS');

// ---- Mesh gradient
await openTool(page, 'mesh-gradient-generator', 'main input');
const mcode = () => page.locator('[data-out]').innerText();
eq((await mcode()).match(/radial-gradient/g).length, 4, 'four points');
const prev = page.locator('[data-preview]');
const pb = await prev.boundingBox();
await prev.click({ position: { x: pb.width * 0.5, y: pb.height * 0.5 } });
eq((await mcode()).match(/radial-gradient/g).length, 5, 'click adds a point');
check(/at (49\.\d|50(\.\d)?)% (49\.\d|50(\.\d)?)%/.test(await mcode()), 'where it was clicked', await mcode());
const pt = page.locator('[data-point="0"]');
const ptb = await pt.boundingBox();
await page.mouse.move(ptb.x + ptb.width / 2, ptb.y + ptb.height / 2);
await page.mouse.down();
await page.mouse.move(pb.x + pb.width * 0.9, pb.y + pb.height * 0.9, { steps: 5 });
await page.mouse.up();
check((await mcode()).includes('at 90% 90%'), 'dragging moves a point', await mcode());
await page.getByText('Add grain').click();
check((await mcode()).includes('url("data:image/svg+xml,%3Csvg'), 'grain layer');
const mp = await action(page, 'Save PNG');
eq(mp.name, 'mesh-gradient-1920x1080.png', 'mesh PNG');

// ---- Colour blindness simulator
await openTool(page, 'color-blindness-simulator', 'main');
await page.getByText('Use a sample').click();
await page.waitForSelector('canvas[data-sim="achromatopsia"]');
eq(await page.locator('canvas[data-sim]').count(), 8, 'all eight views');
await pick('Show', 'One type');
await page.getByRole('button', { name: 'Protanopia', exact: true }).click();
await settle();
eq(await page.locator('canvas[data-sim]').count(), 2, 'before and after');
await page.locator('input[type=file]').first().setInputFiles(solidPath);
await settle(600);
const sp = await action(page, 'Save PNG');
eq(sp.name, 'two-colours-protanopia.png', 'saved name');
const px = await page.evaluate(async (b64) => {
  const i = new Image();
  i.src = 'data:image/png;base64,' + b64;
  await i.decode();
  const c = document.createElement('canvas');
  c.width = i.width;
  c.height = i.height;
  const g = c.getContext('2d');
  g.drawImage(i, 0, 0);
  const m = await import('/sarva/src/lib/design/color.ts');
  const got = [...g.getImageData(5, 5, 1, 1).data.slice(0, 3)];
  const want = m.simulate(m.parse('#c0392b'), 'protanopia');
  return { size: `${i.width}x${i.height}`, d: Math.max(Math.abs(got[0] - want.r * 255), Math.abs(got[1] - want.g * 255), Math.abs(got[2] - want.b * 255)) };
}, readFileSync(sp.path).toString('base64'));
eq(px.size, '60x40', 'saved at full size');
check(px.d <= 1.5, 'saved pixels are the simulation', String(px.d));
await pick('Check', 'Colours');
await settle();
const chip = await page.locator('[data-vision="deuteranopia"] [data-chip]').first().getAttribute('data-chip');
const want = await lib(COLOR, (m) => m.toHex(m.simulate(m.parse('#d62728'), 'deuteranopia')));
eq(chip, want, 'colour row matches the simulation');
check((await page.locator('[data-clash="deuteranopia"]').first().innerText()).includes('#d62728'), 'red and green flagged for deuteranopia');

await finish(browser, errors, 'design-color');
