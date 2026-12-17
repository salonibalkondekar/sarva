import { useEffect, useMemo, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import { openPdfJs, type PdfJsDoc } from '../../lib/pdfjs.ts';
import type { LayoutOptions } from './layout.ts';

export interface Setup {
  pageSize: string;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  fontSize: number;
  pageNumbers: boolean;
  name: string;
}

export const defaultSetup: Setup = { pageSize: 'a4', orientation: 'portrait', marginMm: 18, fontSize: 11, pageNumbers: false, name: '' };

export function layoutOpts(s: Setup, extra: Partial<LayoutOptions> = {}): LayoutOptions {
  return { pageSize: s.pageSize, orientation: s.orientation, marginMm: s.marginMm, fontSize: s.fontSize, pageNumbers: s.pageNumbers, ...extra };
}

/** Page size, orientation, margin and text size: the settings every create tool shares. */
export function SetupFields({ s, set, fontSizes = [9, 10, 11, 12, 14], namePlaceholder, hide = [] }: { s: Setup; set: (p: Partial<Setup>) => void; fontSizes?: number[]; namePlaceholder: string; hide?: ('fontSize' | 'name' | 'pageNumbers')[] }) {
  return (
    <>
      <Segmented
        label="Page size"
        name="pageSize"
        value={s.pageSize}
        columns={3}
        onChange={(pageSize) => set({ pageSize })}
        options={[
          { value: 'a4', label: 'A4' },
          { value: 'letter', label: 'Letter' },
          { value: 'legal', label: 'Legal' },
          { value: 'a3', label: 'A3' },
          { value: 'a5', label: 'A5' },
          { value: 'tabloid', label: 'Tabloid' },
        ]}
      />
      <Segmented label="Orientation" name="orientation" value={s.orientation} onChange={(orientation) => set({ orientation })} options={[{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
      <Segmented label="Margin" name="margin" value={s.marginMm} onChange={(marginMm) => set({ marginMm })} options={[{ value: 8, label: 'Small' }, { value: 18, label: 'Medium' }, { value: 28, label: 'Large' }]} />
      {!hide.includes('fontSize') && (
        <Segmented label="Text size" name="fontSize" value={s.fontSize} onChange={(fontSize) => set({ fontSize })} options={fontSizes.map((v) => ({ value: v, label: `${v} pt` }))} />
      )}
      {!hide.includes('pageNumbers') && <Check label="Page numbers" checked={s.pageNumbers} onChange={(pageNumbers) => set({ pageNumbers })} />}
      {!hide.includes('name') && <TextField label="File name" value={s.name} placeholder={namePlaceholder} onChange={(name) => set({ name })} />}
    </>
  );
}

/**
 * Shows HTML in a locked-down frame: no scripts, nothing loaded from the
 * web (only pictures already inside the document).
 */
export function SafePreview({ html, title, className = '' }: { html: string; title: string; className?: string }) {
  const clean = useMemo(() => tidy(html), [html]);
  const doc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:"><style>
    body{font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1a1e;background:#fff;margin:0;padding:24px 28px;word-wrap:break-word}
    img{max-width:100%;height:auto}pre{background:#f3f4f5;padding:10px 12px;border-radius:6px;overflow:auto;font-size:13px}
    code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em}:not(pre)>code{background:#f3f4f5;padding:1px 4px;border-radius:4px}
    table{border-collapse:collapse;margin:8px 0}td,th{border:1px solid #d0d3d8;padding:4px 8px;text-align:left}th{background:#eef0f2}
    blockquote{margin:8px 0;padding-left:14px;border-left:3px solid #d0d3d8;color:#444}h1,h2{border-bottom:1px solid #e3e5e8;padding-bottom:4px}
    a{color:#0b66c2}li>input{margin-right:6px}li:has(>input[type=checkbox]){list-style:none;margin-left:-1.2em}
  </style></head><body>${clean}</body></html>`;
  return <iframe title={title} sandbox="" srcDoc={doc} className={`h-full min-h-[420px] w-full rounded-xl border border-line bg-white ${className}`} />;
}

/**
 * Builds the PDF whenever its inputs change (after a short pause) and shows
 * its pages, so what you see is exactly what you download.
 */
export function usePdfPreview(build: (() => Promise<Blob>) | null, deps: unknown[]) {
  const [state, setState] = useState<{ blob: Blob | null; doc: PdfJsDoc | null; error: string; building: boolean }>({ blob: null, doc: null, error: '', building: false });
  const seq = useRef(0);
  useEffect(() => {
    if (!build) return;
    const my = (seq.current += 1);
    setState((s) => ({ ...s, building: true, error: '' }));
    const t = setTimeout(async () => {
      try {
        const blob = await build();
        if (my !== seq.current) return;
        const doc = await openPdfJs(new Uint8Array(await blob.arrayBuffer()));
        if (my !== seq.current) {
          void doc.loadingTask.destroy();
          return;
        }
        setState((s) => {
          void s.doc?.loadingTask.destroy();
          return { blob, doc, error: '', building: false };
        });
      } catch (err) {
        console.error(err);
        if (my === seq.current) setState((s) => ({ ...s, building: false, error: err instanceof Error ? err.message : 'The preview could not be made.' }));
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function PreviewPages({ doc, building, error }: { doc: PdfJsDoc | null; building: boolean; error: string }) {
  if (error) return <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>;
  if (!doc) return <p role="status" className="m-0 text-sm text-ink2">Making the preview…</p>;
  return (
    <div className={`flex flex-col gap-2 transition-opacity ${building ? 'opacity-60' : ''}`}>
      <p className="m-0 text-[13px] text-ink2">
        {doc.numPages} page{doc.numPages === 1 ? '' : 's'}{building ? ' · updating…' : ''}
      </p>
      <PageGrid size={170} items={Array.from({ length: doc.numPages }, (_, i) => ({ key: `${i}`, doc, page: i + 1, label: String(i + 1) }))} />
    </div>
  );
}

/** Reads a text file, guessing UTF-8 and falling back to Windows-1252. */
export async function readText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Removes scripts, frames and web links to pictures before previewing (the frame blocks them anyway). */
function tidy(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, noscript, iframe, object, embed, link, meta, base').forEach((e) => e.remove());
  doc.querySelectorAll('img').forEach((img) => {
    if (!/^(data:image\/|blob:)/i.test(img.getAttribute('src') ?? '')) {
      const alt = doc.createElement('span');
      alt.textContent = img.getAttribute('alt') ? `[${img.getAttribute('alt')}]` : '';
      img.replaceWith(alt);
    }
  });
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
  });
  const styles = Array.from(doc.head.querySelectorAll('style')).map((s) => s.outerHTML).join('');
  return styles + doc.body.innerHTML;
}
