# Sarva

**सर्व · “all of it”.** Every tool for every file, on your own device.

Sarva is a collection of **577 free file tools** for PDFs, images, video, data, code and more. Every tool runs inside your browser, so your files never leave your computer or phone. There is no upload, no account and no watermark.

## What's inside

| Category | Tools | Examples |
|---|---:|---|
| PDF | 67 | Merge, split, compress, edit, sign, OCR, PDF ⇄ Word/Excel/PowerPoint |
| Images | 92 | Convert (JPG, PNG, WebP, AVIF, HEIC…), compress, resize, remove background, upscale |
| Text | 62 | Word counter, Markdown and LaTeX editors, text diff, case converters |
| Audio & Video | 45 | Convert, trim, compress, MP4 to MP3, speech to text, subtitles |
| Data | 33 | CSV Studio, Excel ⇄ CSV/JSON/Numbers, JSON tools, statistics |
| Files | 13 | ZIP, RAR, 7z and TAR, file inspector, batch rename |
| Security | 20 | Password generator, file encryption, hashes, EXIF remover |
| Calculators & Utilities | 80 | Unit converter, loans and EMI, dates and time zones, QR codes, barcodes |
| Business | 24 | Invoices, GST invoices, receipts, quotes, margin and ROI calculators |
| Social Media | 17 | Post and banner sizes, caption and hashtag formatters |
| Developer | 91 | Base64, JSON, regex, JWT, SQL, cURL, subnet calculator, playgrounds |
| Design | 33 | Colour, gradients, shadows, type scales, SVG tools |

## How privacy works

- Files are opened and processed by JavaScript and WebAssembly in the browser tab.
- Heavy engines (PDF.js, the OCR engine, AI models, fonts) are served by Sarva itself. Nothing is loaded from a CDN.
- AI features (background removal, upscaling, speech to text) run the model on your device.
- Sarva only keeps a few preferences in your browser: theme, favourites, recent tools and, for some tools, your saved settings. One button on the Privacy page erases them all.

## Built with

- [Astro](https://astro.build) for static pages, [React](https://react.dev) for the tools, [Tailwind CSS](https://tailwindcss.com) for styling
- PDF: pdf-lib and [PDF.js](https://mozilla.github.io/pdf.js/)
- Media: [Mediabunny](https://mediabunny.dev) with the browser's WebCodecs
- AI: [Transformers.js](https://huggingface.co/docs/transformers.js) and ONNX Runtime Web
- OCR: [Tesseract.js](https://tesseract.projectnaptha.com)
- Spreadsheets: [SheetJS](https://sheetjs.com) · Archives: zip.js and libarchive.js
- Encryption: age-encryption and the @noble libraries
- Icons: [Lucide](https://lucide.dev) (ISC)

## Run it locally

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open <http://localhost:4321/sarva/>.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the built site |
| `npm run list` | Regenerate `docs/tool-list.md` from the catalogue |
| `node scripts/tool-icons.mjs` | Regenerate the Lucide tool icons |

`npm run dev` and `npm run build` first copy vendor files (PDF.js, the OCR engine, decoders and fonts) into `public/vendor/`.

## Tests

The tests drive a real Chrome with Playwright. Start the dev server, then run either of these:

```bash
node tests/pdf-edit.mjs     # one test suite
npm run build && bash scripts/test-all.sh   # every suite plus a quick check of all 577 tools
```

`scripts/test-all.sh` runs 4 jobs at a time (set `JOBS` to change it). It writes a summary to `tests/out/full/_summary.txt`. The sample files used by the tests are in `tests/fixtures/`.

## Project layout

```
src/
  data/catalog.ts     every tool, grouped by category
  data/ready/         the tools that are built, with their descriptions and accepted files
  data/blurbs.ts      the short line shown on each tool card
  tools/              one <name>.tool.tsx per tool, loaded automatically
  ui/                 shared tool parts: drop zone, layout, settings, file lists
  lib/                engines: PDF, images, media, data, security, design…
  components/         site parts: sidebar, search, home page sections
  pages/              routes: home, categories, tools, privacy
public/models/        AI models, with sources and licences in its README
scripts/              asset copying, icon generation, test runner
tests/                browser tests and their sample files
```

To add a tool, give it a slug in `src/data/catalog.ts`. Then add its entry in a file under `src/data/ready/` and write `src/tools/<group>/<impl>.tool.tsx`.

## Third-party models and assets

The AI models in `public/models/` come from Swin2SR, U²-Net (small) and Whisper base. They are released under the Apache-2.0 and MIT licences. Sources and details are in [public/models/README.md](public/models/README.md). The fonts are under the SIL Open Font License.

## Author

Made by [Saloni Balkondekar](https://github.com/salonibalkondekar).
