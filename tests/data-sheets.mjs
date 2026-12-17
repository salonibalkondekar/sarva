// Spreadsheet tools. Needs the dev server (npm run dev). Numbers files are also opened in Apple Numbers (macOS).
import { start, openTool, check, finish, upload, action, out } from './lib.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';

const { browser, page, errors } = await start();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const book = (path) => XLSX.read(readFileSync(path));
/** A date cell as yyyy-mm-dd (or with time), read from its stored serial number. */
const day = (v, time = false) => (typeof v === 'number' ? XLSX.SSF.format(time ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd', v) : String(v));
const rows = (wb, i = 0) => XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: true, defval: null });
const ready = (sel = '[data-info]') => page.locator(sel).first().waitFor({ timeout: 20000 });
/** Reads every sheet of a .numbers file through the Numbers app. */
function numbersApp(path) {
  if (!existsSync('/Applications/Numbers.app')) return null;
  const script = `with timeout of 100 seconds
tell application "Numbers"
  set d to open POSIX file "${path}"
  set out to ""
  repeat with sh in sheets of d
    set out to out & "[" & (name of sh) & "]"
    tell table 1 of sh
      repeat with r from 1 to (count rows)
        repeat with c from 1 to (count columns)
          set out to out & (value of cell c of row r as text) & "|"
        end repeat
        set out to out & "/"
      end repeat
    end tell
  end repeat
  close d saving no
  return out
end tell
end timeout`;
  return execFileSync('osascript', ['-e', script], { encoding: 'utf8' }).trim();
}

// ---- Excel to CSV
await openTool(page, 'excel-to-csv');
await upload(page, 'book.xlsx');
await ready();
check((await page.getByRole('tab').count()) === 3 && (await page.getByRole('tab', { name: /Secret/ }).textContent()).includes('hidden'), 'excel→csv: 3 sheet tabs, hidden one marked');
let r = await action(page, /Save \.csv/);
let txt = readFileSync(r.path, 'utf8');
check(txt.startsWith('﻿Name,Code,Qty,Price,Date,Total\r\n'), 'excel→csv: header row, BOM, CRLF', JSON.stringify(txt.slice(0, 40)));
check(txt.includes('Café crème,007,3,$2.50,02/01/2026,$7.50') && txt.includes('हिंदी किताब,0123,1'), 'excel→csv: values as shown, accents and Hindi kept');
check(txt.includes('"Plain ""quoted"", comma",42'), 'excel→csv: quotes and commas escaped');
await radio('Plain');
await radio('Semicolon');
await page.getByLabel('Opens cleanly in Excel').uncheck();
r = await action(page, /Save \.csv/);
txt = readFileSync(r.path, 'utf8');
check(txt.startsWith('Name;Code') && txt.includes('Café crème;007;3;2.5;2026-01-02;7.5'), 'excel→csv: plain values with semicolons', txt.split('\r\n')[1]);
await radio('All 3');
r = await action(page, /Save 3 CSVs/);
const zip = await JSZip.loadAsync(readFileSync(r.path));
check(Object.keys(zip.files).length === 3 && Object.keys(zip.files).some((n) => n.endsWith('Secret.csv')), 'excel→csv: all sheets as a ZIP', Object.keys(zip.files).join(','));

// ---- Excel to JSON (from a real Numbers file)
await openTool(page, 'excel-to-json');
await upload(page, 'book.numbers');
await ready();
r = await action(page, /Save \.json/);
let js = JSON.parse(readFileSync(r.path, 'utf8'));
check(js.length === 3 && js[0].Name === 'Café crème' && js[0].Code === '007' && js[0].Qty === 3 && js[0].Price === 2.5, 'excel→json: Numbers file read, types kept, 007 stays text', JSON.stringify(js[0]));
check(js[0].Date === '2026-01-02' && js[2].Date === '2026-12-31', 'excel→json: dates are the right day (no time-zone shift)', `${js[0].Date} ${js[2].Date}`);
check(js[0].Total === 7.5, 'excel→json: formula results kept', String(js[0].Total));
await radio('All 3');
await radio('List');
await radio('None');
r = await action(page, /Save \.json/);
txt = readFileSync(r.path, 'utf8');
js = JSON.parse(txt);
check(!txt.includes('\n') && Object.keys(js).join() === 'Sales,Notes,Secret' && Array.isArray(js.Sales[0]), 'excel→json: all sheets, lists, minified');

// ---- CSV to Excel
await openTool(page, 'csv-to-excel');
await upload(page, 'people.csv');
await ready();
check(/Semicolon/.test(await page.locator('[data-info]').textContent()), 'csv→excel: semicolon found by itself');
r = await action(page, /Save \.xlsx/);
let wb = book(r.path);
let rr = rows(wb);
check(rr[1][1] === '007' && rr[2][1] === '4111111111111111' && rr[1][2] === 1234.5 && rr[3][2] === -0.5, 'csv→excel: 007 and card number stay text, amounts become numbers', JSON.stringify(rr[1]) + JSON.stringify(rr[2]));
check(rr[1][4] === 'Line one\nline two' && rr[2][4] === 'Says "hi"', 'csv→excel: line breaks and quotes inside fields kept');
check(rr[1][3] === '03/04/2026' && day(rr[3][3]) === '2026-05-06', 'csv→excel: ambiguous dates kept as text, ISO dates become dates');
const files = (await JSZip.loadAsync(readFileSync(r.path))).files;
const sheetXml = await files['xl/worksheets/sheet1.xml'].async('string');
check(/<pane [^>]*state="frozen"/.test(sheetXml) && /<autoFilter /.test(sheetXml), 'csv→excel: heading row frozen with filter buttons');
check(/<b\/>/.test(await files['xl/styles.xml'].async('string')) && /<c r="A1"[^>]* s="\d+"/.test(sheetXml), 'csv→excel: heading row bold');
await radio('Day first');
r = await action(page, /Save \.xlsx/);
rr = rows(book(r.path));
check(day(rr[1][3]) === '2026-04-03' && day(rr[2][3]) === '2026-12-31' && day(rr[3][3]) === '2026-05-06', 'csv→excel: day-first dates', `${day(rr[1][3])} ${day(rr[2][3])}`);

