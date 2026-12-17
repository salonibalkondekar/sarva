import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { loadPdfLib, mm, newPdf, PAGE_SIZES } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { drawInBox, embedAll, type Fit } from './place.ts';
import SheetPreview from './SheetPreview.tsx';

type Size = 'a4' | 'letter' | 'legal' | 'a3' | 'a5' | 'custom';
interface S {
  size: Size;
  cw: number;
  ch: number;
  unit: 'mm' | 'in';
  orient: 'auto' | 'portrait' | 'landscape';
  fit: Fit;
}

function target(s: S): [number, number] {
  if (s.size !== 'custom') return PAGE_SIZES[s.size].size;
  const k = s.unit === 'mm' ? mm(1) : 72;
  const w = Math.max(10, s.cw * k);
  const h = Math.max(10, s.ch * k);
  return [Math.min(w, h), Math.max(w, h)];
}

async function build(pdf: LoadedPdf, s: S, max?: number): Promise<Uint8Array> {
  const src = await loadPdfLib(pdf.bytes, pdf.password);
  const out = await newPdf();
  const n = max ? Math.min(max, src.getPageCount()) : src.getPageCount();
  const pages = await embedAll(out, src, [...Array(n).keys()]);
  const [pw, ph] = target(s);
  for (const p of pages) {
    const land = s.orient === 'landscape' || (s.orient === 'auto' && p.width > p.height);
    const [W, H] = land ? [ph, pw] : [pw, ph];
    const sheet = out.addPage([W, H]);
    drawInBox(sheet, p, { x: 0, y: 0, w: W, h: H }, s.fit);
  }
  return out.save({ useObjectStreams: true });
}

export default function ResizePages() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to change its page size"
      dropHint="Make every page A4, Letter or any size, with the content scaled to match."
      action="Resize pages"
      initial={{ size: 'a4', cw: 210, ch: 297, unit: 'mm', orient: 'auto', fit: 'fit' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="New page size" name="size" columns={3} value={s.size} onChange={(size) => set({ size })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'legal', label: 'Legal' }, { value: 'a3', label: 'A3' }, { value: 'a5', label: 'A5' }, { value: 'custom', label: 'Custom' }]} />
          {s.size === 'custom' && (
            <>
              <Segmented label="Unit" name="unit" value={s.unit} onChange={(unit) => set(unit === s.unit ? {} : unit === 'in' ? { unit, cw: +(s.cw / 25.4).toFixed(2), ch: +(s.ch / 25.4).toFixed(2) } : { unit, cw: Math.round(s.cw * 25.4), ch: Math.round(s.ch * 25.4) })} options={[{ value: 'mm', label: 'Millimetres' }, { value: 'in', label: 'Inches' }]} />
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Width" unit={s.unit} step={s.unit === 'in' ? 0.1 : 1} value={s.cw} min={1} onChange={(cw) => set({ cw })} />
                <NumberField label="Height" unit={s.unit} step={s.unit === 'in' ? 0.1 : 1} value={s.ch} min={1} onChange={(ch) => set({ ch })} />
              </div>
            </>
          )}
          <Segmented label="Orientation" name="orient" value={s.orient} onChange={(orient) => set({ orient })} options={[{ value: 'auto', label: 'Match each page' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
          <Segmented label="Content" name="fit" value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'fit', label: 'Fit' }, { value: 'fill', label: 'Fill' }, { value: 'stretch', label: 'Stretch' }]} />
        </>
      )}
      main={({ pdf, s }) => <SheetPreview build={() => build(pdf, s, 2)} deps={[pdf, s]} count={2} labels={['Page 1', 'Page 2']} />}
      run={async ({ pdf, s }, progress) => {
        progress('Resizing pages…');
        const bytes = await build(pdf, s);
        return { name: `${pdf.name} (resized).pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) };
      }}
    />
  );
}
