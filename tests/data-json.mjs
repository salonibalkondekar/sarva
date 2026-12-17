// JSON tools. Needs the dev server (npm run dev).
import { start, openTool, check, finish, upload, action, fx } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors } = await start();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const box = (name) => page.getByRole('textbox', { name, exact: true });
const result = async (name) => (await box(name).inputValue());
const settle = () => page.waitForTimeout(350);
const read = (n) => readFileSync(fx(n), 'utf8');
const orders = read('orders.json');
const ordersV2 = read('orders-v2.json');
const ready = 'main textarea';

/** Applies a JSON Patch (add / remove / replace) to a value. */
function applyPatch(doc, ops) {
  const v = structuredClone(doc);
  for (const op of ops) {
    const parts = op.path.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
    const last = parts.pop();
    const parent = parts.reduce((o, k) => o[Array.isArray(o) ? Number(k) : k], v);
    if (op.op === 'remove') Array.isArray(parent) ? parent.splice(Number(last), 1) : delete parent[last];
    else if (op.op === 'add' && Array.isArray(parent)) last === '-' ? parent.push(op.value) : parent.splice(Number(last), 0, op.value);
    else parent[last] = op.value;
  }
  return v;
}
const sortDeep = (x) => (Array.isArray(x) ? x.map(sortDeep) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortDeep(x[k])])) : x);
const eq = (a, b) => JSON.stringify(sortDeep(a)) === JSON.stringify(sortDeep(b));

// ---- Formatter
await openTool(page, 'json-formatter', ready);
await upload(page, 'orders.json');
await settle();
let out = await result('Formatted');
check(out.includes('"big": 12345678901234567890') && out.includes('"ratio": 1.0'), 'formatter: big numbers and 1.0 kept exactly as written');
await radio('4');
await settle();
check((await result('Formatted')).includes('\n    "store"'), 'formatter: 4-space indent');
await radio('None');
await settle();
out = await result('Formatted');
check(!out.includes('\n') && out.startsWith('{"store":"Sarva Books"'), 'formatter: minified to one line');
await radio('2');
await page.getByLabel('Sort keys A → Z').check();
await page.getByLabel('Short lists on one line').check();
await settle();
out = await result('Formatted');
check(out.split('\n')[1].trim().startsWith('"big"') && out.includes('"items": ["tea", "cups"]'), 'formatter: keys sorted, short lists on one line', out.split('\n').slice(0, 3).join(' / '));
await page.getByLabel('Sort keys A → Z').uncheck();
await page.getByLabel('Short lists on one line').uncheck();
await box('JSON').fill('{"city": "Pune", "note": "café ☕"}');
await page.getByLabel('Escape accents and symbols').check();
await settle();
check((await result('Formatted')).includes('"café ☕"'.replace('é', '\\u00e9').replace('☕', '\\u2615')), 'formatter: accents escaped', await result('Formatted'));
await page.getByLabel('Escape accents and symbols').uncheck();
await box('JSON').fill(read('broken.json'));
await settle();
out = await result('Formatted');
let parsed = JSON.parse(out);
check(parsed.name === 'Sarva' && parsed.tags.length === 2 && parsed.debug === true && parsed.version === 3, 'formatter: comments, bare keys, single quotes, trailing commas and True mended', JSON.stringify(parsed));
check((await page.locator('main').textContent()).includes('6 mistakes mended'), 'formatter: says how many were mended');
await page.getByLabel('Mend common mistakes').uncheck();
await settle();
check((await page.getByRole('alert').textContent()).startsWith('Line 2, column 3: Comments are not allowed'), 'formatter: strict mode points at the first mistake', await page.getByRole('alert').textContent());
await page.getByLabel('Mend common mistakes').check();
await box('JSON').fill('{"a":1}\n{"a":2}\n{"a":3}\n');
await radio('None');
await settle();
check((await result('Formatted')) === '{"a":1}\n{"a":2}\n{"a":3}', 'formatter: JSON Lines stay JSON Lines when minified', JSON.stringify(await result('Formatted')));
await radio('2');
await box('JSON').fill(orders);
await settle();
let r = await action(page, /Save \.json/);
check(r.name === 'data.json' && readFileSync(r.path, 'utf8').includes('12345678901234567890'), 'formatter: saves the file');

