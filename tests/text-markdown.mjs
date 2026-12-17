// Markdown and LaTeX tools. Needs the dev server: npm run dev
import { start, openTool, check, finish, action } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors, ctx } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);

const input = () => page.locator('main textarea').first();
const out = () => page.locator('main textarea[readonly]').first().inputValue();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const box = (name) => page.getByRole('checkbox', { name }).first();
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const frame = () => page.frameLocator('main iframe').first();
async function open(slug, text) {
  await openTool(page, slug);
  await page.evaluate(() => sessionStorage.clear());
  await openTool(page, slug);
  if (text !== undefined) await input().fill(text);
  await page.waitForTimeout(400);
}

const DOC = `# Project Notes

Intro with a [link](https://example.com) and \`code\`.

## Install

- step one
- step two

## Hello, World!

| Name | Value |
|---|---|
| a | 1 |

- [x] done

![Logo](https://example.com/logo.png)

### Details

See [install](#install), <https://sarva.example> and [ref][r].

[r]: https://ref.example "Ref"
`;

// ---- Editor
await open('markdown-editor', DOC);
check((await frame().locator('h2#hello-world').count()) === 1, 'editor: GitHub-style heading ids');
check((await frame().locator('table td').first().innerText()) === 'a', 'editor: tables');
check((await frame().locator('input[type=checkbox][checked]').count()) === 1, 'editor: task lists');
check((await frame().locator('.web-img').innerText()) === 'Web picture: Logo', 'editor: web picture held back');
await box('Show pictures from the web').check();
await page.waitForTimeout(300);
check((await frame().locator('img').count()) === 1, 'editor: web pictures when allowed');
await box('Show pictures from the web').uncheck();
await input().fill('make this bold');
await input().evaluate((el) => el.setSelectionRange(10, 14));
await page.getByRole('button', { name: 'Bold', exact: true }).click();
check((await input().inputValue()) === 'make this **bold**', 'editor: bold button wraps selection', await input().inputValue());
await page.waitForTimeout(200);
await input().evaluate((el) => { el.focus(); el.setSelectionRange(5, 9); });
await page.keyboard.press('Control+i');
check((await input().inputValue()) === 'make _this_ **bold**', 'editor: Ctrl+I italic', await input().inputValue());
await input().fill(DOC);
await page.waitForTimeout(300);
let dl = await action(page, 'Save .md');
check(dl.name === 'Project Notes.md' && readFileSync(dl.path, 'utf8') === DOC, 'editor: saves .md named after the title', dl.name);
dl = await action(page, 'Save .html');
const html = readFileSync(dl.path, 'utf8');
check(/^<!DOCTYPE html>/.test(html) && html.includes('<title>Project Notes</title>') && html.includes('<h2 id="install">'), 'editor: saves a whole web page');
await radio('Preview');
check((await page.getByRole('textbox', { name: 'Markdown' }).count()) === 0, 'editor: preview-only mode');

await open('markdown-preview', '# Hi\n\n<img src=x onerror="alert(1)"><script>alert(2)</script>**ok**');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy HTML' }).click();
const copied = await clip();
check(!/onerror|<script/i.test(copied) && copied.includes('<strong>ok</strong>'), 'preview: copied HTML is made safe', copied);

// ---- Markdown to HTML
await open('markdown-to-html', DOC);
check((await out()).startsWith('<h1 id="project-notes">Project Notes</h1>'), 'to HTML: fragment with ids');
await radio('Whole web page');
check((await out()).startsWith('<!DOCTYPE html>'), 'to HTML: whole page');
await radio('HTML to paste');
await input().fill('a <b>bold</b> <span onclick="x()">tag</span>');
await page.waitForTimeout(300);
check((await out()).includes('<b>bold</b>') && !(await out()).includes('onclick'), 'to HTML: keeps HTML, drops handlers', await out());
await radio('Show as text');
check((await out()).includes('&lt;b&gt;bold&lt;/b&gt;'), 'to HTML: HTML shown as text', await out());

// ---- HTML to Markdown
await open('html-to-markdown', '<h1>Title</h1><p>Some <strong>bold</strong> and <em>soft</em> <del>old</del>.</p><ul><li>one<ul><li>inner</li></ul></li><li>two</li></ul><ol start="3"><li>c</li><li>d</li></ol><pre><code class="language-js">let a = 1;\n</code></pre><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>x|y</td></tr></table><p><a href="https://e.com">E</a></p>');
const md = await out();
check(md.startsWith('# Title\n\nSome **bold** and _soft_ ~~old~~.'), 'from HTML: headings and inline styles', JSON.stringify(md.slice(0, 60)));
check(md.includes('- one\n  - inner\n- two'), 'from HTML: lists, one space, nested', JSON.stringify(md));
check(md.includes('3. c\n4. d'), 'from HTML: numbered list keeps start', JSON.stringify(md));
check(md.includes('```js\nlet a = 1;\n```'), 'from HTML: fenced code with language');
check(md.includes('| A | B |') && md.includes('| 1 | x\\|y |'), 'from HTML: tables, pipes escaped', JSON.stringify(md));
await radio('At the end');
check(/\[E\]\[1\][\s\S]*\[1\]: https:\/\/e\.com/.test(await out()), 'from HTML: links at the end');

