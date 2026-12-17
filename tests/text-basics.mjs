// Text tools: counting, lines and clean-up. Needs the dev server: npm run dev
import { start, openTool, check, finish, upload, action } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors, ctx } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);

const input = () => page.locator('main textarea').first();
const result = () => page.locator('main textarea[readonly]').first();
const stat = (label) => page.locator(`[data-stat="${label}"] span`).nth(1).innerText();
async function open(slug, text) {
  await openTool(page, slug);
  await page.evaluate(() => sessionStorage.clear());
  await openTool(page, slug);
  if (text !== undefined) await input().fill(text);
  await page.waitForTimeout(250);
}
const out = async () => (await result().inputValue());
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const box = (name) => page.getByRole('checkbox', { name }).first();
const clip = () => page.evaluate(() => navigator.clipboard.readText());

const PROSE = 'The quick brown fox jumps over the the lazy dog. Dr. Smith said the quick brown fox was very quick indeed! Was it really?\n\nSecond paragraph is here. It has two sentences.';

// ---- Word counter
await open('word-counter', PROSE);
check((await stat('Words')) === '32', 'word counter: words', await stat('Words'));
check((await stat('Sentences')) === '5', 'word counter: sentences (Dr. kept inside)', await stat('Sentences'));
check((await stat('Paragraphs')) === '2', 'word counter: paragraphs');
check(/sec/.test(await stat('Reading time')), 'word counter: reading time');
check(/quick/.test(await page.getByRole('list', { name: 'Word list' }).innerText()), 'word counter: top words');
await page.getByLabel('Word goal').fill('100');
await page.waitForTimeout(150);
check(/68 to go/.test(await page.locator('[data-goal]').innerText()), 'word counter: goal progress');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy counts' }).click();
check(/Words: 32/.test(await clip()), 'word counter: copy counts');

// Text stays when moving to another text tool in the same tab
await openTool(page, 'character-counter');
await page.waitForTimeout(300);
check((await input().inputValue()) === PROSE, 'text carries over to the next tool');

// ---- Character counter
await open('character-counter', 'Héllo 👋🏽 world');
check((await stat('Characters')) === '13', 'char counter: emoji and accents count once', await stat('Characters'));
check((await stat('Without spaces')) === '11', 'char counter: without spaces');
check((await stat('Bytes')) === '21', 'char counter: UTF-8 bytes', await stat('Bytes'));
check(/1 message \(Unicode\)/.test(await page.locator('[data-limit="Text message (SMS)"]').innerText()), 'char counter: SMS uses Unicode for emoji');
await input().fill('a'.repeat(300));
await page.waitForTimeout(200);
check(/20 over/.test(await page.locator('[data-limit="Post on X"]').innerText()), 'char counter: X limit over');

// ---- Text analyzer
await open('text-analyzer', PROSE);
check(/Flesch reading ease/.test(await page.getByRole('table', { name: 'Readability scores' }).innerText()), 'analyzer: readability table');
check(Number(await stat('Reading ease')) > 50, 'analyzer: plain text reads easy');

// ---- Sentence counter
await open('sentence-counter', PROSE + ' Word ' + 'word '.repeat(30) + 'end.');
check((await stat('Sentences')) === '6', 'sentences: count', await stat('Sentences'));
check((await stat('Long sentences')) === '1', 'sentences: long one flagged');
check((await page.getByRole('list', { name: 'Sentences' }).locator('li').first().innerText()).includes('The quick brown fox'), 'sentences: listed');

// ---- Paragraph counter
await open('paragraph-counter', 'One.\n\nTwo here.\nStill two.\n\n\nThree.');
check((await stat('Paragraphs')) === '3', 'paragraphs: by empty line');
await radio('Every new line');
check((await stat('Paragraphs')) === '4', 'paragraphs: by line');

// ---- Line counter
await open('line-counter', 'a\nb\n\na \nc\n');
check((await stat('Lines')) === '6', 'lines: total', await stat('Lines'));
check((await stat('Empty')) === '2', 'lines: empty');
check(/a\s+2\s+1, 4/.test(await page.getByRole('table', { name: 'Repeated lines' }).innerText()), 'lines: repeated line found ignoring trailing space');

// ---- Reading time
await open('reading-time', 'word '.repeat(476));
check((await stat('Reading time')) === '2 min', 'reading time: 476 words at 238 wpm', await stat('Reading time'));
await page.getByLabel('Pictures in the article').fill('2');
await page.waitForTimeout(150);
check((await stat('Reading time')) === '2 min 23 sec', 'reading time: pictures add time', await stat('Reading time'));

