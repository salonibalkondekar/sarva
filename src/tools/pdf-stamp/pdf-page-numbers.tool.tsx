import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, NumberField } from '../../ui/fields.tsx';
import type { Spot } from '../../lib/pdflib.ts';
import StampPreview, { TextStampView } from './Preview.tsx';
import { PagesField, pageSet, SpotPicker } from './fields.tsx';
import { drawTextStamp, formatNumber, type NumFormat } from './stamp.ts';
import { stampEach, stampedName } from './run.ts';

interface S {
  spot: Spot;
  format: NumFormat;
  start: number;
  skip: number;
  range: string;
  size: number;
  color: string;
  margin: number;
}

/** Page index → the number printed on it (or null when not numbered). */
function numbering(s: S, total: number) {
  const set = pageSet(s.range, total) ?? new Set<number>();
  const chosen = [...set].filter((i) => i >= s.skip).sort((a, b) => a - b);
  const map = new Map<number, number>();
  chosen.forEach((i, k) => map.set(i, s.start + k));
  return { map, last: s.start + chosen.length - 1 };
}

export default function PageNumbers() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to add page numbers"
      dropHint="Choose the style and position. You see the result before saving."
      action="Add page numbers"
      initial={{ spot: 'bottom-center', format: 'n', start: 1, skip: 0, range: '', size: 11, color: '#222222', margin: 28 }}
      panel={({ s, set, pdf }) => (
        <>
          <SpotPicker value={s.spot} onChange={(spot) => set({ spot })} />
          <Segmented
            label="Style"
            name="format"
            columns={3}
            value={s.format}
            onChange={(format) => set({ format })}
            options={[
              { value: 'n', label: '1' },
              { value: 'page-n', label: 'Page 1' },
              { value: 'page-n-of', label: 'Page 1 of N' },
              { value: 'n-of', label: '1 / N' },
              { value: 'dash', label: '- 1 -' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Start at" value={s.start} min={0} onChange={(start) => set({ start })} />
            <NumberField label="Skip first" value={s.skip} min={0} max={pdf.pages - 1} unit="pages" onChange={(skip) => set({ skip })} />
            <NumberField label="Text size" value={s.size} min={5} max={72} unit="pt" onChange={(size) => set({ size })} />
            <NumberField label="Margin" value={s.margin} min={0} max={200} unit="pt" onChange={(margin) => set({ margin })} />
          </div>
          <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
          <PagesField value={s.range} onChange={(range) => set({ range })} total={pdf.pages} label="Pages to number" />
        </>
      )}
      main={({ pdf, s }) => {
        const { map, last } = numbering(s, pdf.pages);
        return (
          <StampPreview
            doc={pdf.doc}
            pages={pdf.pages}
            stamped={(i) => map.has(i)}
            overlay={(i, vw, vh) => <TextStampView vw={vw} vh={vh} s={{ spot: s.spot, size: s.size, color: s.color, margin: s.margin, text: formatNumber(s.format, map.get(i) ?? 0, last) }} />}
          />
        );
      }}
      blocked={({ s, pdf }) => {
        if (!pageSet(s.range, pdf.pages)) return 'Fix the page range first.';
        return numbering(s, pdf.pages).map.size ? null : 'No pages left to number. Check “Skip first” and the page range.';
      }}
      run={async ({ pdf, s }, progress) => {
        const { map, last } = numbering(s, pdf.pages);
        const blob = await stampEach(
          pdf,
          new Set(map.keys()),
          (page, i, fonts) => drawTextStamp(page, fonts, { spot: s.spot, size: s.size, color: s.color, margin: s.margin, text: formatNumber(s.format, map.get(i)!, last) }),
          progress,
        );
        return { name: stampedName(pdf, 'numbered'), blob };
      }}
    />
  );
}
