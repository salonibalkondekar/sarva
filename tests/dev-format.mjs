import { start, openTool, check, finish } from './lib.mjs';

const { browser, page, errors } = await start();
const open = (slug) => openTool(page, slug, 'main textarea');
const box = (name) => page.getByRole('textbox', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const alertText = async () => ((await page.locator('[role=alert]').count()) ? page.locator('[role=alert]').first().innerText() : '');
/** Fills the input and waits for the (possibly async) result to change. */
const run = async (inLabel, outLabel, text) => {
  const before = (await box(outLabel).count()) ? await box(outLabel).inputValue() : '';
  await box(inLabel).fill(text);
  await page.waitForFunction(
    ([o, b]) => {
      const el = document.querySelector(`textarea[aria-label="${o}"]`);
      return document.querySelector('[role=alert]') || (el && el.value !== b);
    },
    [outLabel, before],
    { timeout: 20000 },
  ).catch(() => {});
  await page.waitForTimeout(250);
  return (await box(outLabel).count()) ? box(outLabel).inputValue() : '';
};
const reread = async (outLabel) => {
  await page.waitForTimeout(700);
  return box(outLabel).inputValue();
};

// ---- SQL formatter
const Q = "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 and o.created_at > '2024-01-01' group by u.id, u.name order by orders desc;";
await open('sql-formatter');
let out = await run('SQL', 'Formatted', Q);
check(out.startsWith('SELECT\n  u.id,\n  u.name,\n  COUNT(o.id) AS orders\nFROM'), 'SQL laid out with upper-case keywords', out.slice(0, 60));
check(out.includes('  LEFT JOIN orders o ON o.user_id = u.id\nWHERE') && out.includes("  AND o.created_at > '2024-01-01'"), 'joins and AND on their own lines');
await pick('Keywords', 'lower');
await pick('Indent', '4');
out = await reread('Formatted');
check(out.startsWith('select\n    u.id,'), 'lower case and 4-space indent', out.slice(0, 20));
await pick('Keywords', 'UPPER');
await pick('Dialect', 'PostgreSQL');
out = await run('SQL', 'Formatted', "select data->>'name' as n, created::date from t where tags @> array['a'] limit 5");
check(out.includes("data ->> 'name' AS n") && out.includes('created::date') && out.includes("ARRAY['a']"), 'PostgreSQL operators and casts', out);
await pick('Dialect', 'SQL Server');
out = await run('SQL', 'Formatted', 'select top 5 [first name] from [dbo].[people]');
check(out.includes('[first name]') && out.includes('[dbo].[people]'), 'SQL Server [names] kept', out);
await run('SQL', 'Formatted', "select 'never closed from t");
check((await alertText()).length > 0, 'unreadable SQL is explained', await alertText());

// ---- SQL minifier
await open('sql-minifier');
out = await run('SQL', 'Minified', "SELECT  a,\n   b   -- a note\nFROM t /* old */ WHERE x = 'keep  -- this' /*+ INDEX(t) */ AND y > - -1;");
check(!out.includes('a note') && !out.includes('old') && !out.includes('\n'), 'comments and line breaks gone', out);
check(out.includes("'keep  -- this'"), 'strings kept exactly', out);
check(out.includes('/*+ INDEX(t) */'), 'optimizer hint kept', out);
check(out.includes('- -1') && out.startsWith('SELECT a,b FROM t WHERE'), 'spaces only where needed, - - not turned into a comment', out);

// ---- YAML formatter
await open('yaml-formatter');
out = await run('YAML', 'Formatted', '# app\nname:   demo\nservers:\n- host: a   # main\n  port: 8080\nzeta: 1\nalpha: {b: 2, a: 1}\n');
eq(out, '# app\nname: demo\nservers:\n  - host: a # main\n    port: 8080\nzeta: 1\nalpha: { b: 2, a: 1 }\n', 'tidied, comments kept');
await page.getByLabel('Sort keys A → Z').check();
await page.getByLabel('Keep comments').uncheck();
await pick('Lists under a key', 'Flush');
out = await reread('Formatted');
eq(out, 'alpha: { a: 1, b: 2 }\nname: demo\nservers:\n- host: a\n  port: 8080\nzeta: 1\n', 'sorted, no comments, flush lists');
await run('YAML', 'Formatted', 'a: [1, 2\nb: 3');
check(/^Line \d+, column \d+/.test(await alertText()), 'YAML mistakes say where', await alertText());
out = await run('YAML', 'Formatted', 'a: 1\n---\nb: 2\n');
eq(out, 'a: 1\n---\nb: 2\n', 'several documents kept');

// ---- YAML ⇄ JSON
await open('yaml-json');
out = await run('YAML or JSON', 'Result', 'base: &b\n  host: x\n  port: 80\nprod:\n  <<: *b\n  port: 443\nid: 12345678901234567890\nwhen: 2024-01-02\n');
eq(JSON.stringify(JSON.parse(out.replace('12345678901234567890', '"BIG"'))), '{"base":{"host":"x","port":80},"prod":{"host":"x","port":443},"id":"BIG","when":"2024-01-02"}', 'YAML → JSON with anchors and merge keys');
check(out.includes('"id": 12345678901234567890'), 'big number exact in JSON');
out = await run('YAML or JSON', 'Result', '{"name":"demo","list":[1,"2",true,null],"n":12345678901234567890,"nested":{"a":"yes"}}');
eq(out, 'name: demo\nlist:\n  - 1\n  - "2"\n  - true\n  - null\n"n": 12345678901234567890\nnested:\n  a: "yes"\n', 'JSON → YAML, quoting anything older readers would misread (yes, n)');
await pick('Several YAML documents', 'JSON Lines');
out = await run('YAML or JSON', 'Result', 'a: 1\n---\nb: 2\n');
eq(out.trim(), '{"a":1}\n{"b":2}', 'several documents as JSON Lines');

// ---- XML formatter
await open('xml-formatter');
out = await run('XML', 'Formatted', '<?xml version="1.0"?><catalog xmlns="urn:x"><book id="1" lang="en"><title>XML &amp; you</title><empty></empty><p>Some <b>bold</b> text</p><!-- note --></book></catalog>');
eq(out, '<?xml version="1.0"?>\n<catalog xmlns="urn:x">\n  <book id="1" lang="en">\n    <title>XML &amp; you</title>\n    <empty/>\n    <p>Some <b>bold</b> text</p>\n    <!-- note -->\n  </book>\n</catalog>\n', 'XML laid out; mixed text left as it was');
await pick('Indent', 'Minify');
await page.getByLabel('Keep comments').uncheck();
out = await reread('Formatted');
eq(out, '<?xml version="1.0"?><catalog xmlns="urn:x"><book id="1" lang="en"><title>XML &amp; you</title><empty/><p>Some <b>bold</b> text</p></book></catalog>', 'minified, comments out');
await run('XML', 'Formatted', '<a><b></a>');
check(/^Line 1, column \d+/.test(await alertText()), 'broken XML says where', await alertText());

// ---- XML validator
await open('xml-validator');
await box('XML').fill('<?xml version="1.0"?>\n<catalog>\n  <book id="1"><title>A</title></book>\n  <book id="1"><title>B</titel></book>\n</catalog>');
await page.waitForTimeout(400);
check((await page.locator('[data-verdict="bad"]').count()) === 1, 'not well-formed is reported');
check((await page.locator('[data-problem]').innerText()).startsWith('Line 4, column'), 'with the right line', await page.locator('[data-problem]').innerText());
await box('XML').fill('<?xml version="1.0"?>\n<catalog>\n  <book id="1"><title>A</title></book>\n  <book id="1"><title>B</title></book>\n</catalog>');
await page.waitForTimeout(400);
check((await page.locator('[data-verdict="good"]').count()) === 1, 'well-formed is reported');
eq((await page.locator('[data-stat="Elements"]').innerText()).split('\n')[1], '5', 'counts elements');
check((await page.locator('[data-dup-ids]').innerText()).includes('1'), 'warns about a repeated id');

// ---- HTML formatter
await open('html-formatter');
out = await run('HTML', 'Formatted', '<!doctype html><html><head><title>Hi</title><style>body{margin:0;color:red}</style></head><body><div class="a"><p>Hello <b>world</b></p><ul><li>One</li><li>Two</li></ul></div><script>const x={a:1};console.log(x)</script></body></html>');
check(out.startsWith('<!doctype html>\n<html>\n  <head>'), 'HTML laid out', out.slice(0, 40));
check(out.includes('      body {\n        margin: 0;') && out.includes('const x = { a: 1 };'), 'CSS and script inside laid out too');
await page.getByLabel('Each attribute on its own line').check();
out = await run('HTML', 'Formatted', '<img src="a.png" alt="A picture" width="100" height="100">');
check(out.includes('<img\n  src="a.png"\n  alt="A picture"'), 'one attribute per line', out);

// ---- CSS formatter
await open('css-formatter');
out = await run('CSS', 'Formatted', 'a{color:red;background:#FFF}@media (max-width:600px){a,b{margin:0 auto}}');
eq(out, 'a {\n  color: red;\n  background: #fff;\n}\n@media (max-width: 600px) {\n  a,\n  b {\n    margin: 0 auto;\n  }\n}\n', 'CSS laid out');
await pick('Language', 'SCSS');
out = await run('CSS', 'Formatted', '$c:red;.a{.b{color:$c;&:hover{color:blue}}}');
check(out.includes('$c: red;') && out.includes('  .b {\n    color: $c;\n    &:hover {'), 'SCSS nesting', out);
await pick('Language', 'CSS');
await run('CSS', 'Formatted', 'a { color: red;');
check((await alertText()).length > 0, 'broken CSS is explained', await alertText());

// ---- CSS minifier
await open('css-minifier');
out = await run('CSS', 'Minified', '/*! keep me */\n/* drop me */\n.a { color: #ffffff; margin: 0px 0px; }\n.b { color: #ffffff; margin: 0px 0px; }\n');
check(out.startsWith('/*! keep me */') && !out.includes('drop me'), 'licence comment kept, others dropped', out);
check(out.includes('#fff') && !out.includes('0px'), 'colours and zero units shortened', out);
check(out.includes('.a,.b{'), 'same rules merged', out);
check(/% smaller/.test(await page.locator('main').innerText()), 'says how much smaller');

// ---- HTML minifier
await open('html-minifier');
out = await run(
  'HTML',
  'Minified',
  '<!DOCTYPE html>\n<html>\n  <head>\n    <!-- a comment -->\n    <!--[if IE]><p>old</p><![endif]-->\n    <style type="text/css">\n      body { color : #ff0000 ; }\n    </style>\n    <script type="application/ld+json">\n      { "a" : 1 }\n    </script>\n  </head>\n  <body>\n    <p class="  x   y ">Hello    <b>big</b>   world</p>\n    <pre>  keep\n   this  </pre>\n    <input type="checkbox" checked="checked" disabled="">\n  </body>\n</html>\n',
);
check(!out.includes('a comment') && out.includes('<!--[if IE]>'), 'comments out, conditional comments kept');
check(out.includes('<p class="x y">Hello <b>big</b> world</p>'), 'spaces collapsed, but kept between words', out);
check(out.includes('<pre>  keep\n   this  </pre>'), 'pre kept exactly');
check(out.includes('body{color:red}') && out.includes('<style>'), 'CSS minified, type="text/css" dropped', out);
check(out.includes('{"a":1}'), 'JSON-LD minified');
check(out.includes('<input type="checkbox" checked disabled>'), 'boolean attributes shortened', out);
check(out.startsWith('<!doctype html><html><head>'), 'no spaces between block tags', out.slice(0, 40));
await page.getByLabel('Drop quotes where safe').check();
out = await reread('Minified');
check(out.includes('<input type=checkbox checked disabled>') && out.includes('<p class="x y">'), 'quotes dropped only where safe');

await finish(browser, errors);
