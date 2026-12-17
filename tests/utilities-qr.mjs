// Calculators & Utilities: QR codes and barcodes. Every code we draw is read back with Chrome's own
// BarcodeDetector (a separate decoder from ours), so these prove the codes really scan.
import { readFileSync } from 'node:fs';
import { start, BASE, check, finish, fx, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start({ media: true, context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const seg = (legend, label, scope = page) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).click();
const field = (label) => main().getByLabel(label, { exact: true });
const fill = async (loc, v) => {
  await loc.fill(String(v));
  await page.waitForTimeout(150);
};
const txt = async (sel) => ((await page.locator(sel).first().textContent()) ?? '').trim();
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector('section[aria-label="Calculator"]');
  await page.waitForTimeout(300);
};
/** Picture of an element → what Chrome's BarcodeDetector reads in it: [[format, text], …]. */
const decodeBuf = (buf) =>
  page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const det = new BarcodeDetector({ formats: await BarcodeDetector.getSupportedFormats() });
    return (await det.detect(bmp)).map((r) => [r.format, r.rawValue]);
  }, buf.toString('base64'));
const qrShot = () => page.locator('[data-qr-svg]').screenshot();
const reads = async (sel = '[data-qr-svg]') => (await decodeBuf(await page.locator(sel).screenshot())).map(([, t]) => t);
const save = async (button) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: dl.suggestedFilename(), data: readFileSync(await dl.path()) };
};

// ── QR code generator ──
await open('qr-code-generator');
check((await reads())[0] === 'https://salonib.com/sarva', 'qr: the default link scans');
check(/^Version 2 · 25×25/.test(await txt('[data-qr-info]')) && (await main().locator('[data-qr] [role=alert]').count()) === 0, 'qr: version and size shown, no warnings', await txt('[data-qr-info]'));
await fill(field('Your text or link'), 'नमस्ते Sarva ✓ ₹500');
check((await reads())[0] === 'नमस्ते Sarva ✓ ₹500', 'qr: Hindi, symbols and ₹ survive (UTF-8)');
await seg('Dots', 'Round', panel());
await seg('Error correction', 'H 30%', panel());
await panel().getByLabel('Code code').fill('#1a237e');
await page.waitForTimeout(150);
check((await reads())[0] === 'नमस्ते Sarva ✓ ₹500', 'qr: round dots in navy still scan');
await panel().locator('[data-logo-input]').setInputFiles(fx('photo-small.jpg'));
await page.waitForTimeout(500);
check((await page.locator('[data-qr-svg] image').count()) === 1 && (await reads())[0] === 'नमस्ते Sarva ✓ ₹500', 'qr: a logo in the middle still scans');
await seg('Error correction', 'L 7%', panel());
check(/error correction H/.test(await txt('[data-qr]')), 'qr: warns to use H with a logo');
await panel().getByRole('button', { name: 'Remove' }).click();
await seg('Error correction', 'M 15%', panel());
await panel().getByLabel('Code code').fill('#dddddd');
await page.waitForTimeout(150);
check((await main().locator('[data-qr] [role=alert]').count()) === 1, 'qr: colours too close are flagged');
await panel().getByLabel('Code code').fill('#111111');
await panel().getByLabel('Background code').fill('#000000');
await panel().getByLabel('Code code').fill('#ffffff');
await page.waitForTimeout(150);
check(/Light code on a dark/.test(await txt('[data-qr]')), 'qr: light-on-dark warned');
await panel().getByLabel('Code code').fill('#111111');
await panel().getByLabel('Background code').fill('#ffffff');
await seg('Dots', 'Square', panel());
await fill(field('Your text or link'), 'x'.repeat(4000));
check((await main().getByRole('alert').textContent()).includes('Too much'), 'qr: too long for a QR code explained');
await fill(field('Your text or link'), 'https://example.com/a?b=c');
const png = await save(main().getByRole('button', { name: 'PNG' }));
check(png.name === 'qr-code.png' && png.data.readUInt32BE(16) === 1024 && png.data.readUInt32BE(20) === 1024, 'qr: PNG saved at 1024 px', `${png.name} ${png.data.readUInt32BE(16)}`);
check((await decodeBuf(png.data))[0]?.[1] === 'https://example.com/a?b=c', 'qr: the saved PNG scans');
const svgFile = await save(main().getByRole('button', { name: 'SVG' }));
check(svgFile.name === 'qr-code.svg' && svgFile.data.toString().startsWith('<svg'), 'qr: SVG saved');
await main().getByRole('button', { name: 'Copy image' }).click();
await main().getByRole('button', { name: 'Copied' }).waitFor({ timeout: 5000 }).catch(() => {});
check(await page.evaluate(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), 'qr: image copied to the clipboard');
await seg('Make a code for', 'Email');
await fill(field('Email address'), 'asha@example.com');
await fill(field('Subject'), 'Hi there');
check((await reads())[0] === 'mailto:asha@example.com?subject=Hi%20there', 'qr: email with subject');
await seg('Make a code for', 'Text message');
await fill(field('Phone number'), '+91 98765 43210');
await fill(field('Message'), 'On my way');
check((await reads())[0] === 'SMSTO:+919876543210:On my way', 'qr: text message');
await shot('qr');

