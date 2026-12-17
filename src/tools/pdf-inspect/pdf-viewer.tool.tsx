import { useEffect, useRef, useState } from 'react';
import 'pdfjs-dist/web/pdf_viewer.css';
import './viewer.css';
import { pdfjs } from '../../lib/pdfjs.ts';
import { useSinglePdf } from '../../ui/pdf/useSinglePdf.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import HeaderActions from '../../ui/HeaderActions.tsx';
import PageThumb from '../../ui/pdf/PageThumb.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { useFileIntake } from '../../ui/useFileIntake.tsx';

type ViewerMod = typeof import('pdfjs-dist/web/pdf_viewer.mjs');
let viewerMod: Promise<ViewerMod> | null = null;
function loadViewer(): Promise<ViewerMod> {
  // The viewer module reads PDF.js from a global when it loads.
  (globalThis as unknown as { pdfjsLib: typeof pdfjs }).pdfjsLib = pdfjs;
  viewerMod ??= import('pdfjs-dist/web/pdf_viewer.mjs');
  return viewerMod;
}

export default function PdfViewer() {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty('Drop a PDF to view it', 'Read, search and zoom. The file is opened on this device only.')}</>;
  return <Viewer key={single.pdf.id} pdf={single.pdf} replace={single.addFiles} clear={single.clear} />;
}

const ZOOMS = [
  { value: 'page-width', label: 'Fit width' },
  { value: 'page-fit', label: 'Fit page' },
  { value: 'auto', label: 'Automatic' },
  { value: '0.5', label: '50%' },
  { value: '0.75', label: '75%' },
  { value: '1', label: '100%' },
  { value: '1.25', label: '125%' },
  { value: '1.5', label: '150%' },
  { value: '2', label: '200%' },
  { value: '3', label: '300%' },
];

