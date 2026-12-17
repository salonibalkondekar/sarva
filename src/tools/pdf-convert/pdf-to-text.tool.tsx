import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check } from '../../ui/fields.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { linesOf } from './text-extract.ts';

interface S {
  separators: boolean;
  keepLayout: boolean;
  copied: boolean;
}

export async function buildText(pdf: LoadedPdf, pages: number[], s: Pick<S, 'separators' | 'keepLayout'>, progress?: (m: string) => void): Promise<string> {
  const parts: string[] = [];
  for (const [k, i] of pages.entries()) {
    progress?.(`Reading page ${i + 1} (${k + 1} of ${pages.length})…`);
    const lines = await linesOf(pdf.doc, i + 1);
    const text = lines.map((l) => (s.keepLayout ? l.text : l.text.replace(/\t/g, ' '))).join('\n');
    parts.push(s.separators ? `--- Page ${i + 1} ---\n${text}` : text);
  }
  return parts.join(s.separators ? '\n\n' : '\n\n').trim() + '\n';
}

function TextView({ pdf, pages, s, onText }: { pdf: LoadedPdf; pages: number[]; s: S; onText: (t: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [prog, setProg] = useState('');
  const key = pages.join(',');
  useEffect(() => {
    let live = true;
    setText(null);
    buildText(pdf, pages, s, (m) => live && setProg(m)).then((t) => {
      if (!live) return;
      setText(t);
      onText(t);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, key, s.separators, s.keepLayout]);
  if (text === null)
    return (
      <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
        {prog || 'Reading the text…'}
      </p>
    );
  return (
    <>
      {!text.trim() && <p className="m-0 rounded-xl bg-surface2 p-3 text-sm text-ink2">No text found. This may be a scanned PDF: use OCR PDF to read the text from the page pictures.</p>}
      <textarea readOnly aria-label="Extracted text" value={text} className="field min-h-[60vh] flex-1 resize-none py-3 font-mono text-[13px] leading-relaxed" />
    </>
  );
}

let latest = '';

export default function PdfToText() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to get its text"
      dropHint="Copy the text or save it as a .txt file."
      action="Save .txt"
      pick="keep"
      pickInitial="all"
      initial={{ separators: true, keepLayout: false, copied: false }}
      panel={({ s, set }) => (
        <>
          <Check label="Mark where each page starts" checked={s.separators} onChange={(separators) => set({ separators })} />
          <Check label="Keep wide gaps as tabs" hint="Helps keep table columns apart." checked={s.keepLayout} onChange={(keepLayout) => set({ keepLayout })} />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              if (await copyText(latest)) set({ copied: true });
            }}
          >
            {s.copied ? 'Copied' : 'Copy text'}
          </button>
        </>
      )}
      main={({ pdf, sel, s, set }) => <TextView pdf={pdf} pages={sel.list} s={s} onText={(t) => ((latest = t), s.copied && set({ copied: false }))} />}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      run={async ({ pdf, s, sel }, progress) => {
        const text = await buildText(pdf, sel.list, s, progress);
        return { name: `${pdf.name}.txt`, blob: new Blob([text], { type: 'text/plain;charset=utf-8' }) };
      }}
    />
  );
}
