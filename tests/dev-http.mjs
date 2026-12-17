import { start, openTool, check, finish, upload, fx } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const box = (name) => page.getByRole('textbox', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const settle = (ms = 500) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const result = async (label) => {
  await settle(600);
  return box(label).inputValue();
};

// ---- URL parser
await openTool(page, 'url-parser', 'main input');
const addr = page.getByLabel('Web address');
await addr.fill('xn--bcher-kva.example:8080/a%20b/c?x=1&y=%E2%9C%93&flag&z=a+b#k=v');
await settle();
const part = (id) => page.locator(`[data-part="${id}"] [data-v]`).innerText();
eq(await part('scheme'), 'https (assumed)', 'https added to a bare domain');
eq(await part('unicode'), 'bücher.example', 'punycode host shown as written');
eq(await part('port'), '8080', 'port');
eq(await part('path'), '/a b/c', 'path decoded');
eq((await page.locator('[data-params="query"] [data-param="y"] [data-v]').innerText()).split('\n')[0], '✓', 'parameter decoded');
check((await page.locator('[data-params="query"] [data-param="flag"]').innerText()).includes('(no value)'), 'bare parameter shown');
eq(await page.locator('[data-params="query"] [data-param="z"] [data-v]').innerText().then((t) => t.split('\n')[0]), 'a b', '+ read as a space');
check((await page.locator('[data-params="hash"]').count()) === 1, 'parameters after # listed');
await addr.fill('https://paypal.com@evil.example/login');
await settle();
check((await page.locator('[data-warnings]').innerText()).includes('evil.example'), 'hidden user name warned about');
await addr.fill('https://xn--80ak6aa92e.com');
await settle();
check((await page.locator('[data-warnings]').innerText()).includes('Cyrillic'), 'look-alike letters warned about');

// ---- URL cleaner
await openTool(page, 'url-cleaner', 'main textarea');
await box('Links or text').fill('See https://example.com/page?utm_source=news&utm_medium=email&id=42&fbclid=IwAR123#top. And (https://www.google.com/url?sa=t&url=https%3A%2F%2Fexample.org%2Fa%3Fgclid%3Dx%26q%3D1)!');
eq(await result('Clean'), 'See https://example.com/page?id=42#top. And (https://example.org/a?q=1)!', 'trackers removed, redirect unwrapped, text kept');
check((await page.locator('[data-removed]').innerText()).includes('fbclid'), 'removed list shown');
await box('Links or text').fill('https://www.amazon.in/Desk-Lamp/dp/B0ABCDEFGH/ref=sr_1_3?crid=XYZ&keywords=lamp&qid=1700000000');
eq(await result('Clean'), 'https://www.amazon.in/dp/B0ABCDEFGH', 'Amazon link shortened');
await box('Links or text').fill('https://twitter.com/u/status/1?s=20&t=abc https://example.com/?s=term&t=5');
eq(await result('Clean'), 'https://twitter.com/u/status/1 https://example.com/?s=term&t=5', 'short names only removed on their own sites');
await page.getByText('Drop www.').click();
await page.getByText('Sort what’s left A–Z').click();
await page.getByLabel('Also remove').fill('ref');
await box('Links or text').fill('https://www.example.com/?z=1&ref=home&a=2');
eq(await result('Clean'), 'https://example.com/?a=2&z=1', 'www dropped, sorted, own extra removed');
await openTool(page, 'utm-cleaner', 'main textarea');
await box('Links or text').fill('https://example.com/?utm_source=x&fbclid=y&id=1');
eq(await result('Clean'), 'https://example.com/?fbclid=y&id=1', 'UTM cleaner takes only utm_ tags by default');

// ---- UTM builder
await openTool(page, 'utm-link-builder', 'main input');
await page.getByLabel('Page address').fill('example.com/sale?ref=home');
await page.getByRole('button', { name: 'Google Ads' }).click();
await page.getByLabel('Campaign', { exact: true }).fill('Diwali Sale 2026');
await settle();
const link = () => page.locator('[data-link]').innerText();
eq(await link(), 'https://example.com/sale?ref=home&utm_source=google&utm_medium=cpc&utm_campaign=diwali_sale_2026', 'tagged link built, own query kept');
await pick('Spaces become', '%20');
await page.getByText('Lower case').click();
await settle();
check((await link()).endsWith('utm_campaign=Diwali%20Sale%202026'), 'spaces and case options', await link());
await page.getByLabel('Page address').fill('https://example.com/?utm_source=old');
await settle();
eq((await link()).match(/utm_source/g).length, 1, 'old utm tag replaced, not doubled');
await page.getByLabel('Source', { exact: true }).fill('');
await settle();
check((await page.locator('[data-answer] [data-sub]').innerText()).includes('source'), 'missing source flagged');

// ---- Query string builder
await openTool(page, 'query-string-builder', 'main input');
const full = () => page.locator('[data-full]').innerText();
eq(await full(), 'https://example.com/search?q=red+shoes&size=42&tag=sale&tag=new', 'built with + for spaces and repeated names');
await pick('Same name twice', 'a[]=1');
check((await full()).endsWith('tag%5B%5D=sale&tag%5B%5D=new'), 'brackets style');
await pick('Same name twice', 'a=1,2');
check((await full()).endsWith('tag=sale,new'), 'comma style');
await pick('Spaces become', '%20');
check((await full()).includes('q=red%20shoes'), '%20 spaces');
await page.getByLabel('Use size').uncheck();
check(!(await full()).includes('size'), 'unticked row left out');
await page.getByLabel('Parameters name 5').fill('emoji');
await page.getByLabel('Parameters value 5').fill('✓ & =');
check((await full()).includes('emoji=%E2%9C%93%20%26%20%3D'), 'new row encoded');
await page.getByPlaceholder(/Paste a link/).fill('https://shop.example/list?page=2&sort=price+asc');
await page.getByRole('button', { name: 'Load' }).click();
eq(await full(), 'https://shop.example/list?page=2&sort=price%20asc', 'link loaded for editing');

// ---- Query string parser
await openTool(page, 'query-string-parser', 'main textarea');
await box('Query string or link').fill('https://x.com/p?q=red+shoes&size=42&filter[colour]=red&tags[]=sale&tags[]=new&debug&ok=true');
eq(await result('JSON'), JSON.stringify({ q: 'red shoes', size: 42, filter: { colour: 'red' }, tags: ['sale', 'new'], debug: true, ok: true }, null, 2), 'nested JSON with types');
await page.getByText('Numbers and true/false').click();
check((await result('JSON')).includes('"size": "42"'), 'types off keeps strings');
eq(await page.locator('[data-param]').count(), 7, 'table of all parameters');

// ---- cURL converter
await openTool(page, 'curl-converter', 'main textarea');
await box('cURL command').fill(`curl -sSL -XPOST 'https://api.example.com/v1/users' -H 'Content-Type: application/json' --proxy http://p:8080 -d '{"name":"Asha","tags":["a","b"]}'`);
let code = await result('Code');
check(code.includes("fetch('https://api.example.com/v1/users'") && code.includes("tags: ['a', 'b']") && code.includes('JSON.stringify'), 'fetch code from cURL', code.slice(0, 80));
check((await page.locator('[data-notes]').innerText()).includes('proxy'), 'note for the proxy option');
await page.getByRole('button', { name: 'Python' }).click();
code = await result('Code');
check(code.includes("requests.post('https://api.example.com/v1/users', json=payload)"), 'Python requests', code);
await page.getByRole('button', { name: 'HTTPie' }).click();
code = await result('Code');
check(code.includes('name=Asha') && code.includes(`'tags:=["a","b"]'`), 'HTTPie JSON items', code);
await page.getByRole('button', { name: 'Go' }).click();
check((await result('Code')).includes('http.NewRequest("POST"'), 'Go');
await page.getByRole('button', { name: 'PowerShell' }).click();
check((await result('Code')).includes('Invoke-RestMethod'), 'PowerShell');
await box('cURL command').fill(`curl -u "admin:s3cr't" -F 'avatar=@me.png' -F name=Asha https://example.com/up`);
await page.getByRole('button', { name: 'Python' }).click();
code = await result('Code');
check(code.includes("files = {\n    'avatar': open('me.png', 'rb'),") && code.includes("auth=('admin', 's3cr\\'t')"), 'multipart and basic auth', code);
await box('cURL command').fill('wget https://x.com');
check(((await page.locator('[role=alert]').count()) && (await page.locator('[role=alert]').innerText()).includes('curl')), 'non-cURL explained');
await box('cURL command').fill(`curl -X PUT https://api.example.com/items/7 -H 'X-Key: 1' --data-raw 'hello'`);
await settle(500);
await page.getByText('Edit it as a form').click();
await page.waitForURL(/curl-generator/);
await page.locator('[data-request]').waitFor();
eq(await page.getByLabel('Address').inputValue(), 'https://api.example.com/items/7', 'handed over to the form');

// ---- Generators share the form
const codeText = () => page.locator('[data-code]').innerText();
check((await page.getByRole('radio', { name: 'PUT' }).isChecked()) && (await codeText()).startsWith("curl -X PUT https://api.example.com/items/7 \\\n  -H 'X-Key: 1'"), 'cURL generator writes the form');
await page.getByText('Long option names').click();
check((await codeText()).includes('--request PUT') && (await codeText()).includes('--header'), 'long option names');
await page.getByRole('radio', { name: 'POST' }).check({ force: true });
await pick('Body', 'Form');
await page.getByLabel('Fields name 1').fill('city');
await page.getByLabel('Fields value 1').fill('São Paulo');
check((await codeText()).includes("--data-urlencode 'city=São Paulo'"), 'form fields');
await openTool(page, 'fetch-generator', '[data-request]');
check((await codeText()).includes('new URLSearchParams({') && (await codeText()).includes("city: 'São Paulo'"), 'fetch generator keeps the same request');
await openTool(page, 'axios-code-generator', '[data-request]');
check((await codeText()).includes("import axios from 'axios'"), 'Axios generator');
await openTool(page, 'httpie-command-generator', '[data-request]');
check(/^http \\\n  --form/.test(await codeText()), 'HTTPie generator', (await codeText()).slice(0, 40));
await pick('Sign in', 'Token');
await box('Token').fill('tok_secret_123');
check((await codeText()).includes('Authorization:Bearer tok_secret_123'), 'token used in the code');
check(await page.evaluate(() => !JSON.stringify(sessionStorage).includes('tok_secret_123')), 'token never stored');

// ---- HTTP client (requests answered by the test, nothing leaves the machine)
await page.route('https://api.sarva-test.example/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json', 'access-control-expose-headers': 'x-echo' , 'x-echo': req.method() }, body: JSON.stringify({ got: req.postDataJSON?.() ?? null, auth: req.headers()['authorization'] ?? null }) });
});
await page.route('https://blocked.sarva-test.example/**', (route) => route.abort('connectionrefused'));
await openTool(page, 'http-client', '[data-request]');
check((await page.locator('[data-sends]').innerText()).includes('sends your request'), 'says plainly that it sends');
await page.getByLabel('Address').fill('https://api.sarva-test.example/v1/users');
await page.getByRole('radio', { name: 'POST' }).check({ force: true });
await pick('Body', 'JSON');
await page.getByLabel('Body', { exact: true }).fill('{"name":"Asha"}');
await pick('Sign in', 'Token');
await box('Token').fill('abc');
await page.getByRole('button', { name: 'Send' }).click();
await page.locator('[data-response]').waitFor({ timeout: 10000 });
eq(await page.locator('[data-status]').innerText(), '201 Created', 'status shown');
const body = JSON.parse(await page.locator('[data-body]').innerText());
check(body.got?.name === 'Asha' && body.auth === 'Bearer abc', 'body and token were sent', JSON.stringify(body));
await page.getByRole('radio', { name: /^Headers/ }).check({ force: true });
check((await page.locator('[data-headers]').innerText()).includes('x-echo'), 'shared response headers listed');
await page.getByLabel('Address').fill('https://blocked.sarva-test.example/x');
await page.getByRole('radio', { name: 'GET' }).check({ force: true });
await page.getByRole('button', { name: 'Send' }).click();
await page.locator('[role=alert]').waitFor({ timeout: 10000 });
check((await page.locator('[role=alert]').innerText()).includes('CORS'), 'failed request explained (CORS, offline or blocked)');
// The refused connection above was made on purpose; its console line isn't a page error.
for (let i = errors.length - 1; i >= 0; i--) if (/ERR_CONNECTION_REFUSED/.test(errors[i])) errors.splice(i, 1);

