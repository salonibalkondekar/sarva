import { useEffect, useState } from 'react';
import { openPdfJs, renderPage } from '../../lib/pdfjs.ts';

/**
 * Shows the first sheets of a layout by building them for real and drawing
 * the result, so the preview is exactly what will be saved.
 */
export default function SheetPreview({ build, deps, count = 2, labels }: { build: () => Promise<Uint8Array>; deps: unknown[]; count?: number; labels?: string[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    const t = setTimeout(async () => {
      try {
        const bytes = await build();
        const doc = await openPdfJs(bytes);
        for (let i = 1; i <= Math.min(count, doc.numPages); i += 1) {
          const c = await renderPage(doc, i, { width: 520 });
          const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85));
          made.push(URL.createObjectURL(blob));
        }
        await doc.loadingTask.destroy();
        if (live) {
          setUrls(made);
          setError('');
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Preview failed.');
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  if (error) return <p className="m-0 text-sm text-danger">{error}</p>;
  return (
    <div className="flex flex-wrap items-start gap-4" data-preview>
      {urls.length === 0 && <div className="aspect-[1.41] w-full max-w-[420px] animate-pulse rounded-lg bg-surface2" />}
      {urls.map((u, i) => (
        <figure key={u} className="m-0 flex max-w-[420px] flex-1 basis-[260px] flex-col gap-1.5">
          <img src={u} alt={labels?.[i] ?? `Sheet ${i + 1}`} className="w-full rounded-[3px] bg-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]" />
          <figcaption className="text-xs font-medium text-ink2">{labels?.[i] ?? `Sheet ${i + 1}`}</figcaption>
        </figure>
      ))}
    </div>
  );
}
