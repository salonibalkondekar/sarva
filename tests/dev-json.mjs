import { start, openTool, check, finish } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const open = (slug) => openTool(page, slug, 'main textarea');
const box = (name) => page.getByRole('textbox', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const settle = () => page.waitForTimeout(350);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const alertText = async () => ((await page.locator('[role=alert]').count()) ? page.locator('[role=alert]').first().innerText() : '');
const run = async (inLabel, outLabel, text) => {
  await box(inLabel).fill(text);
  await settle();
  return (await box(outLabel).count()) ? box(outLabel).inputValue() : '';
};

const STORE = `{
  // a comment, mended
  "store": {
    "book": [
      { "category": "reference", "author": "Nigel Rees", "title": "Sayings of the Century", "price": 8.95 },
      { "category": "fiction", "author": "Evelyn Waugh", "title": "Sword of Honour", "price": 12.99 },
      { "category": "fiction", "author": "Herman Melville", "title": "Moby Dick", "isbn": "0-553-21311-3", "price": 8.99 },
      { "category": "fiction", "author": "J. R. R. Tolkien", "title": "The Lord of the Rings", "isbn": "0-395-19395-8", "price": 22.99 },
    ],
    "bicycle": { "color": "red", "price": 19.95 }
  },
  "id": 12345678901234567890
}`;

// ---- Minifier
await open('json-minifier');
let out = await run('JSON', 'Minified', STORE);
check(!/\s/.test(out.replace(/"[^"]*"/g, '')), 'minified: no spaces outside strings');
check(out.includes('"id":12345678901234567890'), 'big number kept exactly', out.slice(-40));
check(!out.includes('comment'), 'comment and trailing comma mended');
const info = await page.locator('main').innerText();
check(/% smaller/.test(info) && /mistakes? mended/.test(info), 'says how much smaller and what was mended');
out = await run('JSON', 'Minified', '{"a":1}\n{"a":2}');
eq(out, '{"a":1}\n{"a":2}', 'JSON Lines stay one record per line');
await run('JSON', 'Minified', '{"a": }');
check((await alertText()).startsWith('Line 1'), 'broken JSON says where', await alertText());

// ---- Sort keys
await open('json-sort-keys');
out = await run('JSON', 'Sorted', '{"b":1,"a":{"z":1,"Y":2,"x":3},"item10":0,"item2":0,"list":[3,1,2]}');
eq(JSON.stringify(Object.keys(JSON.parse(out))), '["a","b","item2","item10","list"]', 'keys sorted, item2 before item10');
eq(JSON.stringify(Object.keys(JSON.parse(out).a)), '["x","Y","z"]', 'nested keys sorted, ignoring capitals');
eq(JSON.stringify(JSON.parse(out).list), '[3,1,2]', 'lists left alone by default');
await page.getByLabel('Sort lists of plain values too').check();
await pick('Order', 'Z → A');
await settle();
out = await box('Sorted').inputValue();
eq(JSON.stringify(Object.keys(JSON.parse(out))), '["list","item10","item2","b","a"]', 'Z → A');
eq(JSON.stringify(JSON.parse(out).list), '[3,2,1]', 'plain lists sorted too');
await page.getByLabel('Only the top level').check();
await settle();
eq(JSON.stringify(Object.keys(JSON.parse(await box('Sorted').inputValue()).a)), '["z","Y","x"]', 'only the top level when asked');

// ---- Flatten / unflatten
await open('json-flatten');
out = await run('JSON', 'Flat', '{"user":{"name":"Asha","tags":["a","b"],"address":{"city":"Pune"}},"empty":{}}');
eq(out.trim(), JSON.stringify({ 'user.name': 'Asha', 'user.tags.0': 'a', 'user.tags.1': 'b', 'user.address.city': 'Pune', empty: {} }, null, 2), 'flattens with dots; empty objects kept');
await pick('List items as', 'a[0]');
await pick('Join keys with', '/');
await settle();
out = await box('Flat').inputValue();
check(out.includes('"user/tags[0]": "a"') && out.includes('"user/address/city"'), 'slashes and a[0]', out);
await page.getByLabel('Keep lists whole').check();
await settle();
check((await box('Flat').inputValue()).includes('"user/tags": ['), 'lists kept whole');
await open('json-unflatten');
out = await run('JSON', 'Nested', '{"user.name":"Asha","user.tags.0":"a","user.tags[1]":"b","n":12345678901234567890}');
eq(out.trim(), '{\n  "user": {\n    "name": "Asha",\n    "tags": [\n      "a",\n      "b"\n    ]\n  },\n  "n": 12345678901234567890\n}', 'unflattens; number keys make lists; big number exact');
await run('JSON', 'Nested', '{"a":1,"a.b":2}');
check((await alertText()).includes('“a”'), 'clashing keys are explained', await alertText());
await page.getByLabel('Number keys make lists').uncheck();
out = await run('JSON', 'Nested', '{"t.0":"x"}');
eq(JSON.stringify(JSON.parse(out)), '{"t":{"0":"x"}}', 'number keys can stay keys');

// ---- Escape / unescape
await open('json-escape');
out = await run('Text', 'Escaped', 'He said "hi"\n\tC:\\path é');
eq(out, 'He said \\"hi\\"\\n\\tC:\\\\path é', 'escapes quotes, breaks, tabs and backslashes');
await page.getByLabel('Add the quotes around it').check();
await page.getByLabel('Escape accents and symbols').check();
await settle();
eq(await box('Escaped').inputValue(), '"He said \\"hi\\"\\n\\tC:\\\\path \\u00e9"', 'with quotes and \\u escapes');
await open('json-unescape');
out = await run('Escaped', 'Unescaped', '{\\"name\\":\\"Asha\\",\\"note\\":\\"line\\\\nnext\\"}');
eq(out, '{\n  "name": "Asha",\n  "note": "line\\nnext"\n}', 'unescapes and lays out JSON, keeping \\n inside strings');
out = await run('Escaped', 'Unescaped', JSON.stringify(JSON.stringify(JSON.stringify({ a: 1 }))));
eq(out, '{\n  "a": 1\n}', 'escaped twice: both levels undone');
check((await page.locator('main').innerText()).includes('2 levels unescaped'), 'says how many levels');
out = await run('Escaped', 'Unescaped', 'Tab\\there\\u00e9');
eq(out, 'Tab\thereé', 'plain escaped text without quotes');

// ---- JSONPath
await open('jsonpath-tester');
await box('JSON').fill(STORE);
const path = page.getByRole('textbox', { name: 'JSONPath' });
const hits = async (p) => {
  await path.fill(p);
  await settle();
  return page.locator('[data-hit-path]').allInnerTexts();
};
eq((await hits('$.store.book[*].author')).length, 4, '[*] picks every book');
eq((await hits('$..price')).join(' '), '$.store.book[0].price $.store.book[1].price $.store.book[2].price $.store.book[3].price $.store.bicycle.price', '.. finds every price, in order');
eq((await hits('$.store.book[?(@.price < 10)].title')).length, 2, 'filter with <');
eq(await page.locator('[data-hit-value]').first().innerText(), '"Sayings of the Century"', 'shows the value');
eq((await hits('$..book[?(@.isbn)]')).length, 2, 'filter on a key existing');
eq((await hits("$..book[?(@.category == 'fiction' && @.price > 10)].author")).length, 2, '&& and ==');
eq((await hits('$..book[-1:].title')).join(), '$.store.book[3].title', 'slice from the end');
eq((await hits('$..book[0,2].title')).length, 2, 'union of indexes');
eq((await hits('$..book[?(@.author =~ /tolkien/i)].title')).length, 1, 'regex match');
eq((await hits('$..book[?(length(@.title) > 15)]')).length, 2, 'length() function');
eq((await hits('$..*')).length > 25, true, '..* walks everything');
await hits('$.store.book[?(@.price <]');
check((await alertText()).length > 0, 'a broken path is explained', await alertText());
check((await page.locator('[data-ideas] button').count()) >= 3, 'suggests paths for this data');
await page.locator('[data-ideas] button').first().click();
await settle();
check((await page.locator('[data-hit]').count()) > 0, 'a suggested path finds matches');
await hits('$..book[?(@.price < 10)].price');
await page.getByRole('button', { name: 'Copy matches' }).click();
eq(JSON.stringify(JSON.parse(await clip())), '[8.95,8.99]', 'copies the matches as JSON');

// ---- JSON to TypeScript
await open('json-to-typescript');
const users = JSON.stringify([{ id: 1, name: 'A', tags: ['x'], owner: { id: 1, name: 'z' } }, { id: 2, name: null, extra: true, author: { id: 3, name: 'y' } }]);
out = await run('JSON', 'Types', users);
await box('Name of the top type').fill('Users');
await settle();
out = await box('Types').inputValue();
check(out.includes('export type Users = User[];'), 'a list at the top: items named in the singular', out.split('\n')[0]);
check(out.includes('name: string | null;') && out.includes('tags?: string[];') && out.includes('extra?: boolean;'), 'nulls and missing keys handled');
check((out.match(/interface Owner/g) ?? []).length === 1 && out.includes('author?: Owner;'), 'the same shape shares one type');
await pick('As', 'type');
await page.getByLabel('readonly').check();
await settle();
out = await box('Types').inputValue();
check(out.includes('export type User = {') && out.includes('readonly id: number;'), 'type and readonly');
await pick('Write', 'Zod');
await settle();
out = await box('Types').inputValue();
check(out.startsWith("import { z } from 'zod';") && out.indexOf('OwnerSchema = z.object') < out.indexOf('UserSchema = z.object'), 'Zod: schemas defined before use');
check(out.includes('name: z.string().nullable(),') && out.includes('owner: OwnerSchema.optional(),'), 'Zod: nullable and optional');
out = await run('JSON', 'Types', '{"odd key": 1, "list": [], "mixed": [1, "a"]}');
check(out.includes('"odd key": number;') || out.includes('"odd key": z.number()'), 'keys that are not names are quoted');
await pick('Write', 'TypeScript');
await settle();
out = await box('Types').inputValue();
check(out.includes('list: unknown[];') && out.includes('mixed: (string | number)[];'), 'empty and mixed lists', out);

await finish(browser, errors);
