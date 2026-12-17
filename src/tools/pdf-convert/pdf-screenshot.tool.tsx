import { useEffect, useRef, useState } from 'react';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { canvasToBlob, renderPage, type PdfJsDoc } from '../../lib/pdfjs.ts';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface S {
  page: number;
  rect: Rect | null;
  dpi: number;
  copied: string;
}

async function capture(doc: PdfJsDoc, s: S): Promise<Blob> {
  const full = await renderPage(doc, s.page, { scale: s.dpi / 72 });
  if (!s.rect) return canvasToBlob(full, 'image/png');
  const r = s.rect;
  const sx = Math.round(r.x * full.width);
  const sy = Math.round(r.y * full.height);
  const sw = Math.max(1, Math.round(r.w * full.width));
  const sh = Math.max(1, Math.round(r.h * full.height));
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  out.getContext('2d')!.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
  full.width = full.height = 0;
  return canvasToBlob(out, 'image/png');
}

function PageView({ doc, page, rect, onRect }: { doc: PdfJsDoc; page: number; rect: Rect | null; onRect: (r: Rect | null) => void }) {
  const [url, setUrl] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);

  useEffect(() => {
    let live = true;
    let made = '';
    renderPage(doc, page, { width: 1400 })
      .then((c) => canvasToBlob(c, 'image/jpeg', 0.9))
      .then((b) => {
        made = URL.createObjectURL(b);
        if (live) setUrl(made);
      })
      .catch(() => {});
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [doc, page]);

  const pos = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) };
  };
  const shown = draft ?? rect;

  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto rounded-xl bg-surface2 p-4">
      <div
        ref={box}
        data-shot-page
        className="relative max-w-full cursor-crosshair touch-none select-none bg-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = pos(e);
          setDraft(null);
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const p = pos(e);
          const a = start.current;
          setDraft({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
        }}
        onPointerUp={() => {
          start.current = null;
          if (draft && draft.w > 0.01 && draft.h > 0.01) onRect(draft);
          setDraft(null);
        }}
      >
        {url ? <img src={url} alt={`Page ${page}`} draggable={false} className="block max-h-[calc(100vh-220px)] max-w-full" /> : <div className="h-[60vh] w-[45vh] animate-pulse bg-surface" />}
        {shown && (
          <div
            className="pointer-events-none absolute border-2 border-accent-strong bg-accent-strong/10"
            style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%`, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.35)' }}
          />
        )}
      </div>
    </div>
  );
}

export default function PdfScreenshot() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to take a screenshot"
      dropHint="Drag over the page to capture just part of it, or save the whole page."
      action="Save PNG"
      initial={{ page: 1, rect: null, dpi: 200, copied: '' }}
      panel={({ s, set, pdf, runner }) => (
        <>
          <NumberField label={`Page (of ${pdf.pages})`} value={s.page} min={1} max={pdf.pages} onChange={(page) => set({ page: Math.round(page) || 1, rect: null })} />
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1 px-2" disabled={s.page <= 1} onClick={() => set({ page: s.page - 1, rect: null })}>Previous</button>
            <button type="button" className="btn btn-ghost flex-1 px-2" disabled={s.page >= pdf.pages} onClick={() => set({ page: s.page + 1, rect: null })}>Next</button>
          </div>
          <p className="m-0 text-[13px] text-ink2">
            {s.rect ? 'Capturing the marked area.' : 'Capturing the whole page. Drag over the page to mark an area.'}
          </p>
          {s.rect && <button type="button" className="self-start border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" onClick={() => set({ rect: null })}>Use whole page</button>}
          <Segmented label="Resolution" name="dpi" value={s.dpi} onChange={(dpi) => set({ dpi })} options={[{ value: 96, label: 'Screen' }, { value: 200, label: 'Sharp' }, { value: 300, label: 'Print' }]} />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              try {
                const blob = await capture(pdf.doc, s);
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                set({ copied: 'Copied. Paste it anywhere.' });
              } catch {
                runner.setError('This browser did not allow copying the picture. Use Save PNG instead.');
              }
            }}
          >
            Copy to clipboard
          </button>
          {s.copied && <p role="status" className="m-0 text-[13px] font-medium text-accent-strong">{s.copied}</p>}
        </>
      )}
      main={({ pdf, s, set }) => <PageView doc={pdf.doc} page={Math.min(Math.max(1, s.page), pdf.pages)} rect={s.rect} onRect={(rect) => set({ rect, copied: '' })} />}
      run={async ({ pdf, s }, progress) => {
        progress('Drawing the page…');
        const blob = await capture(pdf.doc, s);
        return { name: `${pdf.name} - page ${s.page}${s.rect ? ' (area)' : ''}.png`, blob };
      }}
    />
  );
}