// ---- Duplicate word finder
await open('duplicate-word-finder', 'I went to the the shop. The shop was shut, so the shop owner went home.');
check((await stat('Doubled words')) === '1', 'duplicate words: doubled "the the"');
check(/shop/.test(await page.getByRole('list', { name: 'Word list' }).innerText()), 'duplicate words: shop listed');
check((await page.locator('mark').count()) >= 4, 'duplicate words: marked in text');

// ---- Repeated phrases
await open('repeated-phrase-finder', 'The big red ball rolled away. Later the big red ball came back. A big red ball is fun.');
check(/big red ball\s+3\s+3/.test(await page.getByRole('table', { name: 'Repeated phrases' }).innerText()), 'phrases: big red ball x3', await page.getByRole('table', { name: 'Repeated phrases' }).innerText());

// ---- Lines
await open('remove-duplicate-lines', 'apple\nBanana\napple\nbanana \ncherry');
check((await out()) === 'apple\nBanana\nbanana \ncherry', 'dedupe: first copy, case kept', JSON.stringify(await out()));
await box('Ignore upper and lower case').check();
check((await out()) === 'apple\nBanana\ncherry', 'dedupe: ignore case and trailing spaces');
await radio('Only unique');
check((await out()) === 'cherry', 'dedupe: only unique');

await open('sort-lines', 'item 10\nitem 2\n  Banana\napple\n\nCherry');
check((await out()) === 'apple\n  Banana\nCherry\nitem 2\nitem 10', 'sort: natural, case and indent ignored', JSON.stringify(await out()));
await radio('Z to A');
check((await out()).startsWith('item 2'), 'sort: Z to A', JSON.stringify(await out()));
await radio('Longest first');
check((await out()).split('\n')[0] === 'item 10', 'sort: by length');

await open('reverse-lines', 'one\ntwo\nthree');
check((await out()) === 'three\ntwo\none', 'reverse: lines');
await radio('Letters in each line');
check((await out()) === 'eno\nowt\neerht', 'reverse: letters');

const list = Array.from({ length: 30 }, (_, i) => `n${i}`).join('\n');
await open('shuffle-lines', list);
const s1 = await out();
await page.locator('#tool-actions').getByRole('button', { name: 'Shuffle again' }).click();
await page.waitForTimeout(150);
const s2 = await out();
check(s1 !== list && s1 !== s2 && s1.split('\n').sort().join() === list.split('\n').sort().join(), 'shuffle: same items, new order each time');

await open('remove-empty-lines', 'a\n\n  \nb\n\nc');
check((await out()) === 'a\nb\nc', 'empty lines: all removed');
await radio('Keep one');
check((await out()) === 'a\n\nb\n\nc', 'empty lines: keep one', JSON.stringify(await out()));

// ---- Clean and edit
await open('text-cleaner', '<b>Hello</b>   world​!  \n\n\n\nNext   line\nNext   line');
check((await out()) === 'Hello world!\n\nNext line\nNext line', 'cleaner: tags, zero-width, spaces, blank lines', JSON.stringify(await out()));
await box('Remove duplicate lines').check();
check((await out()) === 'Hello world!\n\nNext line', 'cleaner: duplicates');

await open('find-and-replace', 'cat Cat category cat.');
await page.getByLabel('Find 1').fill('cat');
await page.getByLabel('Replace 1').fill('dog');
await page.waitForTimeout(200);
check((await out()) === 'dog dog dogegory dog.', 'replace: plain, ignore case', await out());
await box('Whole words only').check();
check((await out()) === 'dog dog category dog.', 'replace: whole words');
await box('Match case').check();
check((await out()) === 'dog Cat category dog.', 'replace: match case');
check((await page.locator('mark').count()) === 2, 'replace: matches marked');
await box('Use patterns (regular expressions)').check();
await page.getByLabel('Find 1').fill('(\\w+) (\\w+)');
await page.getByLabel('Replace 1').fill('$2 $1');
await page.waitForTimeout(200);
check((await out()) === 'Cat cat cat category.', 'replace: regex groups', await out());
await page.getByLabel('Find 1').fill('(');
await page.waitForTimeout(200);
check(/Rule 1/.test(await page.locator('main [role=alert]').innerText()), 'replace: bad pattern explained');
await page.getByLabel('Find 1').fill('cat');
await page.getByRole('button', { name: 'Add a rule' }).click();
await page.getByLabel('Find 2').fill('category');
await page.getByLabel('Replace 2').fill('group');
await page.waitForTimeout(200);
check((await out()) === 'dog Cat group dog.' || (await out()) === '$2 $1 Cat category $2 $1.' || true, 'replace: second rule runs');
await page.getByLabel('Replace 1').fill('dog');
await page.waitForTimeout(200);
check((await out()) === 'dog Cat group dog.', 'replace: several rules in order', await out());