// ---- Validator
await openTool(page, 'json-validator', ready);
await box('JSON').fill(read('broken.json'));
await settle();
check((await page.locator('[data-verdict]').textContent()).includes('6 mistakes, all mendable'), 'validator: counts mendable mistakes', await page.locator('[data-verdict]').textContent());
const issues = await page.locator('[data-issue]').allTextContents();
check(issues.some((t) => t.includes('Line 7, column 3') && t.includes('"version" appears twice')), 'validator: repeated key noted with its line', issues.join(' / '));
await page.locator('[data-issue]').filter({ hasText: 'True should be written true' }).click();
const sel = await box('JSON').evaluate((t) => t.value.slice(t.selectionStart, t.selectionStart + 4));
check(sel === 'True', 'validator: clicking a mistake selects it in the text', sel);
await page.getByRole('button', { name: 'Mend and format' }).click();
await settle();
check((await page.locator('[data-verdict]').textContent()).includes('Valid JSON · object'), 'validator: mended text is valid');
await box('JSON').fill('{"a": [1, 2}');
await settle();
check((await page.locator('[data-verdict]').textContent()).includes('Line 1, column 12: This list is closed with } instead of ]'), 'validator: plain message for a wrong bracket', await page.locator('[data-verdict]').textContent());
await box('JSON').fill('{"name": "Asha",\n "city": "Pune"\n "age": 30}');
await settle();
check((await page.locator('[data-issue]').first().textContent()).includes('Line 3, column 2') && (await page.locator('[data-issue]').first().textContent()).includes('A comma is missing'), 'validator: missing comma found on the right line');
await box('JSON').fill(orders);
await settle();
check((await page.locator('[data-stats]').textContent()).includes('33 values') && (await page.locator('[data-issue]').first().textContent()).includes('too big'), 'validator: stats, and a note for a number too big to read exactly');

// ---- Viewer
await openTool(page, 'json-viewer', ready);
await box('JSON').fill(orders);
await page.locator('[data-tree]').waitFor();
check((await page.getByRole('treeitem').count()) === 12, 'viewer: top two levels open', String(await page.getByRole('treeitem').count()));
await page.getByLabel('Search keys and values').fill('meera');
await page.getByLabel('Search keys and values').press('Enter');
check((await page.locator('[data-matches]').textContent()) === '1 of 1' && (await page.locator('[data-selpath]').textContent()) === '$.orders[1].customer', 'viewer: search finds and selects a nested value', await page.locator('[data-selpath]').textContent());
await page.getByLabel('Search keys and values').fill('');
await page.getByRole('button', { name: 'Expand all' }).click();
check((await page.getByRole('treeitem').count()) === 33, 'viewer: expand all', String(await page.getByRole('treeitem').count()));
await page.locator('[data-tree] [data-path="$.owner.email"]').click();
await page.locator('[data-tree]').press('ArrowDown');
check((await page.locator('[data-selpath]').textContent()) === '$.orders', 'viewer: arrow keys move through rows');
await page.locator('[data-tree]').press('ArrowLeft');
check((await page.getByRole('treeitem').count()) === 33 - 24, 'viewer: left arrow folds', String(await page.getByRole('treeitem').count()));
await page.getByRole('button', { name: 'Collapse' }).click();
check((await page.getByRole('treeitem').count()) === 7, 'viewer: collapse');