// ---- Status codes
await openTool(page, 'http-status-codes', 'main input');
await page.getByLabel('Search status codes').fill('418');
check((await page.locator('[data-exact]').innerText()).includes("I'm a teapot"), 'exact code card');
await page.getByLabel('Search status codes').fill('too many');
check((await page.locator('[data-code]').first().getAttribute('data-code')) === '429', 'search by words');
await page.getByLabel('Search status codes').fill('');
await page.getByRole('button', { name: 'Unofficial' }).click();
check((await page.locator('[data-code="499"]').count()) === 1 && (await page.locator('[data-code="404"]').count()) === 0, 'unofficial filter');
await page.getByRole('button', { name: '5xx' }).click();
check((await page.locator('[data-code="503"]').innerText()).includes('worth retrying'), 'retry tag');

// ---- Headers reference
await openTool(page, 'http-headers-reference', 'main input');
await page.getByRole('button', { name: 'CORS' }).click();
check((await page.locator('[data-header]').count()) >= 8 && (await page.locator('[data-header="Access-Control-Allow-Origin"]').count()) === 1, 'CORS group');
await page.getByRole('button', { name: 'All', exact: true }).click();
await page.getByLabel('Search headers').fill('hsts');
check((await page.locator('[data-header="Strict-Transport-Security"]').count()) === 1, 'search finds HSTS by its nickname');
await pick('Mode', 'Explain mine');
await page.getByLabel('Headers to explain').fill('HTTP/2 200\ncontent-type: text/html; charset=utf-8\ncache-control: max-age=600\nx-powered-by: Express\nx-my-thing: 1\nstrict-transport-security: max-age=31536000\nx-content-type-options: nosniff');
check((await page.locator('[data-line="x-powered-by"]').innerText()).includes('Best removed'), 'pasted header explained');
check((await page.locator('[data-line="x-my-thing"]').innerText()).includes('custom'), 'custom header recognised');
eq(await page.locator('[data-check="X-Content-Type-Options"]').getAttribute('data-ok'), 'yes', 'nosniff passes');
eq(await page.locator('[data-check="Content-Security-Policy"]').getAttribute('data-ok'), 'no', 'missing CSP flagged');

