import { useEffect, useMemo, useRef, useState } from 'react';
import { diffWords, type Change } from 'diff';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Icon, icons, Slider } from '../../ui/fields.tsx';
import { isPdf, loadPdf, PasswordNeeded, type LoadedPdf } from '../../ui/pdf/load.ts';
import { PasswordBox } from '../../ui/pdf/useSinglePdf.tsx';
import { renderPage, pageText } from '../../lib/pdfjs.ts';
import { downloadBlob } from '../../lib/download.ts';
import { formatBytes } from '../../lib/format.ts';
import { errorText } from '../../ui/run.tsx';
import { Pill } from './common.tsx';

type Slot = { pdf: LoadedPdf | null; locked: { file: File; bytes: Uint8Array; wrong: boolean } | null; error: string; loading: boolean };
const emptySlot: Slot = { pdf: null, locked: null, error: '', loading: false };

function useSlot() {
  const [slot, setSlot] = useState<Slot>(emptySlot);
  async function open(file: File, password?: string, bytes?: Uint8Array) {
    setSlot((s) => ({ ...s, loading: true, error: '' }));
    const data = bytes ?? new Uint8Array(await file.arrayBuffer());
    try {
      const pdf = await loadPdf(file, password, data);
      setSlot({ pdf, locked: null, error: '', loading: false });
    } catch (e) {
      if (e instanceof PasswordNeeded) setSlot({ pdf: null, locked: { file, bytes: data, wrong: e.wrong }, error: '', loading: false });
      else setSlot({ ...emptySlot, error: errorText(e, 'This file could not be opened.') });
    }
  }
  return { slot, open, clear: () => setSlot(emptySlot) };
}

export default function ComparePdfs() {
  const a = useSlot();
  const b = useSlot();

  const addFiles = (files: File[], target?: 'a' | 'b') => {
    const pdfs = files.filter(isPdf);
    if (!pdfs.length) return;
    if (target === 'b') return void b.open(pdfs[0]);
    if (target === 'a') {
      a.open(pdfs[0]);
      if (pdfs[1] && !b.slot.pdf) b.open(pdfs[1]);
      return;
    }
    if (!a.slot.pdf) {
      a.open(pdfs[0]);
      if (pdfs[1]) b.open(pdfs[1]);
    } else b.open(pdfs[0]);
  };

  if (a.slot.pdf && b.slot.pdf) return <Compare key={`${a.slot.pdf.id}-${b.slot.pdf.id}`} a={a.slot.pdf} b={b.slot.pdf} onFiles={(f) => addFiles(f, 'b')} reset={() => { a.clear(); b.clear(); }} />;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <div className="grid w-full max-w-4xl gap-4 md:grid-cols-2">
        <SlotBox label="Original" slot={a.slot} onFiles={(f) => addFiles(f, 'a')} onPassword={(pw) => a.slot.locked && a.open(a.slot.locked.file, pw, a.slot.locked.bytes)} onClear={a.clear} />
        <SlotBox label="Changed version" slot={b.slot} onFiles={(f) => addFiles(f, 'b')} onPassword={(pw) => b.slot.locked && b.open(b.slot.locked.file, pw, b.slot.locked.bytes)} onClear={b.clear} />
      </div>
    </div>
  );
}

function SlotBox({ label, slot, onFiles, onPassword, onClear }: { label: string; slot: Slot; onFiles: (f: File[]) => void; onPassword: (pw: string) => void; onClear: () => void }) {
  return (
    <div className="flex flex-col items-stretch gap-2" data-slot={label}>
      <p className="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      {slot.pdf ? (
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-accent-soft text-accent-strong"><Icon d={icons.check} /></span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-sm">{slot.pdf.file.name}</strong>
            <span className="text-xs text-muted">{slot.pdf.pages} pages · {formatBytes(slot.pdf.file.size)}</span>
          </span>
          <button type="button" className="btn btn-ghost" onClick={onClear}>Change</button>
        </div>
      ) : slot.locked ? (
        <PasswordBox file={slot.locked.file} wrong={slot.locked.wrong} onOpen={onPassword} onCancel={onClear} />
      ) : slot.loading ? (
        <p className="m-0 text-sm text-ink2">Opening…</p>
      ) : (
        <Dropzone variant="hero" title={`Drop the ${label.toLowerCase()}`} accept="application/pdf,.pdf" multiple={label === 'Original'} onFiles={onFiles} />
      )}
      {slot.error && <p role="alert" className="m-0 text-sm text-danger">{slot.error}</p>}
    </div>
  );
}

