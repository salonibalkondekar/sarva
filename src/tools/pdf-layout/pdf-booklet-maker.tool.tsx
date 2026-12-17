import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { loadPdfLib, mm, newPdf, PAGE_SIZES } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { drawInBox, embedAll } from './place.ts';
import SheetPreview from './SheetPreview.tsx';

interface S {
  sheet: 'a4' | 'letter' | 'a3' | 'legal';
  binding: 'ltr' | 'rtl';
  blanks: 'end' | 'start';
  creep: number;
}

/** Page number (0-based, or -1 for blank) in each half of each printed side. */
export function bookletOrder(n: number, blanks: 'end' | 'start'): { left: number; right: number }[] {
  const slots = Math.max(4, Math.ceil(n / 4) * 4);
  const pad = slots - n;
  const at = (k: number) => {
    const p = blanks === 'start' ? k - pad : k;
    return p >= 0 && p < n ? p : -1;
  };
  const sides: { left: number; right: number }[] = [];
  for (let s = 0; s < slots / 4; s += 1) {
    sides.push({ left: at(slots - 1 - 2 * s), right: at(2 * s) });
    sides.push({ left: at(2 * s + 1), right: at(slots - 2 - 2 * s) });
  }
  return sides;
}

async function build(pdf: LoadedPdf, s: S, maxSides?: number): Promise<Uint8Array> {
  const src = await loadPdfLib(pdf.bytes, pdf.password);
  const out = await newPdf();
  const n = src.getPageCount();
  const pages = await embedAll(out, src);
  const [a, b] = PAGE_SIZES[s.sheet].size;
  const [W, H] = [b, a]; // landscape
  const order = bookletOrder(n, s.blanks);
  const sheets = order.length / 2;
  const list = maxSides ? order.slice(0, maxSides) : order;
  list.forEach((side, i) => {
    const sheet = out.addPage([W, H]);
    const sheetNo = Math.floor(i / 2);
    const shift = sheets > 1 ? (mm(s.creep) * sheetNo) / (sheets - 1) : 0;
    const [l, r] = s.binding === 'rtl' ? [side.right, side.left] : [side.left, side.right];
    if (l >= 0) drawInBox(sheet, pages[l], { x: 0, y: 0, w: W / 2, h: H }, 'fit', shift);
    if (r >= 0) drawInBox(sheet, pages[r], { x: W / 2, y: 0, w: W / 2, h: H }, 'fit', -shift);
  });
  return out.save({ useObjectStreams: true });
}

export default function Booklet() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to make a booklet"
      dropHint="Pages are arranged so the printed sheets fold into a book."
      action="Make booklet"
      initial={{ sheet: 'a4', binding: 'ltr', blanks: 'end', creep: 0 }}
      panel={({ s, set, pdf }) => {
        const slots = Math.max(4, Math.ceil(pdf.pages / 4) * 4);
        return (
          <>
            <Segmented label="Sheet size" name="sheet" columns={4} value={s.sheet} onChange={(sheet) => set({ sheet })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'a3', label: 'A3' }, { value: 'legal', label: 'Legal' }]} />
            <Segmented label="Binding" name="binding" value={s.binding} onChange={(binding) => set({ binding })} options={[{ value: 'ltr', label: 'Left (most books)' }, { value: 'rtl', label: 'Right' }]} />
            <Segmented label="Blank pages go" name="blanks" value={s.blanks} disabled={slots === pdf.pages} onChange={(blanks) => set({ blanks })} options={[{ value: 'end', label: 'At the end' }, { value: 'start', label: 'At the start' }]} />
            <NumberField label="Creep (optional)" unit="mm" step={0.1} value={s.creep} min={0} max={5} onChange={(creep) => set({ creep })} />
            <p className="m-0 text-[13px] text-ink2">
              {slots / 4} sheet{slots === 4 ? '' : 's'} of paper{slots > pdf.pages ? `, ${slots - pdf.pages} blank page${slots - pdf.pages === 1 ? '' : 's'} added` : ''}. Print double-sided, flipping on the short edge, then fold.
            </p>
          </>
        );
      }}
      main={({ pdf, s }) => <SheetPreview build={() => build(pdf, s, 2)} deps={[pdf, s]} count={2} labels={['Sheet 1, front', 'Sheet 1, back']} />}
      run={async ({ pdf, s }, progress) => {
        progress('Arranging pages…');
        const bytes = await build(pdf, s);
        return { name: `${pdf.name} (booklet).pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) };
      }}
    />
  );
}
