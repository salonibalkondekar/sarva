// Shared helpers for the browser tests. Needs the dev server: npm run dev
import { chromium } from 'playwright-core';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync, mkdirSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

export const BASE = process.env.BASE || 'http://127.0.0.1:4321/sarva';
export const fx = (n) => decodeURIComponent(new URL(`./fixtures/${n}`, import.meta.url).pathname);
export const out = (n) => decodeURIComponent(new URL(`./out/${n}`, import.meta.url).pathname);
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });

let failed = 0;
let passed = 0;
export function check(ok, label, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra ? `  (${extra})` : ''}`);
  if (ok) passed += 1;
  else failed += 1;
}

export async function start({ media = false, context = {} } = {}) {
  const args = media ? ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen', '--autoplay-policy=no-user-gesture-required'] : [];
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true, permissions: media ? ['camera', 'microphone'] : [], ...context });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|DevTools/.test(m.text()) && errors.push(m.text()));
  return { browser, ctx, page, errors };
}

export async function openTool(page, slug, ready = 'main input[type=file]') {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForSelector(ready, { state: 'attached', timeout: 15000 });
}

export async function upload(page, files) {
  const list = Array.isArray(files) ? files : [files];
  await page.locator('main input[type=file]').first().setInputFiles(list.map((f) => (f.startsWith('/') ? f : fx(f))));
}

/** Clicks a top-bar button and returns the downloaded file's path. */
export async function action(page, label, saveAs, timeout = 60000) {
  const dl = page.waitForEvent('download', { timeout });
  await page.locator('#tool-actions').getByRole('button', { name: label }).click();
  const d = await dl;
  const path = out(saveAs ?? d.suggestedFilename());
  await d.saveAs(path);
  return { path, name: d.suggestedFilename() };
}

export async function pdfInfo(path, password) {
  const bytes = readFileSync(path);
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false });
  const pages = doc.getPages().map((p) => ({ w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), rot: p.getRotation().angle }));
  return { doc, count: pages.length, pages, size: bytes.length };
}

/** Text of each page, via PDF.js. */
export async function pdfText(path, password) {
  const data = new Uint8Array(readFileSync(path));
  const task = pdfjs.getDocument({ data, password, isEvalSupported: false, verbosity: 0, standardFontDataUrl: new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname });
  const doc = await task.promise;
  const texts = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const c = await (await doc.getPage(i)).getTextContent();
    texts.push(c.items.map((it) => it.str).join(' '));
  }
  await task.destroy();
  return texts;
}

export async function finish(browser, errors, label = '') {
  const real = errors.filter((e) => !/Download the React DevTools/.test(e));
  check(real.length === 0, `no browser errors${label ? ` (${label})` : ''}`, real.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
