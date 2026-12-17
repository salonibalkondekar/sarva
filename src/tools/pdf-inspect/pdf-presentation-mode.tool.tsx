import { useCallback, useEffect, useRef, useState } from 'react';
import { useSinglePdf, FileBar } from '../../ui/pdf/useSinglePdf.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { renderPage } from '../../lib/pdfjs.ts';

export default function PresentationMode() {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty('Drop a PDF to present it', 'Each page fills the screen, like a slide.')}</>;
  return <Setup key={single.pdf.id} pdf={single.pdf} replace={single.addFiles} clear={single.clear} />;
}

function Setup({ pdf, replace, clear }: { pdf: LoadedPdf; replace: (f: File[]) => void; clear: () => void }) {
  const [startAt, setStartAt] = useState(1);
  const [presenting, setPresenting] = useState(false);
  const [bg, setBg] = useState<'black' | 'white'>('black');
  const [showClock, setShowClock] = useState(true);
  const [auto, setAuto] = useState(0);
  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this PDF instead"
      actions={<PrimaryButton label="Start presenting" icon="M7 4l13 8-13 8z" onClick={() => setPresenting(true)} />}
      panelTitle="Presentation"
      panel={
        <>
          <p className="m-0 text-[13px] text-ink2">Starts at page <strong className="text-ink">{startAt}</strong>. Click a page to start there.</p>
          <Segmented label="Background" name="bg" value={bg} onChange={setBg} options={[{ value: 'black', label: 'Black' }, { value: 'white', label: 'White' }]} />
          <Segmented label="Next page by itself" name="auto" value={auto} onChange={setAuto} columns={4} options={[{ value: 0, label: 'Off' }, { value: 5, label: '5 s' }, { value: 10, label: '10 s' }, { value: 30, label: '30 s' }]} />
          <Check label="Show timer and page number" checked={showClock} onChange={setShowClock} />
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px] text-ink2">
            {[
              ['→ Space', 'Next page'],
              ['← ⇧Space', 'Previous page'],
              ['Home End', 'First, last page'],
              ['B / W', 'Black or white screen'],
              ['G', 'All pages'],
              ['Esc', 'Stop'],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt><kbd className="rounded border border-line bg-surface2 px-1.5 py-0.5 font-sans text-xs font-semibold text-ink">{k}</kbd></dt>
                <dd className="m-0">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      }
    >
      <FileBar pdf={pdf} onChange={clear} />
      <PageGrid
        items={Array.from({ length: pdf.pages }, (_, i) => ({ key: String(i), doc: pdf.doc, page: i + 1, label: String(i + 1), tone: startAt === i + 1 ? ('selected' as const) : undefined }))}
        onToggle={(key) => setStartAt(Number(key) + 1)}
        toggleLabel={(it) => `Start at page ${it.label}`}
      />
      {presenting && <Show pdf={pdf} start={startAt} bg={bg} showClock={showClock} auto={auto} onClose={(at) => { setPresenting(false); setStartAt(at); }} />}
    </ToolLayout>
  );
}