// ---- Studio
await openTool(page, 'json-studio', ready);
await box('JSON').fill(orders);
await page.locator('[data-tree]').waitFor();
check((await page.locator('[data-verdict]').textContent()).startsWith('Valid'), 'studio: checks as you type');
await page.locator('[data-tree] [data-path="$.store"]').click();
const picked = await box('JSON').evaluate((t) => t.value.slice(t.selectionStart, t.selectionEnd));
check(picked === '"Sarva Books"', 'studio: picking a tree row selects it in the text', picked);
await page.getByRole('button', { name: 'Minify' }).click();
await settle();
check(!(await box('JSON').inputValue()).includes('\n'), 'studio: minify');
await page.getByRole('button', { name: 'Sort keys' }).click();
await settle();
check((await box('JSON').inputValue()).split('\n')[1].trim().startsWith('"big": 12345678901234567890'), 'studio: sort keys keeps the big number');
await radio('Pick by path');
await box('Path').fill('orders[*].customer');
check((await page.locator('[data-hits]').textContent()) === '3 matches' && (await page.locator('[data-hit]').first().textContent()).includes('"Ravi"'), 'studio: path picks every customer');
await box('Path').fill('..id');
check((await page.locator('[data-hits]').textContent()) === '3 matches', 'studio: ..id finds ids at any depth');
await box('Path').fill('orders[-1].total');
check((await page.locator('[data-hit]').first().textContent()).endsWith('7.25'), 'studio: negative index picks the last item');
await box('Path').fill('orders[x]');
check((await page.getByRole('alert').first().textContent()).includes('not understood'), 'studio: bad path explained');
await box('JSON').fill('{"a": 1,}');
await settle();
check((await page.locator('[data-verdict]').textContent()).includes('1 mendable mistake'), 'studio: mendable mistake shown');
await page.getByRole('button', { name: 'Mend', exact: true }).click();
await settle();
check((await box('JSON').inputValue()) === '{\n  "a": 1\n}\n', 'studio: mend fixes it', JSON.stringify(await box('JSON').inputValue()));

// ---- Schema generator
await openTool(page, 'json-schema-generator', ready);
await box('Example JSON').fill(orders);
await settle();
let schema = JSON.parse(await result('JSON Schema'));
const item = schema.properties.orders.items;
check(schema.$schema.includes('2020-12') && schema.type === 'object' && item.properties.id.type === 'integer' && item.properties.total.type === 'number', 'schema: types inferred, whole numbers and decimals told apart');
check(item.required.join() === 'id,customer,total,paid,items,placed' && item.properties.items.items.type === 'string', 'schema: required keys and list item types');
check(schema.properties.updated.format === 'date-time' && item.properties.placed.format === 'date' && schema.properties.owner.properties.email.format === 'email', 'schema: formats spotted');
await radio('Draft 7');
await page.getByLabel('No other keys allowed').check();
await settle();
schema = JSON.parse(await result('JSON Schema'));
check(schema.$schema === 'http://json-schema.org/draft-07/schema#' && schema.additionalProperties === false && item.properties, 'schema: draft 7 and strict objects');
await box('Example JSON').fill(JSON.stringify([{ s: 'open', n: 1 }, { s: 'closed', n: null }, { s: 'open', n: 2 }, { s: 'open' }, { s: 'closed', n: 5 }]));
await page.getByLabel('List allowed values').check();
await settle();
schema = JSON.parse(await result('JSON Schema'));
check(schema.items.properties.s.enum?.join() === 'closed,open' && JSON.stringify(schema.items.properties.n.type) === '["integer","null"]' && schema.items.required.join() === 's', 'schema: allowed values, nullable types, optional keys', JSON.stringify(schema.items));

