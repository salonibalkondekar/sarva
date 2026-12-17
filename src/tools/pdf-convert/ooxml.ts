// Small helpers for writing Office Open XML files (.docx, .pptx) by hand.
import { zip, type Zippable } from 'fflate';

export const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const enc = new TextEncoder();

export function packZip(files: Record<string, string | Uint8Array>, mime: string): Promise<Blob> {
  const data: Zippable = {};
  // [Content_Types].xml first, as Office expects.
  const names = Object.keys(files).sort((a, b) => (a === '[Content_Types].xml' ? -1 : b === '[Content_Types].xml' ? 1 : 0));
  for (const n of names) {
    const v = files[n];
    data[n] = [typeof v === 'string' ? enc.encode(v) : v, { level: typeof v === 'string' ? 6 : 0 }];
  }
  return new Promise((res, rej) => zip(data, (err, out) => (err ? rej(err) : res(new Blob([out as BlobPart], { type: mime })))));
}

export async function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}

export function coreProps(title: string): string {
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${title}</dc:title><dc:creator>Sarva</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

export function appProps(app: string): string {
  return `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>${app}</Application></Properties>`;
}