interface PageResult {
  n: number;
  state: 'same' | 'changed' | 'onlyA' | 'onlyB';
  visual: number;
  added: number;
  removed: number;
  changes: Change[];
}

const W = 280;

async function pixels(pdf: LoadedPdf, n: number, width: number): Promise<HTMLCanvasElement> {
  return renderPage(pdf.doc, n, { width, annotations: true });
}

/** Share of pixels that differ, with a per-channel tolerance (0–255). */
function diffCanvases(ca: HTMLCanvasElement, cb: HTMLCanvasElement, tolerance: number, color?: [number, number, number]): { share: number; overlay?: HTMLCanvasElement } {
  const w = Math.max(ca.width, cb.width);
  const h = Math.max(ca.height, cb.height);
  const get = (c: HTMLCanvasElement) => {
    const x = document.createElement('canvas');
    x.width = w;
    x.height = h;
    const g = x.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(c, 0, 0);
    return g.getImageData(0, 0, w, h);
  };
  const A = get(ca).data;
  const Bimg = get(cb);
  const B = Bimg.data;
  let diff = 0;
  const out = color ? new ImageData(w, h) : null;
  for (let i = 0; i < A.length; i += 4) {
    const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]));
    if (d > tolerance) {
      diff += 1;
      if (out && color) {
        out.data[i] = color[0];
        out.data[i + 1] = color[1];
        out.data[i + 2] = color[2];
        out.data[i + 3] = 210;
      }
    }
  }
  let overlay: HTMLCanvasElement | undefined;
  if (out) {
    overlay = document.createElement('canvas');
    overlay.width = w;
    overlay.height = h;
    overlay.getContext('2d')!.putImageData(out, 0, 0);
  }
  return { share: diff / (w * h), overlay };
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function Compare({ a, b, onFiles, reset }: { a: LoadedPdf; b: LoadedPdf; onFiles: (f: File[]) => void; reset: () => void }) {
  const total = Math.max(a.pages, b.pages);
  const [results, setResults] = useState<PageResult[]>([]);
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState<'side' | 'overlay'>('side');
  const [color, setColor] = useState('#e11d48');
  const [sensitivity, setSensitivity] = useState(70);
  const [showText, setShowText] = useState(true);
  const tolerance = Math.round(((100 - sensitivity) / 100) * 120) + 8;

  // Work through every page in the background for the summary.
  useEffect(() => {
    let live = true;
    setResults([]);
    (async () => {
      for (let n = 1; n <= total && live; n += 1) {
        let r: PageResult;
        if (n > a.pages) r = { n, state: 'onlyB', visual: 1, added: 0, removed: 0, changes: [] };
        else if (n > b.pages) r = { n, state: 'onlyA', visual: 1, added: 0, removed: 0, changes: [] };
        else {
          const [ta, tb] = await Promise.all([pageText(await a.doc.getPage(n)), pageText(await b.doc.getPage(n))]);
          const changes = diffWords(ta, tb);
          const added = changes.filter((c) => c.added).reduce((s, c) => s + (c.value.trim() ? c.value.trim().split(/\s+/).length : 0), 0);
          const removed = changes.filter((c) => c.removed).reduce((s, c) => s + (c.value.trim() ? c.value.trim().split(/\s+/).length : 0), 0);
          const [ca, cb] = await Promise.all([pixels(a, n, W), pixels(b, n, W)]);
          const { share } = diffCanvases(ca, cb, tolerance);
          r = { n, state: share > 0.0005 || added || removed ? 'changed' : 'same', visual: share, added, removed, changes };
        }
        if (live) setResults((prev) => [...prev, r]);
      }
    })().catch((e) => console.error(e));
    return () => {
      live = false;
    };
  }, [a, b, total, tolerance]);

  const changedPages = results.filter((r) => r.state !== 'same');
  const done = results.length === total;
  const cur = results.find((r) => r.n === page);

  const report = () => {
    const lines = [`Comparison of ${a.file.name} and ${b.file.name}`, `${changedPages.length} of ${total} pages differ.`, ''];
    for (const r of results) {
      lines.push(`Page ${r.n}: ${r.state === 'same' ? 'same' : r.state === 'onlyA' ? `only in ${a.file.name}` : r.state === 'onlyB' ? `only in ${b.file.name}` : `changed (${(r.visual * 100).toFixed(1)}% of the page looks different, ${r.added} words added, ${r.removed} removed)`}`);
      for (const c of r.changes) if (c.added || c.removed) lines.push(`  ${c.added ? '+' : '-'} ${c.value.trim()}`);
    }
    return lines.join('\n');
  };

  return (
    <ToolLayout
      onFiles={onFiles}
      overlayText="Drop to replace the changed version"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={reset}>New comparison</button>
          <PrimaryButton label="Download report" disabled={!done} onClick={() => downloadBlob(new Blob([report()], { type: 'text/plain' }), `comparison ${a.name} vs ${b.name}.txt`)} />
        </>
      }
      panelTitle="Differences"
      panel={
        <>
          <p data-compare-summary className="m-0 text-sm">
            {done ? (changedPages.length ? <><strong>{changedPages.length} of {total} pages</strong> differ.</> : <strong>No differences found.</strong>) : <span className="text-ink2">Comparing page {results.length + 1} of {total}…</span>}
          </p>
          <ol className="m-0 flex max-h-64 list-none flex-col gap-0.5 overflow-auto p-0">
            {results.map((r) => (
              <li key={r.n}>
                <button type="button" onClick={() => setPage(r.n)} className={`flex w-full items-center justify-between gap-2 rounded-lg border-0 px-2 py-1 text-left text-[13px] ${page === r.n ? 'bg-accent-soft' : 'bg-transparent hover:bg-surface2'}`}>
                  <span>Page {r.n}</span>
                  {r.state === 'same' ? <Pill>Same</Pill> : r.state === 'changed' ? <Pill tone="warn">{r.added || r.removed ? `+${r.added} −${r.removed}` : 'Changed'}</Pill> : <Pill tone="bad">{r.state === 'onlyA' ? 'Removed' : 'Added'}</Pill>}
                </button>
              </li>
            ))}
          </ol>
          <Segmented label="View" name="mode" value={mode} onChange={setMode} options={[{ value: 'side', label: 'Side by side' }, { value: 'overlay', label: 'Overlay' }]} />
          <ColorField label="Highlight colour" value={color} onChange={setColor} />
          <Slider label="Sensitivity" value={sensitivity} min={0} max={100} onChange={setSensitivity} format={(v) => `${v}%`} />
          <Check label="Show text changes" checked={showText} onChange={setShowText} />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon d={icons.left} /></button>
        <span className="text-sm tabular-nums">Page <strong>{page}</strong> of {total}</span>
        <button type="button" className="icon-btn" aria-label="Next page" disabled={page >= total} onClick={() => setPage(page + 1)}><Icon d={icons.right} /></button>
        {changedPages.length > 0 && (
          <button type="button" className="btn btn-ghost ml-2" onClick={() => { const next = changedPages.find((r) => r.n > page) ?? changedPages[0]; setPage(next.n); }}>Next difference</button>
        )}
        {cur && cur.state === 'changed' && <span className="ml-auto text-[13px] text-ink2">{(cur.visual * 100).toFixed(1)}% of the page looks different</span>}
      </div>
      <PageView a={a} b={b} n={page} mode={mode} color={color} tolerance={tolerance} />
      {showText && cur && cur.state === 'changed' && (cur.added > 0 || cur.removed > 0) && (
        <section className="card p-4" aria-label="Text changes">
          <h3 className="m-0 mb-2 text-sm font-semibold">Text changes on page {page}</h3>
          <p data-text-diff className="m-0 whitespace-pre-wrap text-sm leading-relaxed">
            {cur.changes.map((c, i) =>
              c.added ? <ins key={i} className="rounded bg-accent-soft px-0.5 text-accent-strong no-underline">{c.value}</ins> : c.removed ? <del key={i} className="rounded bg-danger-soft px-0.5 text-danger">{c.value}</del> : <span key={i} className="text-ink2">{c.value}</span>,
            )}
          </p>
        </section>
      )}
      {showText && cur && cur.state === 'changed' && !cur.added && !cur.removed && <p className="m-0 text-[13px] text-ink2">The text on this page is the same; only how it looks has changed.</p>}
    </ToolLayout>
  );
}