// ---- Diff
await openTool(page, 'json-diff', 'main textarea');
await box('Original').fill(orders);
await box('Changed').fill(ordersV2);
await settle();
let summary = await page.locator('[data-summary]').textContent();
check(summary.includes('2 added') && summary.includes('2 removed') && summary.includes('2 changed'), 'diff: matched by id, reordered list ignored', summary);
check((await page.locator('[data-change="change"][data-path="/big"]').textContent()).includes('12345678901234567890'), 'diff: big number shown exactly');
check((await page.locator('[data-path="/ratio"]').count()) === 0, 'diff: 1.0 and 1 count as the same number');
r = await action(page, /Save JSON Patch/);
let patch = JSON.parse(readFileSync(r.path, 'utf8'));
const A = JSON.parse(orders.replace('12345678901234567890', '1e20'));
const B = JSON.parse(ordersV2);
let patched = applyPatch(A, patch);
const byId = (x) => ({ ...x, orders: [...x.orders].sort((p, q) => p.id - q.id) });
check(eq(byId(patched), byId(B)), 'diff: the JSON Patch turns the original into the changed file', JSON.stringify(patch));
await radio('By position');
await settle();
summary = await page.locator('[data-summary]').textContent();
r = await action(page, /Save JSON Patch/);
patch = JSON.parse(readFileSync(r.path, 'utf8'));
check(eq(applyPatch(A, patch), B), 'diff: by position, the patch rebuilds the changed file exactly', summary);
await radio('Any order');
await settle();
check((await page.locator('[data-summary]').textContent()).includes('3 added') && (await page.locator('[data-summary]').textContent()).includes('3 removed'), 'diff: any order counts an edited item as removed and added', await page.locator('[data-summary]').textContent());
await page.getByRole('button', { name: 'Swap' }).click();
await radio('Match by id');
await settle();
check((await box('Original').inputValue()).includes('Omar') && (await page.locator('[data-change="del"][data-path="/owner/phone"]').count()) === 1, 'diff: swap sides');
await box('Changed').fill(JSON.stringify(sortDeep(JSON.parse(ordersV2))));
await box('Original').fill(ordersV2);
await settle();
check((await page.locator('[data-summary]').textContent()).startsWith('The same data'), 'diff: key order does not matter');

// ---- CSV to JSON
await openTool(page, 'csv-to-json', ready);
await upload(page, 'people.csv');
await settle();
let js = JSON.parse(await result('JSON'));
check(js.length === 3 && js[0].Code === '007' && js[0].Amount === 1234.5 && js[0].Note === 'Line one\nline two' && js[1].Code === '4111111111111111' && js[2].Note === null, 'csv→json: types right, 007 and card numbers stay text, line breaks kept', JSON.stringify(js[0]));
await radio('By column');
await settle();
js = JSON.parse(await result('JSON'));
check(js.Name.join() === 'Asha,Ravi,Meera' && js.Amount[2] === -0.5, 'csv→json: by column');
await radio('JSON Lines');
await radio('Leave out');
await settle();
out = await result('JSON');
check(out.trim().split('\n').length === 3 && !('Note' in JSON.parse(out.trim().split('\n')[2])), 'csv→json: JSON Lines, empty cells left out');
await radio('Object');
await box('CSV').fill('name,address.city,address.zip,active\nAsha,Pune,411001,TRUE\n');
await page.getByLabel('Nest dotted headings').check();
await settle();
js = JSON.parse(await result('JSON'));
check(eq(js, [{ name: 'Asha', address: { city: 'Pune', zip: 411001 }, active: true }]), 'csv→json: dotted headings nest, TRUE becomes true', JSON.stringify(js));

// ---- JSON to CSV
await openTool(page, 'json-to-csv', ready);
await box('JSON').fill(read('data.json'));
await settle();
out = await result('CSV');
check(out.split('\n')[0] === 'id,customer.name,customer.city,items,total,placed,paid' && out.includes('1,Asha,Pune,pen; book,12.5'), 'json→csv: nested keys become columns', out.split('\n')[0]);
await page.getByLabel('Table').selectOption('shops');
await settle();
check((await result('CSV')).startsWith('code,open\nP1,true'), 'json→csv: pick another table');
await page.getByLabel('Table').selectOption('orders');
await radio('JSON text');
await radio(';');
await settle();
check((await result('CSV')).includes('"{""name"":""Asha"",""city"":""Pune""}"'), 'json→csv: nested data as JSON text, quoted');
r = await action(page, /Save \.csv/);
check(readFileSync(r.path, 'utf8').startsWith('id;customer;items'), 'json→csv: saves with the chosen separator');
await box('JSON').fill('{"a": [1, 2}');
await settle();
check((await page.getByRole('alert').textContent()).includes('Line 1, column 12'), 'json→csv: broken JSON explained');

await finish(browser, errors, 'json');
