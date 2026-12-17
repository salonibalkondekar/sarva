import { useEffect, useRef, useState } from 'react';
import { PDFName } from '@cantoo/pdf-lib';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, NumberField } from '../../ui/fields.tsx';
import { FileBar, useSinglePdf } from '../../ui/pdf/useSinglePdf.tsx';
import { SelectionField, useSelection } from '../../ui/pdf/selection.tsx';
import PageThumb from '../../ui/pdf/PageThumb.tsx';
import { useResetOn, useRunner } from '../../ui/run.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { loadPdfLib, savePdf, toMm, visualFrame, mm } from '../../lib/pdflib.ts';
import { renderPage } from '../../lib/pdfjs.ts';

type Sides = { top: number; right: number; bottom: number; left: number };
type Apply = 'all' | 'odd' | 'even' | 'chosen';
const ZERO: Sides = { top: 0, right: 0, bottom: 0, left: 0 };
const MIN = 10; // smallest crop, mm

export default function CropPdf() {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty('Drop a PDF to crop', 'Trim the edges of pages: drag the frame, type exact margins, or trim white space automatically.')}</>;
  return <Workspace key={single.pdf.id} pdf={single.pdf} replace={single.addFiles} clear={single.clear} />;
}

function Workspace({ pdf, replace, clear }: { pdf: LoadedPdf; replace: (f: File[]) => void; clear: () => void }) {
  const runner = useRunner();
  const sel = useSelection(pdf.pages);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]); // visible size in mm
  const [cur, setCur] = useState(0);
  const [m, setM] = useState<Sides>({ top: 10, right: 10, bottom: 10, left: 10 });
  const [auto, setAuto] = useState<Record<number, Sides> | null>(null);
  const [apply, setApply] = useState<Apply>('all');
  const [cut, setCut] = useState(false);
  const [trimming, setTrimming] = useState('');
  useResetOn(runner, [m, auto, apply, cut, sel.set]);

  useEffect(() => {
    let live = true;
    (async () => {
      const out: { w: number; h: number }[] = [];
      for (let i = 1; i <= pdf.pages; i += 1) {
        const vp = (await pdf.doc.getPage(i)).getViewport({ scale: 1 });
        out.push({ w: toMm(vp.width), h: toMm(vp.height) });
      }
      if (live) setSizes(out);
    })();
    return () => {
      live = false;
    };
  }, [pdf]);

  const applies = (i: number) => (apply === 'all' ? true : apply === 'odd' ? i % 2 === 0 : apply === 'even' ? i % 2 === 1 : sel.set.has(i));
  const sidesFor = (i: number): Sides => (applies(i) ? (auto?.[i] ?? m) : ZERO);

  async function autoTrim() {
    const found: Record<number, Sides> = {};
    for (let i = 0; i < pdf.pages; i += 1) {
      setTrimming(`Looking at page ${i + 1} of ${pdf.pages}…`);
      const canvas = await renderPage(pdf.doc, i + 1, { width: 360 });
      const { width: W, height: H } = canvas;
      const data = canvas.getContext('2d')!.getImageData(0, 0, W, H).data;
      let x0 = W;
      let y0 = H;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const k = (y * W + x) * 4;
          if (data[k] < 240 || data[k + 1] < 240 || data[k + 2] < 240) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      const size = sizes[i];
      if (x1 < 0 || !size) {
        found[i] = ZERO;
        continue;
      }
      const pad = 2; // mm of breathing room
      const px = size.w / W;
      const py = size.h / H;
      found[i] = {
        left: Math.max(0, x0 * px - pad),
        right: Math.max(0, (W - 1 - x1) * px - pad),
        top: Math.max(0, y0 * py - pad),
        bottom: Math.max(0, (H - 1 - y1) * py - pad),
      };
    }
    setTrimming('');
    setAuto(found);
  }

  function setManual(next: Sides) {
    setAuto(null);
    setM(next);
  }

  const go = () =>
    runner.run(async (progress) => {
      progress('Cropping…');
      const doc = await loadPdfLib(pdf.bytes, pdf.password);
      let changed = 0;
      doc.getPages().forEach((page, i) => {
        const s = sidesFor(i);
        if (!s.top && !s.right && !s.bottom && !s.left) return;
        const f = visualFrame(page);
        const a = f.map(mm(s.left), mm(s.bottom));
        const b = f.map(f.width - mm(s.right), f.height - mm(s.top));
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const w = Math.abs(a.x - b.x);
        const h = Math.abs(a.y - b.y);
        if (w < 1 || h < 1) return;
        page.setCropBox(x, y, w, h);
        if (cut) {
          page.setMediaBox(x, y, w, h);
          for (const k of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(k));
        }
        changed += 1;
      });
      if (!changed) throw new Error('Nothing to crop: set a margin bigger than 0, or check which pages it applies to.');
      return { name: `${pdf.name} (cropped).pdf`, blob: await savePdf(doc) };
    });

  const size = sizes[cur];
  const curSides = sidesFor(cur);
  const editable = applies(cur);
  const shown = auto?.[cur] ?? m;

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this PDF instead"
      actions={<PrimaryButton label="Crop PDF" busy={!!runner.busy} onClick={go} />}
      panelTitle="Crop"
      runner={runner}
      panel={
        <>
          <div className="grid grid-cols-2 gap-3">
            {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
              <NumberField key={k} label={k[0].toUpperCase() + k.slice(1)} unit="mm" step={0.5} min={0} value={+shown[k].toFixed(1)} onChange={(v) => setManual({ ...shown, [k]: v })} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" disabled={!!trimming || !sizes.length} onClick={autoTrim}>Auto-trim white margins</button>
            <button type="button" className="btn border-0 bg-transparent text-ink2 hover:bg-surface2" onClick={() => setManual(ZERO)}>Reset</button>
          </div>
          {trimming && <p role="status" className="m-0 text-[13px] text-ink2">{trimming}</p>}
          {auto && <p className="m-0 text-[13px] text-ink2">Each page is trimmed to its own content. Change a number or drag the frame to use one size for all.</p>}
          <Segmented label="Apply to" name="apply" columns={4} value={apply} onChange={setApply} options={[{ value: 'all', label: 'All' }, { value: 'odd', label: 'Odd' }, { value: 'even', label: 'Even' }, { value: 'chosen', label: 'Chosen' }]} />
          {apply === 'chosen' && <SelectionField sel={sel} total={pdf.pages} label="Pages to crop" />}
          <Check label="Cut the pages for good" hint="Also shrinks the page itself, so other apps cannot undo the crop." checked={cut} onChange={setCut} />
        </>
      }
    >
      <FileBar pdf={pdf} onChange={clear} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 xl:flex-row">
        <div className="flex flex-1 flex-col items-center gap-2">
          <div className="flex items-center gap-2">
            <button type="button" className="icon-quiet" aria-label="Previous page" disabled={cur === 0} onClick={() => setCur(cur - 1)}><Icon d={icons.left} /></button>
            <span className="text-sm tabular-nums text-ink2">Page {cur + 1} of {pdf.pages}{!editable ? ' · not cropped' : ''}</span>
            <button type="button" className="icon-quiet" aria-label="Next page" disabled={cur === pdf.pages - 1} onClick={() => setCur(cur + 1)}><Icon d={icons.right} /></button>
          </div>
          {size && <CropView key={cur} pdf={pdf} page={cur} size={size} sides={curSides} editable={editable} onChange={setManual} />}
        </div>
        <ol aria-label="All pages" className="m-0 grid max-h-[70vh] list-none content-start gap-2 overflow-auto p-0 xl:w-[220px]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
          {sizes.map((sz, i) => (
            <li key={i}>
              <button type="button" aria-label={`Show page ${i + 1}`} aria-current={i === cur ? 'true' : undefined} onClick={() => setCur(i)} className={`flex w-full flex-col items-center gap-1 rounded-lg border bg-surface2 p-1.5 ${i === cur ? 'border-accent-strong' : 'border-line'}`}>
                <span className="relative block w-full overflow-hidden" style={{ aspectRatio: `${sz.w} / ${sz.h}` }}>
                  <PageThumb doc={pdf.doc} page={i + 1} width={96} className="absolute inset-0" />
                  <Frame sides={sidesFor(i)} size={sz} thin />
                </span>
                <span className="text-[11px] tabular-nums text-ink2">{i + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </ToolLayout>
  );
}

function Frame({ sides, size, thin }: { sides: Sides; size: { w: number; h: number }; thin?: boolean }) {
  if (!sides.top && !sides.right && !sides.bottom && !sides.left) return null;
  return (
    <span
      className={`pointer-events-none absolute ${thin ? 'border' : 'border-2'} border-accent-strong`}
      style={{
        left: `${(sides.left / size.w) * 100}%`,
        right: `${(sides.right / size.w) * 100}%`,
        top: `${(sides.top / size.h) * 100}%`,
        bottom: `${(sides.bottom / size.h) * 100}%`,
        boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.38)',
      }}
    />
  );
}

type Grip = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

function CropView({ pdf, page, size, sides, editable, onChange }: { pdf: LoadedPdf; page: number; size: { w: number; h: number }; sides: Sides; editable: boolean; onChange: (s: Sides) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ grip: Grip; x: number; y: number; start: Sides } | null>(null);

  const down = (grip: Grip) => (e: React.PointerEvent) => {
    if (!editable) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { grip, x: e.clientX, y: e.clientY, start: sides };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = box.current;
    if (!d || !el) return;
    const r = el.getBoundingClientRect();
    const dx = ((e.clientX - d.x) / r.width) * size.w;
    const dy = ((e.clientY - d.y) / r.height) * size.h;
    const s = { ...d.start };
    const g = d.grip;
    const maxX = size.w - MIN;
    const maxY = size.h - MIN;
    if (g === 'move') {
      const ddx = Math.max(-s.left, Math.min(s.right, dx));
      const ddy = Math.max(-s.top, Math.min(s.bottom, dy));
      s.left += ddx;
      s.right -= ddx;
      s.top += ddy;
      s.bottom -= ddy;
    } else {
      if (g.includes('w')) s.left = Math.max(0, Math.min(maxX - s.right, d.start.left + dx));
      if (g.includes('e')) s.right = Math.max(0, Math.min(maxX - s.left, d.start.right - dx));
      if (g.includes('n')) s.top = Math.max(0, Math.min(maxY - s.bottom, d.start.top + dy));
      if (g.includes('s')) s.bottom = Math.max(0, Math.min(maxY - s.top, d.start.bottom - dy));
    }
    onChange(s);
  };
  const up = () => (drag.current = null);

  const grips: [Grip, string][] = [
    ['nw', 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize'],
    ['ne', 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize'],
    ['sw', 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize'],
    ['se', 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize'],
    ['n', 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize'],
    ['s', 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize'],
    ['w', 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize'],
    ['e', 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize'],
  ];
  const aspect = size.w / size.h;
  return (
    <div
      ref={box}
      data-crop-view
      className="relative touch-none select-none overflow-hidden rounded-[3px] bg-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]"
      style={{ aspectRatio: `${size.w} / ${size.h}`, width: `min(100%, calc(68vh * ${aspect}))` }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <PageThumb doc={pdf.doc} page={page + 1} width={640} className="absolute inset-0 [&_img]:h-full [&_img]:w-full [&_img]:rounded-none [&_img]:shadow-none" />
      {editable && (
        <div
          data-crop-frame
          className="absolute cursor-move border-2 border-accent-strong"
          style={{
            left: `${(sides.left / size.w) * 100}%`,
            right: `${(sides.right / size.w) * 100}%`,
            top: `${(sides.top / size.h) * 100}%`,
            bottom: `${(sides.bottom / size.h) * 100}%`,
            boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.38)',
          }}
          onPointerDown={down('move')}
        >
          {grips.map(([g, cls]) => (
            <span key={g} data-grip={g} onPointerDown={down(g)} className={`absolute h-3.5 w-3.5 rounded-full border-2 border-white bg-accent-strong shadow ${cls}`} />
          ))}
        </div>
      )}
    </div>
  );
}