function Show({ pdf, start, bg, showClock, auto, onClose }: { pdf: LoadedPdf; start: number; bg: 'black' | 'white'; showClock: boolean; auto: number; onClose: (at: number) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(start);
  const [url, setUrl] = useState<{ n: number; u: string } | null>(null);
  const [blank, setBlank] = useState<'' | 'black' | 'white'>('');
  const [grid, setGrid] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [chrome, setChrome] = useState(true);
  const cache = useRef(new Map<number, Promise<string>>());
  const pageRef = useRef(page);
  pageRef.current = page;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const close = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onCloseRef.current(pageRef.current);
  }, []);

  const picture = useCallback(
    (n: number) => {
      let p = cache.current.get(n);
      if (!p) {
        const w = window.screen.width * (window.devicePixelRatio || 1);
        const h = window.screen.height * (window.devicePixelRatio || 1);
        p = (async () => {
          const pg = await pdf.doc.getPage(n);
          const vp = pg.getViewport({ scale: 1 });
          const canvas = await renderPage(pdf.doc, n, { scale: Math.min(w / vp.width, h / vp.height) });
          const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'));
          return URL.createObjectURL(blob);
        })();
        cache.current.set(n, p);
      }
      return p;
    },
    [pdf],
  );

  useEffect(() => {
    rootRef.current?.requestFullscreen?.().catch(() => {});
    const onFs = () => {
      if (!document.fullscreenElement) onCloseRef.current(pageRef.current);
    };
    document.addEventListener('fullscreenchange', onFs);
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    const c = cache.current;
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      clearInterval(t);
      c.forEach((p) => p.then((u) => URL.revokeObjectURL(u)));
    };
  }, []);

  useEffect(() => {
    let live = true;
    picture(page).then((u) => live && setUrl({ n: page, u }));
    if (page < pdf.pages) picture(page + 1);
    if (page > 1) picture(page - 1);
    return () => {
      live = false;
    };
  }, [page, picture, pdf.pages]);

  useEffect(() => {
    if (!auto || grid || blank) return;
    const t = setTimeout(() => setPage((p) => (p < pdf.pages ? p + 1 : p)), auto * 1000);
    return () => clearTimeout(t);
  }, [auto, page, grid, blank, pdf.pages]);

  useEffect(() => {
    let t = setTimeout(() => setChrome(false), 2500);
    const move = () => {
      setChrome(true);
      clearTimeout(t);
      t = setTimeout(() => setChrome(false), 2500);
    };
    window.addEventListener('mousemove', move);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', move);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const next = () => setPage((p) => Math.min(pdf.pages, p + 1));
      const prev = () => setPage((p) => Math.max(1, p - 1));
      const k = e.key;
      if (k === 'Escape') {
        if (grid) setGrid(false);
        else close();
      } else if (blank && !['b', 'B', 'w', 'W', '.'].includes(k)) {
        setBlank('');
      } else if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === 'Enter' || (k === ' ' && !e.shiftKey) || k === 'n') next();
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace' || (k === ' ' && e.shiftKey) || k === 'p') prev();
      else if (k === 'Home') setPage(1);
      else if (k === 'End') setPage(pdf.pages);
      else if (k === 'b' || k === 'B' || k === '.') setBlank((b) => (b === 'black' ? '' : 'black'));
      else if (k === 'w' || k === 'W') setBlank((b) => (b === 'white' ? '' : 'white'));
      else if (k === 'g' || k === 'G') setGrid((g) => !g);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdf.pages, grid, blank, close]);

  const mmss = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Presentation"
      data-presenting={page}
      className={`fixed inset-0 z-[100] flex select-none items-center justify-center ${bg === 'black' ? 'bg-black' : 'bg-white'} ${chrome ? '' : 'cursor-none'}`}
      onClick={(e) => {
        if (grid || blank) return setBlank('');
        const x = e.clientX / window.innerWidth;
        setPage((p) => (x < 0.25 ? Math.max(1, p - 1) : Math.min(pdf.pages, p + 1)));
      }}
    >
      {url && <img src={url.u} alt={`Page ${url.n}`} className="max-h-full max-w-full object-contain" draggable={false} />}
      {blank && <div className={`absolute inset-0 ${blank === 'black' ? 'bg-black' : 'bg-white'}`} />}
      {showClock && !blank && (
        <div className={`pointer-events-none absolute bottom-4 right-4 rounded-lg bg-black/60 px-3 py-1.5 text-sm font-semibold tabular-nums text-white transition-opacity duration-500 ${chrome ? 'opacity-100' : 'opacity-40'}`}>
          {mmss} · {page} / {pdf.pages}
        </div>
      )}
      <div className={`absolute left-4 top-4 flex gap-2 transition-opacity duration-300 ${chrome && !blank ? 'opacity-100' : 'pointer-events-none opacity-0'}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rounded-lg border-0 bg-black/60 px-3 py-1.5 text-sm font-semibold text-white" onClick={close}>Stop (Esc)</button>
        <button type="button" className="rounded-lg border-0 bg-black/60 px-3 py-1.5 text-sm font-semibold text-white" onClick={() => setGrid(true)}>All pages (G)</button>
      </div>
      {grid && (
        <div className="absolute inset-0 overflow-auto bg-black/90 p-8" onClick={(e) => e.stopPropagation()}>
          <ol className="m-0 grid list-none gap-4 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
            {Array.from({ length: pdf.pages }, (_, i) => (
              <li key={i}>
                <GridThumb pdf={pdf} n={i + 1} current={page === i + 1} onPick={() => { setPage(i + 1); setGrid(false); }} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function GridThumb({ pdf, n, current, onPick }: { pdf: LoadedPdf; n: number; current: boolean; onPick: () => void }) {
  const [u, setU] = useState('');
  useEffect(() => {
    let live = true;
    let made = '';
    renderPage(pdf.doc, n, { width: 360 }).then((c) => c.toBlob((b) => b && live && setU((made = URL.createObjectURL(b))), 'image/jpeg', 0.8));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [pdf, n]);
  return (
    <button type="button" onClick={onPick} aria-label={`Go to page ${n}`} className={`flex w-full flex-col items-center gap-1.5 rounded-lg border-2 bg-transparent p-2 ${current ? 'border-[#6fcfc4]' : 'border-transparent hover:border-white/40'}`}>
      <span className="flex aspect-[4/3] w-full items-center justify-center">{u && <img src={u} alt="" className="max-h-full max-w-full" />}</span>
      <span className="text-sm font-semibold text-white">{n}</span>
    </button>
  );
}
