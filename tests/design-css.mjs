import { readFileSync, writeFileSync } from 'node:fs';
import { start, openTool, check, finish, action, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const near = (a, b, tol, label) => check(Math.abs(a - b) <= tol, label, `got ${a} want ${b}`);
const settle = (ms = 200) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const slider = (name) => page.getByRole('slider', { name: new RegExp(`^${name}`) });
const code = () => page.locator('[data-out]').innerText();
const lib = (path, fn, arg) => page.evaluate(async ([p, f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(await import(p), a), [path, fn.toString(), arg]);
const CSS = '/sarva/src/lib/design/css.ts';
/** What the browser makes of a declaration block: {prop: computed}. Empty when it is rejected. */
const computed = (decls, props) =>
  page.evaluate(
    ([d, ps]) => {
      const el = document.createElement('div');
      el.style.cssText = d;
      document.body.append(el);
      const cs = getComputedStyle(el);
      const r = Object.fromEntries(ps.map((p) => [p, cs.getPropertyValue(p)]));
      el.remove();
      return r;
    },
    [decls, props],
  );
const previewStyle = (props, sel = '[data-preview]') => page.locator(sel).first().evaluate((el, ps) => Object.fromEntries(ps.map((p) => [p, getComputedStyle(el).getPropertyValue(p)])), props);
const fresh = async (slug, ready = '[data-out]') => {
  await openTool(page, slug, ready);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:design')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector(ready, { state: 'attached' });
  await settle(400);
};
const copyMatches = async (label = 'Copy CSS') => {
  await topBtn(label).click();
  await settle(150);
  return (await clip()) === (await code());
};

// ---- library
await fresh('css-shadow-generator');
const sm = await lib(CSS, (m) => m.smoothShadow({ distance: 40, angle: 180, softness: 100, darkness: 40, layers: 4, color: '#000' }));
eq(sm.length, 4, 'smooth shadow has the layers asked for');
eq(sm.map((l) => l.y).join(' '), '5 10 20 40', 'each layer twice as far as the last');
eq(sm.map((l) => l.x).join(' '), '0 0 0 0', 'straight down has no sideways offset');
eq(sm[3].blur, 80, 'softness 100% blurs twice the distance');
const side = await lib(CSS, (m) => m.smoothShadow({ distance: 10, angle: 90, softness: 0, darkness: 10, layers: 1, color: '#000' })[0]);
eq(`${side.x} ${side.y}`, '10 0', 'angle 90 falls to the right');
eq(await lib(CSS, (m) => m.radiusCss({ h: [8, 8, 8, 8], v: [8, 8, 8, 8], elliptical: false, unit: 'px' })), '8px', 'radius shorthand: one value');
eq(await lib(CSS, (m) => m.radiusCss({ h: [8, 0, 8, 0], v: [8, 0, 8, 0], elliptical: false, unit: 'px' })), '8px 0', 'radius shorthand: two values');
eq(await lib(CSS, (m) => m.radiusCss({ h: [1, 2, 3, 2], v: [1, 2, 3, 2], elliptical: false, unit: 'px' })), '1px 2px 3px', 'radius shorthand: three values');
eq(await lib(CSS, (m) => m.radiusCss({ h: [30, 70, 70, 30], v: [30, 30, 70, 70], elliptical: true, unit: '%' })), '30% 70% 70% 30% / 30% 30% 70% 70%', 'oval radius with a slash');
const blobOk = await lib(CSS, (m) => {
  const rs = Array.from({ length: 50 }, (_, i) => m.blobRadius(i));
  return rs.every((r) => [...r.h, ...r.v].every((v) => v >= 0 && v <= 100) && r.h[0] + r.h[1] === 100 && r.v[0] + r.v[3] === 100);
});
check(blobOk, 'blob radii stay within 0–100% and fill each side');
const alpha = await lib(CSS, (m) => [m.withAlpha('#ff0000', 50), m.withAlpha('red', 100), m.withAlpha('hsl(0 0% 0%)', 12.5)]);
eq(alpha.join(' | '), 'rgb(255 0 0 / 0.5) | #ff0000 | rgb(0 0 0 / 0.125)', 'colour with opacity');
const tw = await lib(CSS, (m) => m.twValue('0 8px 24px 0 rgb(0 0 0 / 0.12), inset 0 1px 0 #fff'));
eq(tw, '0_8px_24px_0_rgb(0_0_0/0.12),inset_0_1px_0_#fff', 'Tailwind value has no spaces');

// clamp(): what the browser works out matches the table, at several widths
const fluid = { minSize: 16, maxSize: 40, minVw: 400, maxVw: 1200, root: 16, unit: 'rem' };
const clampCss = (await lib(CSS, (m, f) => m.clampParts(f).css, fluid));
for (const w of [320, 700, 1000, 1500]) {
  await page.setViewportSize({ width: w, height: 800 });
  const got = await page.evaluate((c) => {
    const el = document.createElement('div');
    el.style.fontSize = c;
    document.body.append(el);
    const v = parseFloat(getComputedStyle(el).fontSize);
    el.remove();
    return v;
  }, clampCss);
  const want = await lib(CSS, (m, [f, x]) => m.clampAt(f, x), [fluid, w]);
  near(got, want, 0.05, `clamp() at ${w}px wide: browser ${got}px`);
}
await page.setViewportSize({ width: 1360, height: 900 });
const neg = await lib(CSS, (m) => m.clampParts({ minSize: 40, maxSize: 20, minVw: 400, maxVw: 1200, root: 16, unit: 'px' }).css);
eq(neg, 'clamp(20px, 50px - 2.5vw, 40px)', 'shrinking clamp() keeps min below max');

// every pattern is valid CSS that paints something
const pats = await lib(CSS, (m) =>
  m.PATTERNS.map((p) => {
    const st = m.patternStyle({ kind: p.value, back: '#fff', fore: '#000', size: 20, weight: 3 });
    const el = document.createElement('div');
    Object.assign(el.style, st);
    return el.style.backgroundImage ? '' : p.value;
  }).filter(Boolean),
);
eq(pats.join(' '), '', 'all 10 patterns are accepted by the browser');

// ---- Box shadow
eq(await code(), 'box-shadow: 0 8px 24px 0 rgb(0 0 0 / 0.12);', 'starting shadow');
check(await copyMatches(), 'Copy CSS copies the code');
const boxDecl = async () => (await code()).replace(/^box-shadow: /, '').replace(/;$/, '');
eq((await previewStyle(['box-shadow']))['box-shadow'], (await computed(`box-shadow: ${await boxDecl()}`, ['box-shadow']))['box-shadow'], 'preview wears the code');
await slider('Blur').fill('40');
await slider('Spread').fill('-4');
await page.getByRole('checkbox', { name: 'Inside the box' }).check();
eq(await code(), 'box-shadow: inset 0 8px 40px -4px rgb(0 0 0 / 0.12);', 'sliders and inset change the code');
await page.getByRole('button', { name: 'Add layer' }).click();
await slider('Across').fill('10');
check((await code()).split('rgb(').length - 1 === 2 && (await code()).includes('10px 8px 40px'), 'second layer added and edited on its own');
check((await page.locator('[data-layer]').count()) === 2, 'two layer buttons');
await page.locator('[data-layer="0"]').click();
eq(await slider('Across').inputValue(), '0', 'picking a layer shows its values');
await page.getByRole('button', { name: 'Remove', exact: true }).click();
eq(await page.locator('[data-layer]').count(), 1, 'layer removed');
await page.locator('[data-preset="Floating"]').click();
eq((await code()).split('rgb(').length - 1, 3, 'preset with three layers');
const valid = await computed(`box-shadow: ${await boxDecl()}`, ['box-shadow']);
check(valid['box-shadow'] !== 'none', 'preset CSS is valid');
await pick('Build it from', 'Smooth light');
await slider('Layers').fill('3');
const smooth = await code();
check(smooth.split('rgb(').length - 1 === 3 && /0 \d+px/.test(smooth), 'smooth light makes layered shadow', smooth);
await pick('Code', 'Tailwind');
check(/^shadow-\[[^\s]+\]$/.test(await code()), 'Tailwind class has no spaces', await code());
const twDecl = (await code()).slice(8, -1).replace(/_/g, ' ');
check((await computed(`box-shadow: ${twDecl}`, ['box-shadow']))['box-shadow'] !== 'none', 'Tailwind value turns back into valid CSS');
await page.locator('[data-stage] button[aria-label="Dark"]').click();
check((await page.locator('[data-stage]').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(24, 24, 27)', 'dark backdrop');
await page.reload();
await page.waitForSelector('[data-out]');
await settle(400);
check((await code()).startsWith('shadow-['), 'settings kept after reload');
await topBtn('Reset').click();
eq(await code(), 'box-shadow: 0 8px 24px 0 rgb(0 0 0 / 0.12);', 'Reset');

// ---- Text shadow
await fresh('text-shadow-generator');
eq(await code(), 'text-shadow: 2px 2px 4px rgb(0 0 0 / 0.3);', 'starting text shadow');
check((await page.getByRole('slider', { name: /^Spread/ }).count()) === 0, 'no spread for text');
await page.locator('[data-preset="Neon"]').click();
const neon = (await code()).replace(/^text-shadow: /, '').replace(/;$/, '');
eq(neon.split('rgb(').length + neon.split('#').length - 2, 4, 'neon has four layers');
eq((await previewStyle(['text-shadow']))['text-shadow'], (await computed(`text-shadow: ${neon}`, ['text-shadow']))['text-shadow'], 'preview text wears the code');
check((await page.locator('[data-stage]').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(24, 24, 27)', 'neon switches to a dark backdrop');
await page.getByLabel('Words').fill('Hello');
eq(await page.locator('[data-preview]').innerText(), 'Hello', 'your own words');
await page.locator('[data-preset="Outline"]').click();
eq((await code()).split('#18181b').length - 1, 8, 'outline is eight hard copies');
await pick('Code', 'Tailwind');
check((await code()).startsWith('[text-shadow:') && !/\s/.test(await code()), 'Tailwind arbitrary property');
check(await copyMatches(), 'Copy CSS copies the Tailwind class');

// ---- Border radius
await fresh('border-radius-generator');
eq(await code(), 'border-radius: 16px;', 'starting radius');
await slider('Radius').fill('40');
eq(await code(), 'border-radius: 40px;', 'linked corners');
await page.getByRole('checkbox', { name: 'Same on every corner' }).uncheck();
await slider('Top right').fill('0');
await slider('Bottom left').fill('0');
eq(await code(), 'border-radius: 40px 0;', 'separate corners, short form');
eq((await previewStyle(['border-top-left-radius', 'border-top-right-radius']))['border-top-right-radius'], '0px', 'preview corner follows');
await page.getByRole('checkbox', { name: 'Oval corners' }).check();
await slider('Top left, down').fill('80');
eq(await code(), 'border-radius: 40px 0 / 80px 0 40px;', 'oval corners write a slash');
eq((await previewStyle(['border-top-left-radius']))['border-top-left-radius'], '40px 80px', 'preview has the oval corner');
await pick('Unit', '%');
check((await code()).includes('%'), 'percent unit');
await page.locator('[data-preset="Pill"]').click();
await pick('Code', 'Tailwind');
eq(await code(), 'rounded-full', 'pill becomes rounded-full');
await page.locator('[data-preset="Leaf"]').click();
eq(await code(), 'rounded-[0_80px]', 'Tailwind arbitrary radius');
await topBtn('Random blob').click();
await pick('Code', 'CSS');
check(/^border-radius: [\d% ]+ \/ [\d% ]+;$/.test(await code()), 'random blob is an oval radius', await code());
check((await computed((await code()), ['border-top-left-radius']))['border-top-left-radius'] !== '0px', 'blob CSS is valid');

// ---- Glassmorphism
await fresh('glassmorphism-generator');
const glass = await code();
check(glass.includes('backdrop-filter: blur(16px) saturate(160%);') && glass.includes('-webkit-backdrop-filter: blur(16px) saturate(160%);'), 'blur with the Safari prefix');
eq((await previewStyle(['backdrop-filter']))['backdrop-filter'], 'blur(16px) saturate(1.6)', 'preview is frosted');
await slider('Blur').fill('6');
await slider('Colour boost').fill('100');
check((await code()).includes('backdrop-filter: blur(6px);'), 'no saturate when boost is 100%');
await slider('Edge').fill('0');
check(!(await code()).includes('border:'), 'no border at 0');
await page.getByLabel('Tint', { exact: true }).fill('#000000');
await slider('Tint strength').fill('40');
check((await code()).includes('background: rgb(0 0 0 / 0.4);'), 'tint and strength');
const glassValid = await computed((await code()).replace(/-webkit-[^;]+;/, ''), ['backdrop-filter', 'background-color', 'border-radius']);
eq(glassValid['background-color'], 'rgba(0, 0, 0, 0.4)', 'glass CSS is valid');
await pick('Code', 'Tailwind');
check((await code()).includes('backdrop-blur-[6px]') && (await code()).includes('bg-[rgb(0_0_0_/_0.4)]'), 'Tailwind classes', await code());
// a picture behind the glass
const picPath = out('glass-bg.png');
const picB64 = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 80;
  c.height = 60;
  const g = c.getContext('2d');
  g.fillStyle = '#e11d48';
  g.fillRect(0, 0, 40, 60);
  g.fillStyle = '#0ea5e9';
  g.fillRect(40, 0, 40, 60);
  return c.toDataURL('image/png').split(',')[1];
});
writeFileSync(picPath, Buffer.from(picB64, 'base64'));
const chooser = page.waitForEvent('filechooser');
await topBtn('Use a picture').click();
await (await chooser).setFiles(picPath);
await settle(300);
check((await page.locator('[data-stage]').evaluate((e) => getComputedStyle(e).backgroundImage)).includes('blob:'), 'your picture sits behind the glass');
check(await page.getByRole('radio', { name: 'Your picture' }).isChecked(), 'picture chosen in Behind');

// ---- Neumorphism
await fresh('neumorphism-generator');
const neu = await code();
check(neu.startsWith('/* page background */\nbackground: #e0e5ec;'), 'code includes the page background');
const shadowLine = () => code().then((c) => c.match(/box-shadow: (.+);/)[1]);
const first = await shadowLine();
check(/^12px 12px 24px #[0-9a-f]{6}, -12px -12px 24px #[0-9a-f]{6}$/.test(first), 'dark below right, light above left', first);
await pick('Light comes from', '↘ Bottom right');
check((await shadowLine()).startsWith('-12px -12px'), 'light from the other side flips the shadow');
await pick('Shape', 'Pressed');
check((await shadowLine()).startsWith('inset '), 'pressed is inset');
await pick('Shape', 'Dome');
check((await code()).includes('background: linear-gradient('), 'dome has a gradient');
const neuDecl = (await code()).split('/* the element */\n')[1];
const nv = await computed(neuDecl, ['background-image', 'box-shadow']);
check(nv['background-image'].startsWith('linear-gradient') && nv['box-shadow'] !== 'none', 'neumorphism CSS is valid');
await page.getByLabel('Colour', { exact: true }).fill('#2d3436');
await settle();
const dark = await shadowLine();
const [d1, d2] = dark.match(/#[0-9a-f]{6}/g);
check(d1 !== d2 && d1 !== '#2d3436', 'dark colours get their own shades', dark);
eq(await page.locator('[data-stage]').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(45, 52, 54)', 'stage takes the colour');
await slider('Size').fill('300');
eq(await slider('Distance').inputValue(), '18', 'size sets a matching distance');

// ---- Neo-brutalism
await fresh('neo-brutalism-generator');
const nb = await code();
check(nb.includes('.card {') && nb.includes('.card:hover {') && nb.includes('.card:active {'), 'normal, hover and pressed rules');
check(nb.includes('box-shadow: 6px 6px 0 #000000;') && nb.includes('border: 3px solid #000000;'), 'hard shadow and thick border');
const sheet = await page.evaluate(() => [...document.querySelectorAll('main style')].filter((s) => s.textContent.includes('sarva-brutal')).map((s) => s.sheet.cssRules.length));
eq(sheet.join(','), '3', 'preview stylesheet has all three rules');
await page.locator('[data-button]').hover();
await settle(300);
const tr = await page.locator('[data-button]').evaluate((e) => getComputedStyle(e).transform);
eq(tr, 'matrix(1, 0, 0, 1, 3, 3)', 'hover presses the button in');
await pick('On hover', 'Lift');
check((await code()).includes('translate(-2px, -2px)') && !(await code()).includes(':active'), 'lift on hover');
await pick('On hover', 'Nothing');
check(!(await code()).includes(':hover') && !(await code()).includes('transition'), 'no hover, no transition');
await page.locator('[data-preset="Ink"]').click();
check((await code()).includes('background: #18181b;') && (await code()).includes('color: #ffffff;'), 'preset colours');
await page.getByLabel('Border and shadow', { exact: true }).fill('#7c3aed');
check((await code()).includes('0 #7c3aed') && (await code()).includes('solid #7c3aed'), 'one colour for border and shadow');
check(await copyMatches(), 'Copy CSS');

// ---- Button
await fresh('css-button-generator');
const bc = await code();
for (const st of ['.button {', '.button:hover {', '.button:focus-visible {', '.button:active {', '.button:disabled {']) check(bc.includes(st), `button CSS has ${st.slice(0, -2)}`);
check(!bc.includes('is-hover'), 'demo classes are not in the copied code');
const rules = await page.evaluate(() => [...document.querySelectorAll('main style')].filter((s) => s.textContent.includes('sarva-button')).map((s) => s.sheet.cssRules.length));
eq(rules.join(','), '5', 'every rule parses');
const btnBg = async (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
const normal = await btnBg('[data-preview]');
const hovered = await btnBg('[data-states] .is-hover');
check(normal === 'rgb(79, 70, 229)' && hovered !== normal, 'hover state is darker', `${normal} ${hovered}`);
await page.locator('[data-preview]').hover();
await settle(400);
eq(await btnBg('[data-preview]'), hovered, 'real hover matches the hover sample');
check((await page.locator('[data-states] .is-focus').evaluate((e) => getComputedStyle(e).outlineStyle)) === 'solid', 'focus ring shown');
await pick('Fill', 'Gradient');
check((await code()).includes('background: linear-gradient(135deg, #4f46e5, #db2777);') && (await code()).includes('filter: brightness'), 'gradient fill darkens with a filter');
await pick('Fill', 'Outline');
check((await code()).includes('background: transparent;') && (await code()).includes('solid #4f46e5'), 'outline button');
await settle();
eq(await page.getByLabel('Text colour', { exact: true }).inputValue(), '#4f46e5', 'outline text takes the colour');
await slider('Corner radius').fill('40');
check((await code()).includes('border-radius: 999px;'), 'far right is a pill');
await pick('On hover', 'Lift');
check((await code()).includes('translateY(-2px)'), 'lift on hover');
await slider('Speed').fill('0');
check(!(await code()).includes('transition'), 'instant: no transition');
await page.getByLabel('Words').fill('Sign up');
eq(await page.locator('[data-preview]').innerText(), 'Sign up', 'button words');
await page.locator('[data-preset="Sunset"]').click();
check((await code()).includes('#f97316'), 'preset');
check(await copyMatches(), 'Copy CSS');

// ---- Blob
await fresh('css-blob-generator', '[data-out]');
const svg1 = await code();
check(svg1.startsWith('<svg') && svg1.includes('url(#blob-fill)'), 'SVG blob with gradient');
const parsed = await page.evaluate((s) => {
  const d = new DOMParser().parseFromString(s, 'image/svg+xml');
  return !d.querySelector('parsererror') && d.querySelector('path')?.getAttribute('d')?.length > 40;
}, svg1);
check(parsed, 'SVG parses');
check((await page.locator('[data-preview] path').getAttribute('fill')) === 'url(#sarva-blob-fill)', 'preview gradient id does not clash');
const box = await page.locator('[data-preview] path').evaluate((p) => {
  const b = p.getBBox();
  return [b.x, b.y, b.width, b.height].map(Math.round);
});
check(box[0] >= 0 && box[1] >= 0 && box[0] + box[2] <= 400 && box[1] + box[3] <= 400 && box[2] > 150, 'blob fits in its 400 box', box.join(','));
await topBtn('New shape').click();
check((await code()) !== svg1, 'new shape changes the path');
await slider('Bumps').fill('10');
eq(((await code()).match(/C/g) ?? []).length, 10, 'one curve per bump');
await page.getByRole('checkbox', { name: 'Slowly change shape' }).check();
check((await code()).includes('<animate attributeName="d"'), 'SVG morph uses animate');
const dl = await action(page, 'Save SVG');
const saved = readFileSync(dl.path, 'utf8');
eq(saved, await code(), 'saved SVG is the code');
check(/^blob-\d+\.svg$/.test(dl.name), 'SVG file name', dl.name);
await pick('Made with', 'CSS only');
const bcss = await code();
check(bcss.includes('.blob {') && bcss.includes('@keyframes blob-morph') && / \/ /.test(bcss), 'CSS blob with keyframes');
check((await topBtn('Save SVG').count()) === 0, 'no SVG button for the CSS blob');
eq(await page.locator('[data-preview]').evaluate((e) => getComputedStyle(e).animationName), 'sarva-blob-morph', 'CSS preview animates');
check(await copyMatches(), 'Copy CSS for the CSS blob');
await pick('Fill', 'Solid');
check(!(await code()).includes('linear-gradient'), 'solid fill');

// ---- Noise
await fresh('css-noise-generator');
const nz = await code();
check(nz.startsWith('background-color: #6d5dfc;') && nz.includes("type='fractalNoise'") && nz.includes('background-blend-mode: overlay;'), 'noise CSS');
const nzOk = await computed(nz, ['background-image', 'background-blend-mode']);
check(nzOk['background-image'].startsWith('url("data:image/svg+xml') && nzOk['background-blend-mode'] === 'overlay', 'noise CSS is valid');
await pick('Grain', 'Sharp');
await topBtn('New grain').click();
check((await code()).includes("type='turbulence'") && / seed='\d+'/.test(await code()), 'sharp grain with a seed');
await pick('Grain', 'Soft');
await pick('Mix with base', 'On top');
check(!(await code()).includes('blend'), 'no blend mode on top');
await pick('Tile size', '100px');
const png = await action(page, 'Save PNG');
const stats = await page.evaluate(async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, img.width, img.height).data;
  let min = 255, max = 0, sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    min = Math.min(min, d[i + 2]);
    max = Math.max(max, d[i + 2]);
    sum += d[i + 2];
  }
  return { size: `${img.width}x${img.height}`, spread: max - min };
}, readFileSync(png.path).toString('base64'));
eq(stats.size, '100x100', 'PNG tile size');
check(stats.spread > 20, 'PNG tile has grain', String(stats.spread));
const sv = await action(page, 'Save SVG');
check(readFileSync(sv.path, 'utf8').startsWith("<svg xmlns='http://www.w3.org/2000/svg' width='100'"), 'SVG tile saved');

// ---- Pattern
await fresh('css-pattern-generator');
const pc = await code();
check(pc.startsWith('background-color: #fef3c7;') && pc.includes('background-position: 0 0, 16px 16px;'), 'polka pattern');
const pv = await computed(pc, ['background-image', 'background-size']);
check(pv['background-image'].split('radial-gradient').length === 3, 'pattern CSS is valid');
eq((await previewStyle(['background-size']))['background-size'], '32px 32px, 32px 32px', 'preview uses the pattern');
for (const k of ['stripes', 'grid', 'checks', 'zigzag', 'waves']) {
  await page.locator(`[data-kind="${k}"]`).click();
  const c = await code();
  check((await computed(c, ['background-image']))['background-image'] !== 'none', `${k} pattern is valid CSS`);
}
check((await page.getByRole('slider', { name: /^Line width/ }).count()) === 1, 'waves have a line width');
await page.locator('[data-kind="checks"]').click();
eq(await page.getByRole('slider', { name: /^(Line width|Dot size)/ }).count(), 0, 'checks have no width');
await topBtn('Swap colours').click();
check((await code()).startsWith('background-color: #f59e0b;'), 'swap colours');
await slider('Repeat every').fill('60');
check((await code()).includes('60px 60px'), 'tile size');
check(await copyMatches(), 'Copy CSS');

// ---- clamp()
await fresh('clamp-generator');
eq(await code(), 'font-size: clamp(1rem, 0.7928rem + 0.884vw, 1.5rem);', 'starting clamp()');
const cells = await page.locator('[data-table] tbody tr').allInnerTexts();
eq(cells[0].split('\t').slice(0, 2).join(' '), '320px 16px', 'below the start: smallest size');
eq(cells[3].split('\t').slice(0, 2).join(' '), '1024px 21.74px', 'between: grows');
eq(cells[6].split('\t').slice(0, 2).join(' '), '1920px 24px', 'past the end: largest size');
await slider('Screen width').fill('1280');
eq(await page.locator('[data-sample]').evaluate((e) => getComputedStyle(e).fontSize), '24px', 'sample at the chosen width');
await pick('Write sizes in', 'px');
eq(await code(), 'font-size: clamp(16px, 12.69px + 0.884vw, 24px);', 'in px');
await pick('Use it for', 'Padding');
check((await code()).startsWith('padding: clamp('), 'other properties');
await pick('Code', 'Tailwind');
eq(await code(), 'p-[clamp(16px,12.69px_+_0.884vw,24px)]', 'Tailwind class');
await pick('Code', 'CSS');
await page.getByLabel('Stops growing at').fill('300');
check((await page.getByRole('alert').first().innerText()).includes('wider'), 'stop before start is explained');
eq(await code(), 'Fill in the sizes above.', 'no code for impossible widths');
await page.getByLabel('Stops growing at').fill('1440');
await pick('Write sizes in', 'rem');
await page.getByLabel('1rem is').fill('10');
check((await code()).startsWith('padding: clamp(1.6rem,'), 'root size changes rem');
check(await copyMatches(), 'Copy CSS');

// ---- every page fits a phone
await page.setViewportSize({ width: 390, height: 844 });
for (const s of ['css-shadow-generator', 'text-shadow-generator', 'border-radius-generator', 'glassmorphism-generator', 'neumorphism-generator', 'neo-brutalism-generator', 'css-button-generator', 'css-blob-generator', 'css-noise-generator', 'css-pattern-generator', 'clamp-generator']) {
  await openTool(page, s, '[data-out]');
  await settle(300);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${s} fits a phone`, `${wide}px too wide`);
}

await finish(browser, errors, 'design-css');