// ---- JSON to Excel
await openTool(page, 'json-to-excel');
await upload(page, 'data.json');
await ready('[data-size]');
check((await page.getByRole('tab').count()) === 2, 'json→excel: two lists found, a tab each');
r = await action(page, /Save \.xlsx/);
wb = book(r.path);
rr = rows(wb);
check(wb.SheetNames.join() === 'orders,shops' && rr[0].join() === 'id,customer.name,customer.city,items,total,placed,paid', 'json→excel: sheets per list, nested fields as columns', rr[0].join());
check(rr[1][3] === 'pen; book' && rr[1][4] === 12.5 && rr[2][6] === true && day(rr[1][5], true) === '2026-01-02 10:30', 'json→excel: lists joined, numbers, true/false and dates typed');
await radio('JSON text');
r = await action(page, /Save \.xlsx/);
rr = rows(book(r.path));
check(rr[0].join() === 'id,customer,items,total,placed,paid' && rr[1][1] === '{"name":"Asha","city":"Pune"}', 'json→excel: nested kept as JSON text');
await page.getByRole('textbox', { name: 'JSON text' }).fill('[{"a": 1,}]');
check(/Line 1, column/.test(await page.locator('[data-error]').textContent()), 'json→excel: broken JSON says where', await page.locator('[data-error]').textContent());
await page.getByRole('textbox', { name: 'JSON text' }).fill('{"x":1}\n{"x":2,"y":"b"}');
check(/JSON Lines/.test(await page.locator('[data-size]').textContent()), 'json→excel: JSON Lines read');

// ---- Excel viewer
await openTool(page, 'excel-viewer');
await upload(page, 'big.xlsx');
await ready();
check(/50,001 rows/.test(await page.locator('[data-size]').textContent()), 'viewer: 50,000-row sheet opens', await page.locator('[data-size]').textContent());
await page.getByLabel('Find in sheet').fill('Row 43210');
await page.waitForTimeout(400);
check((await page.locator('[data-hits]').textContent()) === '1 of 1' && (await page.locator('[data-addr]').textContent()) === 'B43211', 'viewer: search jumps to the cell', await page.locator('[data-addr]').textContent());
check((await page.getByRole('gridcell', { name: 'Row 43210', exact: true }).count()) === 1, 'viewer: found row is drawn on screen');
await page.getByRole('button', { name: 'Change file' }).click();
await upload(page, 'book.xlsx');
await page.waitForFunction(() => /book\.xlsx/.test(document.body.textContent));
await page.getByRole('gridcell', { name: '$7.50' }).click();
check((await page.locator('[data-formula]').textContent()) === '=C2*D2' && (await page.locator('[data-addr]').textContent()) === 'F2', 'viewer: formula bar shows =C2*D2');
await page.getByRole('tab', { name: /Notes/ }).click();
check((await page.getByRole('gridcell', { name: 'Second sheet' }).count()) === 1, 'viewer: other sheets open');
r = await action(page, /Save sheet as CSV/);
check(readFileSync(r.path, 'utf8').includes('Second sheet'), 'viewer: saves the sheet as CSV');

// ---- Format converters
await openTool(page, 'excel-to-numbers');
await upload(page, ['book.xlsx']);
await page.locator('[data-item] p', { hasText: 'sheets' }).first().waitFor({ timeout: 20000 });
r = await action(page, /Convert to Numbers/);
const app = numbersApp(r.path);
check(r.name === 'book.numbers' && (app === null || (app.includes('[Sales]') && app.includes('[Notes]') && app.includes('Café crème|007|3.0|2.5|') && app.includes('हिंदी किताब'))), 'excel→numbers: opens in Apple Numbers with sheets and values', app?.slice(0, 160));
check(app === null || /2 January 2026|January 2, 2026/.test(app), 'excel→numbers: dates are dates in Numbers', app?.match(/\|[^|]*2026[^|]*\|/)?.[0]);
await openTool(page, 'numbers-to-excel');
await upload(page, ['book.numbers']);
await page.locator('[data-item] p', { hasText: 'sheets' }).first().waitFor({ timeout: 20000 });
r = await action(page, /Convert to Excel/);
wb = book(r.path);
rr = rows(wb);
check(wb.SheetNames.join() === 'Sales,Notes,Secret' && rr[1][0] === 'Café crème' && day(rr[1][4]) === '2026-01-02', 'numbers→excel: every sheet, values and dates', wb.SheetNames.join());
await openTool(page, 'ods-to-excel');
await upload(page, ['book.ods']);
await page.locator('[data-item] p', { hasText: 'sheets' }).first().waitFor({ timeout: 20000 });
r = await action(page, /Convert to Excel/);
wb = XLSX.read(readFileSync(r.path), { cellFormula: true });
check(wb.Sheets.Sales.F2?.f === 'C2*D2' && wb.Sheets.Sales.F2?.v === 7.5 && wb.SheetNames.length === 3, 'ods→excel: formulas, results and every sheet kept', JSON.stringify(wb.Sheets.Sales.F2));

await finish(browser, errors, 'spreadsheets');