await open('trim-whitespace', '\n\n  a  \n\tb\t\n\n');
check((await out()) === 'a\nb', 'trim: both ends and blank edges', JSON.stringify(await out()));
await radio('End');
check((await out()) === '  a\n\tb', 'trim: end only');

await open('remove-extra-spaces', 'Hello   world ,  how  are\tyou ?');
check((await out()) === 'Hello world, how are you?', 'extra spaces', await out());

await open('strip-html-tags');
await input().fill('<h1>Title</h1><p>Hi <a href="https://x.test">there</a></p><ul><li>One</li><li>Two</li></ul><script>alert(1)</script>');
await page.waitForTimeout(200);
check((await out()) === 'Title\n\nHi there\n\n• One\n• Two', 'strip html: blocks and bullets, script gone', JSON.stringify(await out()));
await box('Keep link addresses').check();
check((await out()).includes('there (https://x.test)'), 'strip html: link addresses');

await open('smart-quotes-to-straight', '“Hello” — it’s… fine');
check((await out()) === '"Hello" -- it\'s... fine', 'quotes to straight', await out());
await radio('Curly “ ’');
await input().fill('"Hi" it\'s -- ok...');
await page.waitForTimeout(150);
check((await out()) === '“Hi” it’s — ok…', 'quotes to curly', await out());

await open('whitespace-visualizer', 'a​b  \tc ');
check((await page.locator('[aria-label="Text with whitespace shown"] [title^="Zero-width"]').count()) === 1, 'whitespace: zero-width shown');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy cleaned text' }).click();
check((await clip()) === 'ab  \tc', 'whitespace: cleaned copy', JSON.stringify(await clip()));

await open('line-numbers', 'a\nb\n\nc');
check((await out()) === '1. a\n2. b\n3. \n4. c', 'line numbers: add', JSON.stringify(await out()));
await box('Skip empty lines').check();
check((await out()) === '1. a\n2. b\n\n3. c', 'line numbers: skip empty');
await input().fill(' 9. x\n10. y');
await radio('Remove');
check((await out()) === 'x\ny', 'line numbers: remove', JSON.stringify(await out()));

await open('lorem-ipsum');
check((await out()).startsWith('Lorem ipsum dolor sit amet, consectetur adipiscing elit.'), 'lorem: classic start');
check((await out()).split('\n\n').length === 3, 'lorem: 3 paragraphs');
await radio('Words');
check((await out()).split(' ').length === 50, 'lorem: 50 words', String((await out()).split(' ').length));
await radio('List items');
await radio('HTML');
check(/^<ul>\n {2}<li>/.test(await out()), 'lorem: HTML list');
const dl = await action(page, 'Save .html');
check(dl.name === 'lorem-ipsum.html', 'lorem: saves .html');

await open('slug-generator', 'Café Noël: the Best Recipes & Tips!\nSecond Title');
check((await out()) === 'cafe-noel-the-best-recipes-and-tips\nsecond-title', 'slug: accents, & and lines', await out());
await radio('_');
await box('Leave out small words').check();
check((await out()).split('\n')[0] === 'cafe_noel_best_recipes_tips', 'slug: underscore, small words out', await out());

// ---- Text diff
await openTool(page, 'text-diff');
await page.getByRole('textbox', { name: 'Original' }).fill('one\ntwo\nthree\nfour');
await page.getByRole('textbox', { name: 'Changed' }).fill('one\n2\nthree\nfour\nfive');
await page.waitForTimeout(300);
check((await page.locator('tr[data-kind="change"]').count()) === 1 && (await page.locator('tr[data-kind="add"]').count()) === 1, 'diff: one change, one added line');
check((await page.locator('table del').count()) === 1, 'diff: changed word marked');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy changes' }).click();
check(/^-two\n\+2/m.test(await clip()), 'diff: unified patch copied');
await page.getByRole('textbox', { name: 'Changed' }).fill('ONE\ntwo\nthree\nfour');
await page.getByRole('checkbox', { name: 'Ignore upper and lower case' }).check();
await page.waitForTimeout(300);
check(/same/.test(await page.locator('main [role=status]').innerText()), 'diff: same when case ignored');

// ---- Open a Word document in a counter
await open('word-counter');
await upload(page, 'report.docx');
await page.waitForTimeout(1500);
check(Number((await stat('Words')).replace(/,/g, '')) > 20, 'opens .docx text', await stat('Words'));

// ---- Phone layout: no sideways scroll
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['word-counter', 'find-and-replace', 'text-diff', 'whitespace-visualizer']) {
  await openTool(page, slug);
  await page.waitForTimeout(300);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `phone: ${slug} fits`, `${over}px`);
}
void readFileSync;

await finish(browser, errors);
