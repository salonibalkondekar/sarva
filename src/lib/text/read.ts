// Reads a dropped file as text. Plain-text files of any common encoding,
// plus Word documents and PDFs (their text only), all inside the browser.

export const TEXT_EXT = /\.(txt|text|md|markdown|mdown|csv|tsv|log|json|xml|ya?ml|ini|cfg|conf|toml|srt|vtt|html?|css|js|mjs|ts|tsx|jsx|py|java|c|cc|cpp|h|hpp|cs|go|rs|rb|php|sh|bat|ps1|sql|tex|rtf|env)$/i;

export const TEXT_ACCEPT = '.txt,.md,.markdown,.csv,.tsv,.log,.json,.xml,.yaml,.yml,.html,.htm,.tex,.srt,.vtt,.docx,.pdf,text/*';

export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export class NotText extends Error {}

export async function readTextFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith('.docx') || file.type.includes('wordprocessingml')) {
    const mammoth = (await import('mammoth')).default;
    const r = await mammoth.extractRawText({ arrayBuffer: bytes.buffer as ArrayBuffer });
    return r.value.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const { openPdfJs, pageText } = await import('../pdfjs.ts');
    const doc = await openPdfJs(bytes);
    const parts: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) parts.push(await pageText(await doc.getPage(i)));
    await doc.loadingTask.destroy();
    return parts.join('\n\n');
  }
  if (file.type.startsWith('text/') || TEXT_EXT.test(name) || file.type === 'application/json' || file.type === 'application/xml' || !file.type) {
    // Refuse files that are clearly binary (images, zips) even with a text name.
    const sample = bytes.subarray(0, 4096);
    const nul = sample.indexOf(0);
    const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
    if (nul >= 0 && !utf16) throw new NotText(`${file.name} is not a text file.`);
    return decodeText(bytes);
  }
  throw new NotText(`${file.name} is not a text file.`);
}
