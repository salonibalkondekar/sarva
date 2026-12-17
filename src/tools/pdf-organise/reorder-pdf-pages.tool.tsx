import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid, { PageAction } from '../../ui/pdf/PageGrid.tsx';
import { icons } from '../../ui/fields.tsx';
import { buildFromPages } from './ops.ts';

interface S {
  order: number[];
}

function move(order: number[], from: number, to: number) {
  const next = [...order];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

export default function ReorderPages() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to reorder its pages"
      dropHint="Drag the pages into a new order, then save."
      action="Save new order"
      initial={{ order: [] }}
      onOpen={(pdf, set) => set({ order: [...Array(pdf.pages).keys()] })}
      panel={({ s, set, pdf }) => {
        const moved = s.order.some((p, i) => p !== i);
        return (
          <>
            <p className="m-0 text-[13px] text-ink2">Drag a page to move it, or use the arrows under it. The labels show each page's original number.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost px-2" onClick={() => set({ order: [...s.order].reverse() })}>Reverse</button>
              <button type="button" className="btn btn-ghost px-2" disabled={!moved} onClick={() => set({ order: [...Array(pdf.pages).keys()] })}>Reset</button>
            </div>
          </>
        );
      }}
      main={({ pdf, s, set }) => (
        <PageGrid
          items={s.order.map((p) => ({ key: String(p), doc: pdf.doc, page: p + 1, label: `Page ${p + 1}` }))}
          onMove={(from, to) => set({ order: move(s.order, from, to) })}
          actions={(it, i) => (
            <>
              <PageAction label={`Move page ${it.page} earlier`} d={icons.left} disabled={i === 0} onClick={() => set({ order: move(s.order, i, i - 1) })} />
              <PageAction label={`Move page ${it.page} later`} d={icons.right} disabled={i === s.order.length - 1} onClick={() => set({ order: move(s.order, i, i + 1) })} />
            </>
          )}
        />
      )}
      blocked={({ s }) => (s.order.some((p, i) => p !== i) ? null : 'Move at least one page first.')}
      run={async ({ pdf, s }, progress) => {
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], s.order.map((index) => ({ src: 0, index })), { progress });
        return { name: `${pdf.name} (reordered).pdf`, blob };
      }}
    />
  );
}