function Viewer({ pdf, replace, clear }: { pdf: LoadedPdf; replace: (f: File[]) => void; clear: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ viewer: InstanceType<ViewerMod['PDFViewer']>; bus: InstanceType<ViewerMod['EventBus']> } | null>(null);
  const [page, setPage] = useState(1);
  const [pageText, setPageText] = useState('1');
  const [zoom, setZoom] = useState('auto');
  const [scale, setScale] = useState(1);
  const [thumbs, setThumbs] = useState(true);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<{ current: number; total: number } | null>(null);
  const intake = useFileIntake(replace, true);

  useEffect(() => {
    let live = true;
    const ac = new AbortController();
    loadViewer().then((m) => {
      if (!live || !containerRef.current || !viewerRef.current) return;
      const bus = new m.EventBus();
      const link = new m.PDFLinkService({ eventBus: bus, externalLinkTarget: 2, externalLinkRel: 'noopener noreferrer nofollow' });
      const find = new m.PDFFindController({ eventBus: bus, linkService: link });
      const viewer = new m.PDFViewer({ container: containerRef.current, viewer: viewerRef.current, eventBus: bus, linkService: link, findController: find, textLayerMode: 1, removePageBorders: false } as never);
      link.setViewer(viewer);
      bus.on('pagesinit', () => (viewer.currentScaleValue = 'auto'), { signal: ac.signal });
      bus.on('pagechanging', (e: { pageNumber: number }) => {
        setPage(e.pageNumber);
        setPageText(String(e.pageNumber));
      }, { signal: ac.signal });
      bus.on('scalechanging', (e: { scale: number; presetValue?: string }) => {
        setScale(e.scale);
        setZoom(e.presetValue ?? String(e.scale));
      }, { signal: ac.signal });
      const onCount = (e: { matchesCount: { current: number; total: number } }) => setMatches(e.matchesCount);
      bus.on('updatefindmatchescount', onCount, { signal: ac.signal });
      bus.on('updatefindcontrolstate', onCount, { signal: ac.signal });
      viewer.setDocument(pdf.doc);
      link.setDocument(pdf.doc, null);
      api.current = { viewer, bus };
    });
    return () => {
      live = false;
      ac.abort();
      api.current?.viewer.cleanup();
      api.current = null;
    };
  }, [pdf]);

  // Refit when the area changes size (e.g. thumbnails shown or hidden).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const v = api.current?.viewer;
      if (v && typeof v.currentScaleValue === 'string' && /page|auto/.test(v.currentScaleValue)) v.currentScaleValue = v.currentScaleValue;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (n: number) => {
    const v = api.current?.viewer;
    if (!v) return;
    v.currentPageNumber = Math.max(1, Math.min(pdf.pages, n));
  };
  const setZoomValue = (z: string) => {
    const v = api.current?.viewer;
    if (v) v.currentScaleValue = z;
  };
  const step = (dir: 1 | -1) => {
    const v = api.current?.viewer;
    if (!v) return;
    const next = Math.round(Math.min(5, Math.max(0.25, v.currentScale * (dir > 0 ? 1.2 : 1 / 1.2))) * 100) / 100;
    v.currentScaleValue = String(next);
  };
  const search = (findPrevious = false, again = true) => {
    const bus = api.current?.bus;
    if (!bus) return;
    if (!query.trim()) {
      setMatches(null);
      bus.dispatch('findbarclose', { source: null });
      return;
    }
    bus.dispatch('find', { source: null, type: again ? 'again' : '', query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious, matchDiacritics: false });
  };

  const zoomOptions = ZOOMS.some((z) => z.value === zoom) ? ZOOMS : [...ZOOMS, { value: zoom, label: `${Math.round(scale * 100)}%` }];

  return (
    <div {...intake.dropProps} className="relative flex min-w-0 flex-1 flex-col">
      <HeaderActions>
        <button type="button" className="btn btn-ghost" onClick={clear}>Open another</button>
        <button type="button" className="btn btn-primary" onClick={() => downloadBlob(pdf.file, pdf.file.name)}>
          <Icon d={icons.download} />
          Download
        </button>
      </HeaderActions>
      {intake.over && (
        <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent-strong bg-accent-soft/90">
          <p className="h-display m-0 text-2xl font-semibold">Drop to open this PDF instead</p>
        </div>
      )}
      <div role="toolbar" aria-label="Viewer controls" className="flex flex-wrap items-center gap-1.5 border-b border-line bg-surface px-3 py-1.5">
        <button type="button" className="icon-quiet" aria-label={thumbs ? 'Hide page list' : 'Show page list'} aria-pressed={thumbs} onClick={() => setThumbs(!thumbs)}>
          <Icon d="M4 4h16v16H4zM9 4v16" />
        </button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button type="button" className="icon-quiet" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><Icon d={icons.up} /></button>
        <button type="button" className="icon-quiet" aria-label="Next page" disabled={page >= pdf.pages} onClick={() => go(page + 1)}><Icon d={icons.down} /></button>
        <form
          className="flex items-center gap-1.5 text-[13px] text-ink2"
          onSubmit={(e) => {
            e.preventDefault();
            go(Number(pageText) || 1);
          }}
        >
          <input aria-label="Page number" className="field h-8 min-h-8 w-14 px-2 text-center tabular-nums" inputMode="numeric" value={pageText} onChange={(e) => setPageText(e.target.value.replace(/\D/g, ''))} onBlur={() => go(Number(pageText) || page)} />
          <span className="tabular-nums">of {pdf.pages}</span>
        </form>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button type="button" className="icon-quiet" aria-label="Zoom out" onClick={() => step(-1)}><Icon d={icons.zoomOut} /></button>
        <select aria-label="Zoom" className="field h-8 min-h-8 px-2 text-[13px]" value={zoom} onChange={(e) => setZoomValue(e.target.value)}>
          {zoomOptions.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
        </select>
        <button type="button" className="icon-quiet" aria-label="Zoom in" onClick={() => step(1)}><Icon d={icons.zoomIn} /></button>
        <button type="button" className="icon-quiet" aria-label="Rotate view" onClick={() => { const v = api.current?.viewer; if (v) v.pagesRotation = (v.pagesRotation + 90) % 360; }}><Icon d={icons.rotate} /></button>
        <form
          role="search"
          className="ml-auto flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            search(false, matches !== null);
          }}
        >
          <input
            aria-label="Find in document"
            className="field h-8 min-h-8 w-44 px-2 text-[13px]"
            placeholder="Find in document"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setMatches(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                search(true, true);
              }
              if (e.key === 'Escape') {
                setQuery('');
                setMatches(null);
                api.current?.bus.dispatch('findbarclose', { source: null });
              }
            }}
          />
          <span data-matches className="min-w-16 text-center text-xs tabular-nums text-muted" aria-live="polite">
            {matches ? (matches.total ? `${matches.current} of ${matches.total}` : 'No matches') : ''}
          </span>
          <button type="button" className="icon-quiet" aria-label="Previous match" disabled={!query} onClick={() => search(true, matches !== null)}><Icon d={icons.up} /></button>
          <button type="submit" className="icon-quiet" aria-label="Next match" disabled={!query}><Icon d={icons.down} /></button>
        </form>
      </div>
      <div className="flex h-[75dvh] min-h-[420px] lg:h-[calc(100dvh-104px)]">
        {thumbs && (
          <nav aria-label="Pages" className="hidden w-40 flex-none overflow-y-auto border-r border-line bg-surface p-3 md:block">
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {Array.from({ length: pdf.pages }, (_, i) => (
                <li key={i}>
                  <button type="button" aria-current={page === i + 1 ? 'page' : undefined} aria-label={`Go to page ${i + 1}`} className={`flex w-full flex-col items-center gap-1 rounded-lg border-0 bg-transparent p-1.5 ${page === i + 1 ? 'bg-accent-soft' : 'hover:bg-surface2'}`} onClick={() => go(i + 1)}>
                    <PageThumb doc={pdf.doc} page={i + 1} width={110} className="h-36 w-full" />
                    <span className={`text-xs tabular-nums ${page === i + 1 ? 'font-semibold text-accent-strong' : 'text-ink2'}`}>{i + 1}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="relative min-w-0 flex-1 bg-surface2">
          <div ref={containerRef} className="sarva-viewer absolute inset-0 overflow-auto" tabIndex={0} aria-label="Document pages">
            <div ref={viewerRef} className="pdfViewer" />
          </div>
        </div>
      </div>
    </div>
  );
}