// ---- Table of contents
await open('markdown-toc-generator', DOC);
check((await out()) === '- [Install](#install)\n- [Hello, World!](#hello-world)\n  - [Details](#details)', 'toc: links, title left out', JSON.stringify(await out()));
await radio('1. numbers');
check((await out()).startsWith('1. [Install](#install)\n2. [Hello'), 'toc: numbered');
await radio('- bullets');
await radio('Document with contents');
const withToc = await out();
check(withToc.includes('<!-- toc -->\n\n- [Install](#install)') && withToc.indexOf('<!-- toc -->') < withToc.indexOf('## Install'), 'toc: inserted after the title');
await input().fill(withToc.replace('## Install', '## Setup'));
await page.waitForTimeout(300);
check((await out()).match(/<!-- toc -->/g).length === 1 && (await out()).includes('[Setup](#setup)'), 'toc: updates in place, no second copy');

// ---- Links
await open('markdown-link-extractor', DOC);
check((await out()) === 'https://example.com\nhttps://example.com/logo.png\nhttps://sarva.example\nhttps://ref.example', 'links: all kinds, in order', JSON.stringify(await out()));
const rows = await page.getByRole('table').locator('tbody tr').allInnerTexts();
check(rows[0].startsWith('3\t') && rows[1].startsWith('18\t') && rows[3].startsWith('22\t'), 'links: line numbers', JSON.stringify(rows));
await box('Include links to sections').check();
check((await out()).includes('#install'), 'links: section links on request');
await radio('CSV');
check((await out()).startsWith('Kind,Text,URL,Line'), 'links: CSV', (await out()).split('\n')[0]);

// ---- Formatter
await open('markdown-formatter', '#Title\n* a\n* b\n\n|x|y|\n|-|-|\n|long cell|2|\n\nsome *soft* text');
await page.waitForFunction(() => document.querySelector('main textarea[readonly]')?.value.length > 0, null, { timeout: 15000 });
const f = await out();
check(f.includes('- a\n- b'), 'formatter: bullets made the same', JSON.stringify(f));
check(f.includes('| x         | y   |'), 'formatter: table lined up', JSON.stringify(f));
check(f.includes('_soft_'), 'formatter: italic style', JSON.stringify(f));

// ---- Markdown diff
await openTool(page, 'markdown-diff');
await page.getByRole('textbox', { name: 'Original' }).fill('# A\n\none\ntwo');
await page.getByRole('textbox', { name: 'Changed' }).fill('# A\n\none\n2');
await page.waitForTimeout(300);
check((await page.locator('tr[data-kind="change"]').count()) === 1, 'md diff: one changed line');
await box('Show both documents formatted').check();
await page.waitForTimeout(300);
check((await page.locator('main iframe').count()) === 2, 'md diff: both documents formatted');

// ---- LaTeX
const TEX = String.raw`\documentclass{article}
\title{Test Paper}\author{A. Writer}\date{}
\newcommand{\R}{\mathbb{R}}
\begin{document}
\maketitle
\section{First}
Let $x \in \R$. See \eqref{eq:a} and Section~\ref{sec:two}.\footnote{A note.}
\begin{equation}\label{eq:a} a^2 + b^2 = c^2 \end{equation}
\subsection{Sub}
\section{Second}\label{sec:two}
\begin{tabular}{|l|r|}\hline Name & Value \\ \hline a & 1 \\ \hline\end{tabular}
Bad maths $\frac{1}{$ and \unknowncmd{x}. Safe: <img src=x onerror=alert(1)> \href{javascript:alert(1)}{bad link}.
\end{document}`;
await open('latex-editor', TEX);
const tex = page.getByTestId('tex-preview');
check((await tex.locator('h1, .title').first().innerText()).includes('Test Paper'), 'latex: title from \\maketitle');
const heads = await tex.locator('h2, h3').allInnerTexts();
check(heads.join('|').replace(/\s+/g, '') === '1First|1.1Sub|2Second', 'latex: numbered sections', JSON.stringify(heads));
const body = await tex.innerText();
check(body.includes('(1)') && /See \(1\)/.test(body), 'latex: equation numbered and \\eqref', body.slice(0, 200));
check(/Section\s2/.test(body), 'latex: \\ref to a section');
check((await tex.locator('.katex').count()) >= 2, 'latex: maths typeset with KaTeX');
check((await tex.locator('table td').count()) === 4, 'latex: tabular');
check((await tex.locator('.footnotes li, [id^=fn]').count()) >= 1, 'latex: footnote');
check((await tex.locator('img').count()) === 0 && (await tex.locator('a[href^="javascript"]').count()) === 0, 'latex: no HTML or script links get through');
const probs = await page.getByRole('status', { name: 'Problems' }).innerText();
check(/unknowncmd/.test(probs) && probs.split('\n').length >= 3, 'latex: problems listed', probs);
dl = await action(page, 'Save .tex');
check(dl.name === 'Test Paper.tex' && readFileSync(dl.path, 'utf8') === TEX, 'latex: saves .tex', dl.name);
dl = await action(page, 'Save .html');
check(readFileSync(dl.path, 'utf8').includes('<math'), 'latex: HTML uses MathML (works offline)');

// ---- Phone layout
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['markdown-editor', 'markdown-to-html', 'latex-editor', 'markdown-diff']) {
  await openTool(page, slug);
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `phone: ${slug} fits`, `${over}px`);
}

await finish(browser, errors);
