import { copyFileSync, writeFileSync } from 'node:fs';
import { start, openTool, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const near = (a, b, tol, label) => check(Math.abs(a - b) <= tol, label, `got ${a} want ${b}`);
const settle = (ms = 250) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const slider = (name) => page.getByRole('slider', { name: new RegExp(`^${name}`) });
const code = () => page.locator('[data-out]').innerText();
const lib = (path, fn, arg) => page.evaluate(async ([p, f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(await import(p), a), [path, fn.toString(), arg]);
const TYPE = '/sarva/src/lib/design/type.ts';
const FONTS = '/sarva/src/lib/design/fonts.ts';
const fresh = async (slug) => {
  await openTool(page, slug, '[data-out]');
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:design')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector('[data-out]', { state: 'attached' });
  await settle(500);
};
const fontOf = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).fontFamily);
/** True when the browser has the real font files for this family (not a fallback). */
const hasFont = (fam) => page.evaluate((f) => document.fonts.check(`16px "${f}"`) && [...document.fonts].some((x) => x.family.replace(/"/g, '') === f && x.status === 'loaded'), fam);
const fontFile = out('My-Display_Font.woff2');
copyFileSync(new URL('../node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2', import.meta.url), fontFile);
const badFile = out('not-a-font.woff2');
writeFileSync(badFile, 'hello, I am not a font');

// ---- library
await fresh('type-scale');
const sc = await lib(TYPE, (m) => m.typeScale({ base: 16, ratio: 1.25, up: 5, down: 2, unit: 'rem', root: 16 }));
eq(sc.map((s) => s.name).join(' '), '4xl 3xl 2xl xl lg base sm xs', 'step names, biggest first');
eq(sc.map((s) => s.px).join(' '), '48.83 39.06 31.25 25 20 16 12.8 10.24', 'sizes grow by the ratio');
eq(sc.find((s) => s.name === 'lg').value, '1.25rem', 'rem values');
check(sc.every((s, i) => i === 0 || s.lh >= sc[i - 1].lh), 'line height loosens as text gets smaller');
const fl = await lib(TYPE, (m) => m.typeScale({ base: 20, ratio: 1.333, up: 3, down: 1, unit: 'px', root: 16, fluid: { minBase: 16, minRatio: 1.2, minVw: 400, maxVw: 1200 } }));
check(fl.every((s) => s.value.startsWith('clamp(')), 'fluid steps are clamp()');
eq(fl.find((s) => s.name === 'xl').minPx, 23.04, 'small-screen size uses its own ratio');
for (const w of [400, 800, 1200]) {
  await page.setViewportSize({ width: w, height: 800 });
  const got = await page.evaluate((v) => {
    const el = document.createElement('div');
    el.style.fontSize = v;
    document.body.append(el);
    const r = parseFloat(getComputedStyle(el).fontSize);
    el.remove();
    return r;
  }, fl[0].value);
  const want = w === 400 ? fl[0].minPx : w === 1200 ? fl[0].px : (fl[0].minPx + fl[0].px) / 2;
  near(got, want, 0.05, `fluid 3xl at ${w}px wide`);
}
await page.setViewportSize({ width: 1360, height: 900 });
const css = await lib(TYPE, (m) => m.scaleCode(m.typeScale({ base: 16, ratio: 1.2, up: 2, down: 1, unit: 'rem', root: 16 }), 'css'));
const varVal = await page.evaluate((c) => {
  const st = document.createElement('style');
  st.textContent = c.replace(':root', '.tt');
  document.head.append(st);
  const el = document.createElement('div');
  el.className = 'tt';
  document.body.append(el);
  const v = getComputedStyle(el).getPropertyValue('--text-xl').trim();
  el.remove();
  st.remove();
  return v;
}, css);
eq(varVal, '1.44rem', 'CSS variables read back');
const json = await lib(TYPE, (m) => m.scaleCode(m.typeScale({ base: 16, ratio: 1.5, up: 1, down: 0, unit: 'px', root: 16 }), 'json'));
eq(JSON.parse(json).lg.size, '24px', 'JSON tokens');
const gu = await lib(FONTS, (m) => m.googleUrl([m.fontById('lora'), m.fontById('bebas-neue'), m.fontById('ibm-plex-mono')]));
eq(gu, 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400..700;1,400..700&family=Bebas+Neue&family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&display=swap', 'Google Fonts link for variable, single and fixed-weight fonts');
eq(await lib(FONTS, (m) => m.FONTS.length), 26, '26 bundled fonts');
eq(await lib(FONTS, (m) => m.stack(m.fontById('source-serif-4'))), "'Source Serif 4', Georgia, serif", 'names with spaces or digits are quoted');

// ---- Type scale page
eq(await page.locator('[data-step]').count(), 8, 'eight steps');
eq(await page.locator('[data-step="4xl"] [data-px]').innerText(), '48.83px', '4xl size');
eq(await page.locator('[data-step="4xl"] [data-sample]').evaluate((e) => getComputedStyle(e).fontSize), '48.83px', 'sample drawn at that size');
check((await code()).includes('--text-4xl: 3.0518rem;') && (await code()).includes('--font-text: Inter, system-ui, sans-serif;'), 'CSS variables with the font');
await page.getByRole('button', { name: 'Perfect fifth · 1.5' }).click();
await slider('Steps up').fill('3');
await slider('Steps down').fill('0');
eq(await page.locator('[data-step]').count(), 4, 'steps follow the sliders');
eq(await page.locator('[data-step="2xl"] [data-px]').innerText(), '54px', 'ratio 1.5');
await page.getByRole('button', { name: 'Your own', exact: true }).click();
await page.getByLabel('Your ratio').fill('2');
eq(await page.locator('[data-step="2xl"] [data-px]').innerText(), '128px', 'your own ratio');
await pick('Write sizes in', 'px');
check((await code()).includes('--text-2xl: 128px;'), 'px output');
await page.getByRole('checkbox', { name: 'Grow with the screen' }).check();
check((await code()).includes('--text-2xl: clamp('), 'fluid output');
eq(await page.locator('[data-step="2xl"] [data-px]').innerText(), '25.92–128px', 'row shows small and big sizes');
await pick('Code', 'Tailwind 4');
check((await code()).startsWith('@theme {') && (await code()).includes('--text-base--line-height:'), 'Tailwind 4 theme');
await pick('Code', 'Tailwind 3');
check(/'base': \['clamp\([^']+\)', \{ lineHeight: '1\.55' \}\],/.test(await code()), 'Tailwind 3 config', await code());
await pick('Code', 'JSON');
check(JSON.parse(await code()).base.px === 16, 'JSON parses');
await topBtn('Copy code').click();
await settle(150);
eq(await clip(), await code(), 'Copy code');
// fonts
const fp = page.locator('[data-fontpick="ts-font"]');
await fp.getByText('Serif', { exact: true }).click();
await fp.locator('[data-font="lora"]').click();
await settle(800);
check((await fontOf('[data-sample]')).startsWith('"Lora Variable"'), 'sample uses Lora');
check(await hasFont('Lora Variable'), 'Lora files loaded from Sarva');
const widths = await page.evaluate(() => {
  const m = (f) => {
    const c = document.createElement('canvas').getContext('2d');
    c.font = `40px ${f}`;
    return Math.round(c.measureText('Handgloves quiz').width);
  };
  return [m('"Lora Variable"'), m('Georgia'), m('"Inter Variable"')];
});
check(widths[0] !== widths[1] && widths[0] !== widths[2], 'Lora really draws differently from its fallback', widths.join(','));
const chooser = page.waitForEvent('filechooser');
await fp.getByText('Serif', { exact: true }).click();
await fp.getByRole('button', { name: 'Your own font…' }).click();
await (await chooser).setFiles(fontFile);
await settle(600);
check((await fontOf('[data-sample]')).includes('Sarva User'), 'your own font file is used');
check(await fp.locator('[data-font^="file-"]').innerText().then((t) => t === 'My Display Font'), 'named from the file');
check(!(await code()).includes('--font-text'), 'no family written for a font only on your device');
const stored = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('sarva:')).map(([, v]) => v).join(' '));
check(!stored.includes('AAAA') && stored.length < 2000, 'font file is not stored');

// ---- Font pairing
await fresh('font-pairing');
check((await code()).includes('family=Playfair+Display') && (await code()).includes("font-family: 'Playfair Display', Georgia, serif;"), 'default pair code');
await settle(800);
check((await fontOf('[data-head]')).startsWith('"Playfair Display Variable"') && (await fontOf('[data-body]')).startsWith('"Inter Variable"'), 'preview uses both fonts');
check(await hasFont('Playfair Display Variable'), 'heading font loaded');
await page.locator('[data-pair="oswald+source-serif-4"]').click();
eq(await page.locator('[data-names]').innerText(), 'Oswald + Source Serif 4', 'pick a pair');
await settle(600);
check((await fontOf('[data-head]')).startsWith('"Oswald Variable"'), 'heading follows');
eq(await slider('Heading weight').getAttribute('max'), '700', 'weight limited to the font');
await topBtn('Swap').click();
eq(await page.locator('[data-names]').innerText(), 'Source Serif 4 + Oswald', 'swap');
await topBtn('Another idea').click();
check((await page.locator('[data-names]').innerText()) !== 'Source Serif 4 + Oswald', 'another idea');
await pick('Choose from', 'Any two');
const head = page.locator('[data-fontpick="fp-head"]');
await head.getByText('Mono', { exact: true }).click();
await head.locator('[data-font="fira-code"]').click();
const body = page.locator('[data-fontpick="fp-body"]');
await body.getByText('Serif', { exact: true }).click();
await body.locator('[data-font="eb-garamond"]').click();
eq(await page.locator('[data-names]').innerText(), 'Fira Code + EB Garamond', 'any two fonts');
await pick('Code', 'Self-host');
const self = await code();
check(self.includes('npm install @fontsource-variable/fira-code @fontsource-variable/eb-garamond') && self.includes("font-family: 'Fira Code Variable', ui-monospace, monospace;"), 'self-host code uses the package names');
await slider('Body size').fill('19');
check(self !== (await code()) && (await code()).includes('font-size: 19px;'), 'body size');
for (const smp of ['Landing', 'Card']) {
  await pick('Sample', smp);
  check((await page.locator('[data-head]').count()) === 1, `${smp} sample`);
}
await page.locator('[data-stage] button[aria-label="Dark"]').click();
eq(await page.locator('[data-preview]').evaluate((e) => getComputedStyle(e).color), 'rgb(244, 244, 245)', 'light text on dark');

// ---- Font preview
await fresh('font-preview');
eq(await page.locator('[data-row]').count(), 26, 'every bundled font listed');
await settle(1500);
const loadedAll = await page.evaluate(async () => {
  const m = await import('/sarva/src/lib/design/fonts.ts');
  return m.FONTS.filter((f) => !document.fonts.check(`16px "${f.family}"`)).map((f) => f.name);
});
eq(loadedAll.join(', '), '', 'all 26 fonts load');
await pick('Fonts', 'Mono');
eq(await page.locator('[data-row]').count(), 3, 'mono filter');
await page.getByLabel('Your text').fill('Hello 123');
eq(await page.locator('[data-row] [data-sample]').first().innerText(), 'Hello 123', 'your text');
await slider('Size').fill('50');
eq(await page.locator('[data-sample]').first().evaluate((e) => getComputedStyle(e).fontSize), '50px', 'size');
await page.getByRole('checkbox', { name: 'Italic' }).check();
await slider('Letter spacing').fill('10');
check((await code()).includes('font-style: italic;') && (await code()).includes('letter-spacing: 0.1em;'), 'styles in the CSS');
await page.locator('[data-row="ibm-plex-mono"]').click();
eq(await page.locator('[data-current]').innerText().then((t) => t.split('\n')[0].replace(/weights.*/, '').trim()), 'IBM Plex Mono', 'one font view');
eq(await page.locator('[data-weights] > div').count(), 4, 'its four weights');
eq(await page.locator('[data-waterfall] > div').count(), 7, 'size waterfall');
check((await page.locator('[data-glyphs]').innerText()).includes('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'letters shown');
check((await code()).startsWith("font-family: 'IBM Plex Mono', ui-monospace, monospace;"), 'CSS for the picked font');
await slider('Weight').fill('900');
check((await code()).includes('font-weight: 700;'), 'weight capped at what the font has');
await page.getByRole('checkbox', { name: 'Light text on dark' }).check();
check((await page.locator('[data-sheet]').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(24, 24, 27)', 'dark sheet');
// bring your own
let ch = page.waitForEvent('filechooser');
await topBtn('Your fonts').click();
await (await ch).setFiles(badFile);
await settle(400);
check((await page.getByRole('alert').first().innerText()).includes('couldn’t be read'), 'a broken font file is explained');
ch = page.waitForEvent('filechooser');
await topBtn('Your fonts').click();
await (await ch).setFiles(fontFile);
await settle(600);
check((await page.locator('[data-current]').innerText()).startsWith('My Display Font'), 'your font opens on its own');
check((await fontOf('[data-one] [data-sample]')).includes('Sarva User'), 'drawn with your file');
await pick('Show', 'Many fonts');
eq(await page.getByRole('radio', { name: 'Yours' }).isChecked(), true, 'Yours filter');
eq(await page.locator('[data-row]').count(), 1, 'only your font in Yours');

// ---- Responsive font
await fresh('responsive-font-calculator');
eq(await code(), 'body {\n  font-size: clamp(1rem, 0.9393rem + 0.2589vw, 1.25rem);\n}', 'smooth clamp from the ends');
check((await page.locator('[data-fit]').innerText()).includes('off by up to 0.34px'), 'says how far the line misses the middle sizes');
eq(await page.locator('[data-zoom]').getAttribute('data-zoom'), 'ok', 'zoom check passes');
await pick('Code', 'Steps');
const media = await code();
const rules = await page.evaluate((c) => {
  const st = document.createElement('style');
  st.textContent = c;
  document.head.append(st);
  const n = [...st.sheet.cssRules].map((r) => r.constructor.name).join(',');
  st.remove();
  return n;
}, media);
eq(rules, 'CSSStyleRule,CSSMediaRule,CSSMediaRule,CSSMediaRule', 'media queries parse');
check(media.includes('@media (min-width: 768px) {\n  body {\n    font-size: 1.0625rem;\n  }\n}'), 'step at 768px');
await page.getByLabel('Use it on').fill('.article p');
check((await code()).startsWith('.article p {'), 'your selector');
await page.getByLabel('Font size 4').fill('48');
eq(await page.locator('[data-zoom]').getAttribute('data-zoom'), 'bad', '16px to 48px may block zoom');
await page.getByLabel('Screen width 2').fill('1280');
check((await page.getByRole('alert').first().innerText()).includes('same width'), 'duplicate widths explained');
eq(await code(), 'Fill in at least two screen widths.', 'no code while widths clash');
await page.getByRole('button', { name: 'Remove row 2' }).click();
eq(await page.locator('[data-point]').count(), 3, 'row removed');
await page.getByRole('button', { name: 'Add a screen width' }).click();
eq(await page.locator('[data-point]').count(), 4, 'row added');
await pick('Code', 'Tailwind');
check(/^text-\[clamp\([^\s]+\)\]$/.test(await code()), 'Tailwind class', await code());
const cpl = await page.locator('[data-cpl]').first().innerText();
check(/about \d+/.test(cpl), 'letters per line shown', cpl);
await topBtn('Copy CSS').click();
await settle(150);
eq(await clip(), await code(), 'Copy CSS');

// ---- phones
await page.setViewportSize({ width: 390, height: 844 });
for (const s of ['type-scale', 'font-pairing', 'font-preview', 'responsive-font-calculator']) {
  await openTool(page, s, '[data-out]');
  await settle(600);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${s} fits a phone`, `${wide}px too wide`);
}

await finish(browser, errors, 'design-type');
