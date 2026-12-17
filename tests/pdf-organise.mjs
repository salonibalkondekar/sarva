import { start, openTool, upload, action, pdfInfo, pdfText, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();

// Split: every 2 pages → 3 files in a zip
await openTool(page, 'split-pdf');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-page="6"] img');
await page.screenshot({ path: out('split.png'), caret: 'initial' });
let r = await action(page, 'Split PDF');
check(r.name.endsWith('.zip'), 'split makes a zip', r.name);
await page.getByLabel('By ranges').check({ force: true });
await page.getByLabel('Ranges, one file each').fill('1-2, 5');
await page.locator('#tool-actions button').click();
await page.waitForSelector('[data-result]');
check((await page.locator('[data-result] li').count()) === 2, 'split by ranges lists 2 files');

// Extract
await openTool(page, 'extract-pdf-pages');
await upload(page, 'sample.pdf');
await page.getByLabel('Page 2', { exact: true }).click();
await page.getByLabel('Page 4', { exact: true }).click();
r = await action(page, 'Extract pages');
let info = await pdfInfo(r.path);
check(info.count === 2, 'extract keeps 2 pages', info.count);
let text = await pdfText(r.path);
check(text[0].includes('Page 2') && text[1].includes('Page 4'), 'extracted pages are 2 and 4');

// Delete
await openTool(page, 'delete-pdf-pages');
await upload(page, 'sample.pdf');
await page.getByLabel('Pages to delete').fill('1, 3-4');
r = await action(page, 'Delete pages');
info = await pdfInfo(r.path);
check(info.count === 3, 'delete leaves 3 pages', info.count);

// Remove range
await openTool(page, 'remove-pdf-page-range');
await upload(page, 'sample.pdf');
await page.getByLabel('From page').fill('2');
await page.getByLabel('To page').fill('5');
r = await action(page, 'Remove pages');
info = await pdfInfo(r.path);
check(info.count === 2, 'remove range 2-5 leaves 2', info.count);

// Reverse
await openTool(page, 'reverse-pdf-pages');
await upload(page, 'sample.pdf');
r = await action(page, 'Reverse pages');
text = await pdfText(r.path);
check(text[0].includes('Page 6') && text[5].includes('Page 1'), 'reverse order');

// Odd/even
await openTool(page, 'pdf-odd-even-pages');
await upload(page, 'sample.pdf');
await page.getByLabel('Even').check({ force: true });
r = await action(page, 'Extract pages');
text = await pdfText(r.path);
check(text.length === 3 && text[0].includes('Page 2'), 'even pages');

// Duplicate
await openTool(page, 'duplicate-pdf-pages');
await upload(page, 'sample.pdf');
await page.getByLabel('Pages to duplicate').fill('1');
await page.getByLabel('Extra copies of each').fill('2');
r = await action(page, 'Duplicate pages');
text = await pdfText(r.path);
check(text.length === 8 && text[1].includes('Page 1') && text[2].includes('Page 1'), 'duplicate page 1 twice', text.length);

// Rotate
await openTool(page, 'rotate-pdf');
await upload(page, 'sample.pdf');
await page.getByRole('button', { name: 'Turn page 1 right' }).click();
await page.getByRole('button', { name: 'Turn page 6 left' }).click();
r = await action(page, 'Save rotated PDF');
info = await pdfInfo(r.path);
check(info.pages[0].rot === 90 && info.pages[5].rot === 0 && info.pages[1].rot === 0, 'rotate per page', JSON.stringify(info.pages.map((p) => p.rot)));

// Reorder
await openTool(page, 'reorder-pdf-pages');
await upload(page, 'sample.pdf');
await page.getByRole('button', { name: 'Move page 1 later' }).click();
await page.screenshot({ path: out('reorder.png'), caret: 'initial' });
r = await action(page, 'Save new order');
text = await pdfText(r.path);
check(text[0].includes('Page 2') && text[1].includes('Page 1'), 'reorder moves page 1 after 2');

// Locked file asks for password
await openTool(page, 'extract-pdf-pages');
await upload(page, 'locked.pdf');
await page.getByLabel('Password').fill('nope');
await page.getByRole('button', { name: 'Open' }).click();
await page.waitForSelector('text=That password is not right');
check(true, 'wrong password is refused');
await page.getByLabel('Password').fill('secret');
await page.getByRole('button', { name: 'Open' }).click();
await page.getByLabel('Pages to extract').fill('1-2');
r = await action(page, 'Extract pages');
info = await pdfInfo(r.path);
check(info.count === 2, 'locked PDF works after password', info.count);


// Merge: two files, page range on the first, bookmarks
await openTool(page, 'merge-pdf');
await upload(page, ['sample.pdf', 'short.pdf']);
await page.waitForSelector('text=2 PDFs');
await page.getByLabel('Pages of sample.pdf').fill('1-2');
await page.screenshot({ path: out('merge.png'), caret: 'initial' });
r = await action(page, 'Merge PDF');
info = await pdfInfo(r.path);
check(info.count === 5, 'merge gives 2 + 3 pages', info.count);
text = await pdfText(r.path);
check(text[0].includes('Page 1') && text[2].includes('Back 1'), 'merge order');
const outlines = info.doc.catalog.lookup((await import('@cantoo/pdf-lib')).PDFName.of('Outlines'));
check(!!outlines, 'merge adds bookmarks');
// reorder files
await page.getByRole('button', { name: 'Move short.pdf up' }).click();
r = await action(page, 'Merge PDF');
text = await pdfText(r.path);
check(text[0].includes('Back 1'), 'merge follows new file order');

// Organizer: two files, delete a page, rotate one, add blank
await openTool(page, 'pdf-organizer');
await upload(page, ['sample.pdf', 'short.pdf']);
await page.waitForSelector('[data-page="9"]');
await page.getByRole('button', { name: 'Delete page 1', exact: true }).click();
await page.getByRole('button', { name: 'Turn page 1 right', exact: true }).click();
await page.getByRole('button', { name: 'Add blank page' }).click();
await page.screenshot({ path: out('organizer.png'), caret: 'initial' });
r = await action(page, 'Save PDF');
info = await pdfInfo(r.path);
text = await pdfText(r.path);
check(info.count === 9, 'organizer: 9 - 1 + 1 pages', info.count);
check(text[0].includes('Page 2') && info.pages[0].rot === 90, 'organizer: delete + rotate');
check(text[8].trim() === '', 'organizer: blank page at end');

// Interleave: fronts (sample, 6) + backs (short, 3) reversed
await openTool(page, 'pdf-interleave');
await upload(page, ['sample.pdf', 'short.pdf']);
await page.waitForSelector('text=Result: 9 pages');
r = await action(page, 'Combine pages');
text = await pdfText(r.path);
check(text[0].includes('Page 1') && text[1].includes('Back 3') && text[2].includes('Page 2') && text[3].includes('Back 2'), 'interleave with reversed backs');
// single file mode
await openTool(page, 'pdf-interleave');
await upload(page, 'sample.pdf');
await page.getByLabel('Backs are in reverse order').uncheck();
r = await action(page, 'Combine pages');
text = await pdfText(r.path);
check(text[0].includes('Page 1') && text[1].includes('Page 4') && text[2].includes('Page 2'), 'interleave one file, halves');

// Night mode screenshot
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('interleave-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

await finish(browser, errors);
