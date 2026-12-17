// Opens every built tool, loads a suitable file, and checks for errors,
// sideways scroll on a phone, and error messages. Saves a screenshot of each.
import { readFileSync } from 'node:fs';
import { start, BASE, fx, out, check, finish } from './lib.mjs';

// SHARD=2/4 runs every 4th tool starting with the 2nd, so 4 runs can go side by side.
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number);
const tools = JSON.parse(readFileSync(new URL('../dist/search-index.json', import.meta.url)))
  .filter((t) => t.r)
  .filter((_, i) => i % parts === part - 1);
const only = process.argv[2];
const pickFile = (slug, accept) => {
  const a = (accept || '').toLowerCase();
  if (/zip-extractor|extract-archive|archive-browser/.test(slug)) return 'project.zip';
  if (slug === 'totp-generator') return 'security/totp-qr.png';
  if (slug === 'file-compare') return ['compare-a.txt', 'compare-b.txt'];
  if (/file-inspector|file-type-detector|hex-viewer|zip-creator|file-size-analyzer|folder-overview|batch-rename|duplicate-file-finder/.test(slug)) return 'project.zip';
  if (slug === 'text-to-pdf') return 'letter.txt';
  if (/^svg-/.test(slug)) return 'logo.svg';
  // code tools want their own language, not a document: test them empty
  if (/^(sql|xml|css)-formatter$|^curl-converter$/.test(slug)) return null;
  if (/json|schema/.test(slug) && !/csv-to-json|excel-to-json/.test(slug)) return slug === 'json-to-excel' ? 'data.json' : 'orders.json';
  if (/statistic|deviation|percentile/.test(slug)) return 'numbers.txt';
  if (/docx|msword|\.doc/.test(a)) return 'report.docx';
  if (/pptx|presentation/.test(a)) return 'deck.pptx';
  if (/xlsx|spreadsheet|csv/.test(a)) return 'sales.xlsx';
  if (/markdown|\.md/.test(a)) return 'notes.md';
  if (/html/.test(a) && !/image/.test(a)) return 'page.html';
  if (/text\/plain|\.txt/.test(a)) return 'letter.txt';
  if (/pdf/.test(a)) return slug.includes('form') ? 'form.pdf' : slug.includes('attachment') ? 'attach.pdf' : 'sample.pdf';
  if (/image/.test(a)) return slug.includes('green') ? 'greenscreen.png' : slug.includes('signature') ? 'signature.png' : slug.includes('white') ? 'product-white.png' : slug.includes('heic') ? 'photo.heic' : slug.includes('tiff') ? 'tall.tiff' : slug.includes('gif') ? 'anim.gif' : 'photo.jpg';
  return null;
};

let { browser, page, errors } = await start();
let n = 0;
for (const t of tools) {
  if (only && !t.s.includes(only)) continue;
  // A fresh browser every 40 tools keeps one long-lived Chrome from running out of memory.
  if (++n % 40 === 0 || !browser.isConnected() || page.isClosed()) {
    await browser.close().catch(() => {});
    ({ browser, page, errors } = await start());
  }
  const before = errors.length;
  let note = '';
  try {
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.goto(`${BASE}/tools/${t.s}/`);
    // text tools share one text per tab; start each tool clean
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await page.waitForTimeout(700);
    const input = page.locator('main input[type=file]').first();
    if (await input.count()) {
      const accept = await input.getAttribute('accept');
      const f = pickFile(t.s, accept);
      if (f) {
        const multi = await input.getAttribute('multiple');
        const second = f === 'sample.pdf' ? 'short.pdf' : f === 'photo.jpg' ? 'tall.jpg' : null;
        if (Array.isArray(f)) await input.setInputFiles(f.map(fx));
        else await input.setInputFiles(multi !== null && second && /merge|compare|combin|stitch|interleave|gif-maker|sprite|contact|bates|counter/.test(t.s) ? [fx(f), fx(second)] : fx(f));
        note = f;
        await page.waitForTimeout(2500);
      }
    }
    const alerts = (await page.locator('main [role=alert]').allInnerTexts()).filter((x) => x.trim());
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: out(`smoke/${t.s}.png`), caret: 'initial' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const phone = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const newErr = errors.slice(before);
    const ok = alerts.length === 0 && scroll <= 0 && phone <= 0 && newErr.length === 0;
    check(ok, `${t.s}${note ? ` (${note})` : ''}`, [alerts.join(' | '), scroll > 0 ? `scroll ${scroll}` : '', phone > 0 ? `phone scroll ${phone}` : '', newErr.slice(0, 2).join(' | ')].filter(Boolean).join(' ; '));
  } catch (e) {
    check(false, t.s, String(e).slice(0, 200));
  }
}
errors.length = 0;
await finish(browser, errors);