function PageView({ a, b, n, mode, color, tolerance }: { a: LoadedPdf; b: LoadedPdf; n: number; mode: 'side' | 'overlay'; color: string; tolerance: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [state, setImgs] = useState<{ key: string; a?: string; b?: string; overlay?: string; blend?: string } | null>(null);
  const key = `${n}:${mode}:${tolerance}:${color}`;
  const imgs = state?.key === key ? state : null;
  const rgb = useMemo(() => hexRgb(color), [color]);

  useEffect(() => {
    let live = true;
    setImgs(null);
    const urls: string[] = [];
    const url = (c: HTMLCanvasElement) => {
      const u = c.toDataURL('image/png');
      urls.push(u);
      return u;
    };
    (async () => {
      const width = Math.min(1400, Math.round(((boxRef.current?.clientWidth ?? 1000) / (mode === 'side' ? 2 : 1)) * Math.min(2, window.devicePixelRatio || 1)));
      const ca = n <= a.pages ? await pixels(a, n, width) : null;
      const cb = n <= b.pages ? await pixels(b, n, width) : null;
      const out: { key: string; a?: string; b?: string; overlay?: string; blend?: string } = { key };
      if (ca) out.a = url(ca);
      if (cb) out.b = url(cb);
      if (ca && cb) {
        const { overlay } = diffCanvases(ca, cb, tolerance, rgb);
        if (overlay) out.overlay = url(overlay);
        const bl = document.createElement('canvas');
        bl.width = overlay!.width;
        bl.height = overlay!.height;
        const g = bl.getContext('2d')!;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, bl.width, bl.height);
        g.globalAlpha = 0.5;
        g.drawImage(ca, 0, 0);
        g.drawImage(cb, 0, 0);
        g.globalAlpha = 1;
        out.blend = url(bl);
      }
      if (live) setImgs(out);
    })().catch((e) => console.error(e));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, key]);

  const frame = (src: string | undefined, label: string, overlay?: string) => (
    <figure className="m-0 flex min-w-0 flex-1 flex-col gap-1.5">
      <figcaption className="truncate text-xs font-medium text-ink2">{label}</figcaption>
      {src ? (
        <div className="relative overflow-hidden rounded-md bg-white shadow-[0_1px_4px_rgb(0_0_0/0.25)]">
          <img src={src} alt={label} className="block w-full" />
          {overlay && <img src={overlay} alt="" aria-hidden="true" className="absolute inset-0 w-full" />}
        </div>
      ) : (
        <div className="flex aspect-[3/4] items-center justify-center rounded-md border-2 border-dashed border-line text-sm text-muted">No page {n} in this file</div>
      )}
    </figure>
  );

  return (
    <div ref={boxRef} data-compare-view={imgs ? n : undefined} className="min-h-40">
      {!imgs ? (
        <div className="h-96 animate-pulse rounded-lg bg-surface2" />
      ) : mode === 'side' ? (
        <div className="flex gap-4">
          {frame(imgs.a, `Original · ${a.file.name}`, imgs.overlay)}
          {frame(imgs.b, `Changed · ${b.file.name}`, imgs.overlay)}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl">{frame(imgs.blend ?? imgs.b ?? imgs.a, 'Both pages on top of each other, differences highlighted', imgs.overlay)}</div>
      )}
    </div>
  );
}