// ---- MIME
await openTool(page, 'mime-type-lookup', 'main input');
await page.getByLabel('Search types').fill('.webp');
eq(await page.locator('[data-mime] [data-type]').first().innerText(), 'image/webp', 'extension to type');
await page.getByLabel('Search types').fill('application/pdf');
eq(await page.locator('[data-mime]').first().getAttribute('data-mime'), 'pdf', 'type to extension');
await page.getByLabel('Search types').fill('.ts');
check((await page.locator('[data-mime]').allInnerTexts()).slice(0, 2).every((t) => t.startsWith('.ts')) && (await page.locator('[data-mime] [data-type]').allInnerTexts()).includes('video/mp2t'), 'both meanings of .ts first');
await page.getByLabel('Search types').fill('');
await page.getByRole('button', { name: 'Fonts' }).click();
eq(await page.locator('[data-mime]').count(), 6, 'fonts group');
await page.locator('main').evaluate(() => 0);
await page.locator('main input[type=file]').first().setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]) });
await page.locator('[data-found]').waitFor();
eq(await page.locator('[data-real]').first().innerText(), 'image/png', 'file identified by its bytes');
check((await page.locator('[data-mismatch]').count()) === 1, 'name that lies is flagged');

await finish(browser, errors, 'dev-http');