// ── Wi-Fi ──
await open('wi-fi-qr-code');
await fill(field('Network name (SSID)'), 'Home; Net');
await fill(field('Password'), 'pa:ss,word1');
check((await reads())[0] === 'WIFI:T:WPA;S:Home\\; Net;P:pa\\:ss\\,word1;;', 'wifi: special characters escaped', (await reads())[0]);
const wifiPng = await qrShot();
await fill(field('Password'), 'short');
check((await main().getByRole('alert').textContent()).includes('8 to 63'), 'wifi: WPA password length checked');
await fill(field('Password'), 'pa:ss,word1');
await panel().getByLabel('Hidden network').check().catch(() => main().getByLabel('Hidden network').check());
check((await reads())[0].endsWith('H:true;;'), 'wifi: hidden network');
await seg('Security', 'None');
check((await reads())[0] === 'WIFI:T:nopass;S:Home\\; Net;H:true;;' && (await field('Password').count()) === 0, 'wifi: open network has no password');
await main().getByRole('button', { name: 'Print a card' }).click();
await page.waitForTimeout(400);
check((await page.locator('iframe[aria-hidden]').count()) === 1, 'wifi: print card made');

// ── vCard ──
await open('vcard-qr-code');
const card = (await reads())[0] ?? '';
check(card.startsWith('BEGIN:VCARD\r\nVERSION:3.0') && card.includes('FN:Asha Rao') && card.includes('TEL;TYPE=CELL:+91 98765 43210'), 'vcard: scans as a contact card');
await fill(field('Company'), 'Rao, Shah; Co');
await fill(field('City'), 'Pune');
check((await reads())[0].includes('ORG:Rao\\, Shah\\; Co') && (await reads())[0].includes('ADR;TYPE=WORK:;;;Pune;;;'), 'vcard: commas escaped, address added');
const vcf = await save(main().getByRole('button', { name: 'Save .vcf file' }));
check(vcf.name === 'Asha-Rao.vcf' && vcf.data.toString().includes('END:VCARD'), 'vcard: .vcf file saved');

// ── UPI ──
await open('upi-qr-code');
check((await page.locator('[data-qr]').count()) === 0, 'upi: waits for a UPI ID');
await fill(field('UPI ID'), 'asha.rao');
check((await main().getByRole('alert').count()) === 1, 'upi: checks the UPI ID shape');
await fill(field('UPI ID'), 'asha.rao@okhdfcbank');
await fill(field('Name shown to the payer'), 'Asha Rao');
await fill(field('Amount (optional)'), 499);
await fill(field('Note (optional)'), 'Invoice 42');
check((await reads())[0] === 'upi://pay?pa=asha.rao@okhdfcbank&pn=Asha%20Rao&am=499.00&cu=INR&tn=Invoice%2042', 'upi: payment link scans', (await reads())[0]);
check((await txt('[data-qr]')).includes('₹499.00'), 'upi: amount shown');
const upiPng = await qrShot();

