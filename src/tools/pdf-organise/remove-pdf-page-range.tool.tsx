import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { buildFromPages } from './ops.ts';

export default function RemoveRange() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to remove a range of pages"
      dropHint="Say where the range starts and ends. Everything else is kept."
      action="Remove pages"
      actionIcon="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"
      initial={{ from: 2, to: 2 }}
      onOpen={(pdf, set) => set({ from: Math.min(2, pdf.pages), to: Math.min(pdf.pages, 3) })}
      panel={({ s, set, pdf }) => {
        const from = Math.min(s.from, s.to);
        const to = Math.max(s.from, s.to);
        return (
          <>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="From page" value={s.from} min={1} max={pdf.pages} onChange={(v) => set({ from: v })} />
              <NumberField label="To page" value={s.to} min={1} max={pdf.pages} onChange={(v) => set({ to: v })} />
            </div>
            <p className="m-0 text-[13px] text-ink2">
              Removes {to - from + 1} page{to - from ? 's' : ''} ({from}–{to}). {pdf.pages - (to - from + 1)} will be left.
            </p>
          </>
        );
      }}
      main={({ pdf, s }) => {
        const from = Math.min(s.from, s.to);
        const to = Math.max(s.from, s.to);
        return (
          <PageGrid
            items={Array.from({ length: pdf.pages }, (_, i) => ({ key: String(i), doc: pdf.doc, page: i + 1, label: String(i + 1), tone: i + 1 >= from && i + 1 <= to ? ('removed' as const) : undefined }))}
          />
        );
      }}
      blocked={({ s, pdf }) => {
        const from = Math.min(s.from, s.to);
        const to = Math.max(s.from, s.to);
        if (from < 1 || to > pdf.pages) return `Pages must be between 1 and ${pdf.pages}.`;
        if (from === 1 && to === pdf.pages) return 'That range is the whole document. Leave at least one page.';
        return null;
      }}
      run={async ({ pdf, s }, progress) => {
        const from = Math.min(s.from, s.to) - 1;
        const to = Math.max(s.from, s.to) - 1;
        const keep = [...Array(pdf.pages).keys()].filter((i) => i < from || i > to);
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], keep.map((index) => ({ src: 0, index })), { progress });
        return { name: `${pdf.name} (without ${from + 1}-${to + 1}).pdf`, blob };
      }}
    />
  );
}
