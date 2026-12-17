// Builds the sample PDFs the browser tests use. Run: node tests/make-fixtures.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb, degrees } from '@cantoo/pdf-lib';

const dir = new URL('./fixtures/', import.meta.url);
const jpg = readFileSync(new URL('photo.jpg', dir));
const png = readFileSync(new URL('wide.png', dir));

async function sample() {
  const doc = await PDFDocument.create();
  doc.setTitle('Sarva sample');
  doc.setAuthor('Test Author');
  doc.setSubject('Fixture for tests');
  doc.setKeywords(['sarva', 'test']);
  doc.setCreator('make-fixtures');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const img = await doc.embedJpg(jpg);
  const pimg = await doc.embedPng(png);
  for (let i = 1; i <= 6; i += 1) {
    const landscape = i === 5;
    const page = doc.addPage(landscape ? [841.89, 595.28] : [595.28, 841.89]);
    const { height } = page.getSize();
    page.drawText(`Page ${i}`, { x: 60, y: height - 100, size: 40, font: bold, color: rgb(0.1, 0.3, 0.5) });
    page.drawText('Quarterly report on the river survey project.', { x: 60, y: height - 150, size: 14, font });
    page.drawText(`The confidential code for page ${i} is ALPHA-${i}.`, { x: 60, y: height - 175, size: 12, font });
    if (i === 2) page.drawImage(img, { x: 60, y: 200, width: 300, height: 200 });
    if (i === 3) page.drawImage(pimg, { x: 60, y: 200, width: 300, height: 150 });
    if (i === 4) {
      const rows = [['Item', 'Qty', 'Price'], ['Apples', '4', '2.50'], ['Pears', '10', '7.00'], ['Plums', '3', '1.20']];
      rows.forEach((r, ri) => r.forEach((c, ci) => page.drawText(c, { x: 60 + ci * 150, y: height - 240 - ri * 22, size: 12, font: ri === 0 ? bold : font })));
    }
    page.drawRectangle({ x: 40, y: 40, width: 120, height: 30, color: rgb(0.9, 0.4, 0.1) });
    if (i === 6) page.setRotation(degrees(90));
  }
  return doc;
}

const s = await sample();
writeFileSync(new URL('sample.pdf', dir), await s.save());

// Short second file, for merge / compare / interleave.
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i += 1) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Back ${i}`, { x: 60, y: 690, size: 40, font });
    page.drawText(`Quarterly report on the lake survey project.`, { x: 60, y: 640, size: 14, font });
  }
  writeFileSync(new URL('short.pdf', dir), await doc.save());
}

// Encrypted copies.
{
  const d = await sample();
  d.encrypt({ userPassword: 'secret', ownerPassword: 'owner', permissions: { printing: 'highResolution', copying: false, modifying: false } });
  writeFileSync(new URL('locked.pdf', dir), await d.save());
  const o = await sample();
  o.encrypt({ ownerPassword: 'owner', permissions: { printing: false, copying: false, modifying: false } });
  writeFileSync(new URL('restricted.pdf', dir), await o.save());
}

// A form.
{
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Application form', { x: 50, y: 780, size: 24, font });
  const form = doc.getForm();
  page.drawText('Name', { x: 50, y: 715, size: 12, font });
  const name = form.createTextField('name');
  name.addToPage(page, { x: 150, y: 705, width: 250, height: 24 });
  page.drawText('Agree', { x: 50, y: 665, size: 12, font });
  const agree = form.createCheckBox('agree');
  agree.addToPage(page, { x: 150, y: 660, width: 18, height: 18 });
  page.drawText('Country', { x: 50, y: 615, size: 12, font });
  const country = form.createDropdown('country');
  country.addOptions(['India', 'France', 'Japan']);
  country.addToPage(page, { x: 150, y: 605, width: 150, height: 24 });
  page.drawText('Size', { x: 50, y: 565, size: 12, font });
  const size = form.createRadioGroup('size');
  size.addOptionToPage('small', page, { x: 150, y: 560, width: 16, height: 16 });
  size.addOptionToPage('large', page, { x: 200, y: 560, width: 16, height: 16 });
  writeFileSync(new URL('form.pdf', dir), await doc.save());
}

// With an attachment.
{
  const d = await sample();
  await d.attach(new TextEncoder().encode('hello from the attachment\n'), 'notes.txt', { mimeType: 'text/plain', description: 'Notes' });
  writeFileSync(new URL('attach.pdf', dir), await d.save());
}
console.log('fixtures written');