// ── Barcodes ──
await open('barcode-generator');
const bc = async () => (await decodeBuf(await page.locator('[data-barcode-svg]').screenshot()))[0] ?? [];
const pick = (name) => panel().getByRole('button', { name, exact: true }).click();
check(JSON.stringify(await bc()) === JSON.stringify(['code_128', 'SARVA-2026']), 'barcode: Code 128 scans', JSON.stringify(await bc()));
for (const [text, label] of [['1234567890', 'digits packed'], ['ABC12345', 'letters then odd digits'], ['Order #42 (x)', 'symbols']]) {
  await fill(field('Text'), text);
  check((await bc())[1] === text, `barcode: Code 128 ${label}`, JSON.stringify(await bc()));
}
await pick('Code 39');
await fill(field('Text'), 'sarva 2026');
check(JSON.stringify(await bc()) === JSON.stringify(['code_39', 'SARVA 2026']) && /capitals/.test(await txt('[data-inputs]')), 'barcode: Code 39 (capitals)');
await fill(field('Text'), 'a_b');
check((await main().getByRole('alert').textContent()).includes('“_”'), 'barcode: Code 39 says what it can’t hold');
await pick('EAN-13');
check(JSON.stringify(await bc()) === JSON.stringify(['ean_13', '8901234567890']) && (await txt('[data-barcode-info]')).includes('India'), 'barcode: EAN-13 with check digit and India prefix');
await pick('EAN-8');
check(JSON.stringify(await bc()) === JSON.stringify(['ean_8', '96385074']), 'barcode: EAN-8');
await pick('UPC-A');
check((await bc())[1]?.endsWith('036000291452'), 'barcode: UPC-A', JSON.stringify(await bc()));
await pick('ITF-14');
check(JSON.stringify(await bc()) === JSON.stringify(['itf', '15400141288763']), 'barcode: ITF-14 with bearer bars', JSON.stringify(await bc()));
await pick('EAN-13');
await fill(field('Number'), '4006381333932');
check((await main().getByRole('alert').textContent()).includes('should be 1'), 'barcode: wrong check digit caught');
await fill(field('Number'), '4006381333931');
await panel().getByLabel('Bar width').fill('3');
await panel().getByLabel('Show the numbers under it').uncheck();
await page.waitForTimeout(150);
check((await bc())[1] === '4006381333931', 'barcode: wider bars without numbers still scan');
const eanPng = await page.locator('[data-barcode-svg]').screenshot();
const bpng = await save(main().getByRole('button', { name: 'PNG' }));
check(bpng.name === 'ean13-4006381333931.png' && (await decodeBuf(bpng.data))[0]?.[1] === '4006381333931', 'barcode: saved PNG scans');
await shot('barcode');
await open('ean-13-barcode');
check((await panel().getByRole('button', { name: 'Code 128' }).count()) === 0 && (await bc())[1] === '8901234567890', 'EAN-13 page: EAN-13 only');
await open('upc-a-barcode');
check((await txt('[data-barcode-info]')).startsWith('UPC-A · 036000291452'), 'UPC-A page: UPC-A only');

// ── Scanner ──
await open('qr-code-scanner');
const input = page.locator('[data-scan] input[type=file]');
const give = (name, buffer) => input.setInputFiles({ name, mimeType: 'image/png', buffer });
await give('wifi.png', wifiPng);
await page.waitForSelector('[data-hit]');
check((await txt('[data-hit] [data-meaning]')) === 'Wi-Fi network' && (await txt('[data-field="Network"] dd')) === 'Home; Net' && (await txt('[data-field="Password"] dd')) === 'pa:ss,word1', 'scanner: Wi-Fi code explained');
await give('upi.png', upiPng);
await page.waitForTimeout(600);
check((await txt('[data-hit] [data-meaning]')) === 'UPI payment' && (await txt('[data-field="Amount"] dd')) === '₹499.00' && (await txt('[data-field="Pay to"] dd')) === 'asha.rao@okhdfcbank', 'scanner: UPI payment explained');
await give('ean.png', eanPng);
await page.waitForTimeout(600);
check((await page.locator('[data-hit]').first().getAttribute('data-hit')) === 'ean_13' && (await txt('[data-field="Check digit"] dd')) === 'Correct' && (await txt('[data-field="Registered in"] dd')) === 'Germany', 'scanner: barcodes read too');
await input.setInputFiles(fx('grey.png'));
await page.waitForTimeout(600);
check(/No code found/.test(await txt('[data-note]')), 'scanner: no code explained');
await page.locator('[data-hit]').first().getByRole('button', { name: 'Copy' }).click();
check((await page.evaluate(() => navigator.clipboard.readText())) === '4006381333931', 'scanner: copy what was read');
await main().getByRole('button', { name: 'Use the camera' }).click();
await page.waitForFunction(() => document.querySelector('[data-video]')?.readyState >= 2, null, { timeout: 10000 }).catch(() => {});
check(await page.evaluate(() => document.querySelector('[data-video]')?.readyState >= 2), 'scanner: camera starts');
await main().getByRole('button', { name: 'Stop the camera' }).click();
check((await page.locator('[data-video]').count()) === 0, 'scanner: camera stops');
await shot('scanner');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['qr-code-generator', 'wi-fi-qr-code', 'vcard-qr-code', 'qr-code-scanner', 'barcode-generator', 'upi-qr-code']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForTimeout(600);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await shot('qr-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'qr');
