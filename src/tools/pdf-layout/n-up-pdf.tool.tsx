import { rgb } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import { loadPdfLib, mm, newPdf, PAGE_SIZES } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { drawInBox, embedAll } from './place.ts';
import SheetPreview from './SheetPreview.tsx';

type Sheet = 'a4' | 'letter' | 'a3' | 'source';
type Orient = 'auto' | 'portrait' | 'landscape';
interface S {
  per: number;
  sheet: Sheet;
  orient: Orient;
  order: 'across' | 'down';
  gap: number;
  margin: number;
  borders: boolean;
}

const GRID: Record<number, [number, number]> = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3], 16: [4, 4] };

async function build(pdf: LoadedPdf, s: S, maxSheets?: number): Promise<Uint8Array> {
  const src = await loadPdfLib(pdf.bytes, pdf.password);
  const out = await newPdf();
  const total = src.getPageCount();
  const take = maxSheets ? Math.min(total, maxSheets * s.per) : total;
  const pages = await embedAll(out, src, [...Array(take).keys()]);
  const first = pages[0];
  const [pw, ph] = s.sheet === 'source' ? [Math.min(first.width, first.height), Math.max(first.width, first.height)] : PAGE_SIZES[s.sheet].size;
  const [c0, r0] = GRID[s.per];
  const margin = mm(s.margin);
  const gap = mm(s.gap);
  const scaleFor = (w: number, h: number, cols: number, rows: number) => {
    const cw = (w - 2 * margin - gap * (cols - 1)) / cols;
    const ch = (h - 2 * margin - gap * (rows - 1)) / rows;
    return Math.min(cw / first.width, ch / first.height);
  };
  // Portrait sheet uses the grid as given; landscape swaps columns and rows.
  let landscape = s.orient === 'landscape';
  if (s.orient === 'auto') landscape = scaleFor(ph, pw, r0, c0) > scaleFor(pw, ph, c0, r0) + 1e-6;
  const [W, H] = landscape ? [ph, pw] : [pw, ph];
  const [cols, rows] = landscape ? [r0, c0] : [c0, r0];
  const cw = (W - 2 * margin - gap * (cols - 1)) / cols;
  const ch = (H - 2 * margin - gap * (rows - 1)) / rows;
  for (let i = 0; i < pages.length; i += s.per) {
    const sheet = out.addPage([W, H]);
    for (let k = 0; k < s.per && i + k < pages.length; k += 1) {
      const col = s.order === 'across' ? k % cols : Math.floor(k / rows);
      const row = s.order === 'across' ? Math.floor(k / cols) : k % rows;
      const box = { x: margin + col * (cw + gap), y: H - margin - (row + 1) * ch - row * gap, w: cw, h: ch };
      drawInBox(sheet, pages[i + k], box, 'fit');
      if (s.borders) sheet.drawRectangle({ x: box.x, y: box.y, width: box.w, height: box.h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
    }
  }
  return out.save({ useObjectStreams: true });
}

export default function NUp() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to put several pages on one sheet"
      dropHint="Save paper: 2, 4, 6, 8, 9 or 16 pages per sheet."
      action="Make N-up PDF"
      initial={{ per: 4, sheet: 'a4', orient: 'auto', order: 'across', gap: 4, margin: 6, borders: false }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Pages per sheet" name="per" columns={6} value={s.per} onChange={(per) => set({ per })} options={[2, 4, 6, 8, 9, 16].map((v) => ({ value: v, label: String(v) }))} />
          <Segmented label="Sheet size" name="sheet" columns={4} value={s.sheet} onChange={(sheet) => set({ sheet })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'a3', label: 'A3' }, { value: 'source', label: 'Same' }]} />
          <Segmented label="Orientation" name="orient" value={s.orient} onChange={(orient) => set({ orient })} options={[{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
          <Segmented label="Order" name="order" value={s.order} onChange={(order) => set({ order })} options={[{ value: 'across', label: 'Across, then down' }, { value: 'down', label: 'Down, then across' }]} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Gap" unit="mm" value={s.gap} min={0} max={50} onChange={(gap) => set({ gap })} />
            <NumberField label="Margin" unit="mm" value={s.margin} min={0} max={50} onChange={(margin) => set({ margin })} />
          </div>
          <Check label="Draw a border round each page" checked={s.borders} onChange={(borders) => set({ borders })} />
        </>
      )}
      main={({ pdf, s }) => (
        <>
          <p className="m-0 text-[13px] text-ink2">{Math.ceil(pdf.pages / s.per)} sheet{Math.ceil(pdf.pages / s.per) === 1 ? '' : 's'} from {pdf.pages} pages. First sheet:</p>
          <SheetPreview build={() => build(pdf, s, 1)} deps={[pdf, s]} count={1} />
        </>
      )}
      run={async ({ pdf, s }, progress) => {
        progress('Placing pages…');
        const bytes = await build(pdf, s);
        return { name: `${pdf.name} (${s.per}-up).pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) };
      }}
    />
  );
}
