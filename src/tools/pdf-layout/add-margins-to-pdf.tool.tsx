import { PDFArray, PDFName, popGraphicsState, pushGraphicsState, rectangle, fill, setFillingColor, type PDFDocument, type PDFPage, type RGB } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField } from '../../ui/fields.tsx';
import { hexToRgb, loadPdfLib, mm, newPdf } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { drawInBox, embedAll } from './place.ts';
import SheetPreview from './SheetPreview.tsx';

interface S {
  linked: boolean;
  all: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  mode: 'grow' | 'shrink';
  color: string;
}

type Sides = { top: number; right: number; bottom: number; left: number };
const sidesOf = (s: S): Sides => (s.linked ? { top: s.all, right: s.all, bottom: s.all, left: s.all } : { top: s.top, right: s.right, bottom: s.bottom, left: s.left });

/** Visible sides (as the reader sees them) turned into page-space sides. */
function toPageSides(v: Sides, rotation: number): Sides {
  if (rotation === 90) return { left: v.top, top: v.right, right: v.bottom, bottom: v.left };
  if (rotation === 180) return { bottom: v.top, left: v.right, top: v.bottom, right: v.left };
  if (rotation === 270) return { right: v.top, bottom: v.right, left: v.bottom, top: v.left };
  return v;
}

/** Paints the margin strips round an inner box, underneath the page's own content. */
function paintStrips(doc: PDFDocument, page: PDFPage, outer: { x: number; y: number; w: number; h: number }, inner: { x: number; y: number; w: number; h: number }, color: RGB, under: boolean) {
  const r = (x: number, y: number, w: number, h: number) => (w > 0 && h > 0 ? [rectangle(x, y, w, h), fill()] : []);
  const ops = [
    pushGraphicsState(),
    setFillingColor(color),
    ...r(outer.x, outer.y, outer.w, inner.y - outer.y),
    ...r(outer.x, inner.y + inner.h, outer.w, outer.y + outer.h - inner.y - inner.h),
    ...r(outer.x, inner.y, inner.x - outer.x, inner.h),
    ...r(inner.x + inner.w, inner.y, outer.x + outer.w - inner.x - inner.w, inner.h),
    popGraphicsState(),
  ];
  if (!under) {
    page.pushOperators(...ops);
    return;
  }
  const ref = doc.context.register(doc.context.contentStream(ops));
  const key = PDFName.of('Contents');
  const contents = page.node.lookup(key);
  if (contents instanceof PDFArray) contents.insert(0, ref);
  else if (contents) page.node.set(key, doc.context.obj([ref, page.node.get(key)!]));
  else page.node.set(key, ref);
}

async function build(pdf: LoadedPdf, s: S, max?: number): Promise<Uint8Array> {
  const v = sidesOf(s);
  const m = { top: mm(v.top), right: mm(v.right), bottom: mm(v.bottom), left: mm(v.left) };
  const white = s.color.toLowerCase() === '#ffffff';
  const color = hexToRgb(/^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#ffffff');
  const src = await loadPdfLib(pdf.bytes, pdf.password);
  if (s.mode === 'grow') {
    // Grow each page's box in place: text, links and form fields stay as they are.
    if (max) for (let i = src.getPageCount() - 1; i >= max; i -= 1) src.removePage(i);
    for (const page of src.getPages()) {
      const c = page.getCropBox();
      const p = toPageSides(m, ((page.getRotation().angle % 360) + 360) % 360);
      const outer = { x: c.x - p.left, y: c.y - p.bottom, w: c.width + p.left + p.right, h: c.height + p.top + p.bottom };
      page.setMediaBox(outer.x, outer.y, outer.w, outer.h);
      page.setCropBox(outer.x, outer.y, outer.w, outer.h);
      for (const k of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(k));
      if (!white) paintStrips(src, page, outer, { x: c.x, y: c.y, w: c.width, h: c.height }, color, true);
    }
    return src.save({ useObjectStreams: true });
  }
  const out = await newPdf();
  const n = max ? Math.min(max, src.getPageCount()) : src.getPageCount();
  for (const p of await embedAll(out, src, [...Array(n).keys()])) {
    const sheet = out.addPage([p.width, p.height]);
    const inner = { x: m.left, y: m.bottom, w: Math.max(10, p.width - m.left - m.right), h: Math.max(10, p.height - m.top - m.bottom) };
    if (!white) paintStrips(out, sheet, { x: 0, y: 0, w: p.width, h: p.height }, inner, color, false);
    drawInBox(sheet, p, inner, 'fit');
  }
  return out.save({ useObjectStreams: true });
}

export default function AddMargins() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to add margins"
      dropHint="Add white space round every page, for binding, notes or printing."
      action="Add margins"
      initial={{ linked: true, all: 10, top: 10, right: 10, bottom: 10, left: 20, mode: 'grow', color: '#ffffff' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="How" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'grow', label: 'Make pages bigger' }, { value: 'shrink', label: 'Keep size, shrink content' }]} />
          <Check label="Same margin on every side" checked={s.linked} onChange={(linked) => set(linked ? { linked } : { linked, top: s.all, right: s.all, bottom: s.all, left: s.all })} />
          {s.linked ? (
            <NumberField label="Margin" unit="mm" value={s.all} min={0} max={200} onChange={(all) => set({ all })} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Top" unit="mm" value={s.top} min={0} max={200} onChange={(top) => set({ top })} />
              <NumberField label="Bottom" unit="mm" value={s.bottom} min={0} max={200} onChange={(bottom) => set({ bottom })} />
              <NumberField label="Left" unit="mm" value={s.left} min={0} max={200} onChange={(left) => set({ left })} />
              <NumberField label="Right" unit="mm" value={s.right} min={0} max={200} onChange={(right) => set({ right })} />
            </div>
          )}
          <ColorField label="Margin colour" value={s.color} onChange={(color) => set({ color })} />
        </>
      )}
      main={({ pdf, s }) => <SheetPreview build={() => build(pdf, s, 2)} deps={[pdf, s]} count={2} labels={['Page 1', 'Page 2']} />}
      blocked={({ s }) => (Object.values(sidesOf(s)).every((v) => !v) ? 'Set a margin bigger than 0.' : null)}
      run={async ({ pdf, s }, progress) => {
        progress('Adding margins…');
        const bytes = await build(pdf, s);
        return { name: `${pdf.name} (margins).pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) };
      }}
    />
  );
}
