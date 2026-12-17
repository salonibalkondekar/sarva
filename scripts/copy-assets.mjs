// Copies the files that libraries load at run time (PDF.js character maps,
// fonts and decoders; the OCR engine) into public/vendor so Sarva serves them
// itself. Nothing is fetched from a CDN. Runs before `dev` and `build`.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'public', 'vendor');

const copies = [
  ['pdfjs-dist/cmaps', 'pdfjs/cmaps'],
  ['pdfjs-dist/standard_fonts', 'pdfjs/standard_fonts'],
  ['pdfjs-dist/iccs', 'pdfjs/iccs'],
  ['pdfjs-dist/wasm', 'pdfjs/wasm'],
  ['tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js'],
  ['tesseract.js-core', 'tesseract/core'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'tesseract/lang/eng.traineddata.gz'],
  // ONNX Runtime (AI models such as background removal): the WebAssembly builds.
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort/ort-wasm-simd-threaded.wasm'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', 'ort/ort-wasm-simd-threaded.jsep.wasm'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', 'ort/ort-wasm-simd-threaded.jsep.mjs'],
  // Speech to text (Whisper via Transformers.js) uses its own ONNX Runtime build; its glue code is bundled, only the WebAssembly is fetched.
  ['@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort-speech/ort-wasm-simd-threaded.asyncify.wasm'],
  // Archives other than ZIP (RAR, 7z, TAR, ISO…): libarchive's worker and its WebAssembly, kept side by side.
  ['libarchive.js/dist/worker-bundle.js', 'libarchive/worker-bundle.js'],
  ['libarchive.js/dist/libarchive.wasm', 'libarchive/libarchive.wasm'],
];

rmSync(out, { recursive: true, force: true });
for (const [from, to] of copies) {
  const src = join(nm, from);
  if (!existsSync(src)) {
    console.warn(`copy-assets: missing ${from}`);
    continue;
  }
  const dest = join(out, to);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true, filter: (p) => !/\.(md|map|d\.ts)$|package\.json$|LICENSE$|index\.js$/.test(p) || p === src });
}
// The OCR engine only uses its LSTM builds; drop the rest to keep the site small.
for (const f of readdirSync(join(out, 'tesseract/core'))) {
  if (!f.includes('lstm')) rmSync(join(out, 'tesseract/core', f));
}
console.log('copy-assets: done');
