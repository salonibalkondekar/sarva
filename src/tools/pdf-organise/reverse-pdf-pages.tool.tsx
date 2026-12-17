import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import { buildFromPages } from './ops.ts';

export default function ReversePages() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to reverse its pages"
      dropHint="The last page becomes the first. Handy for scans fed in backwards."
      action="Reverse pages"
      initial={{}}
      main={({ pdf }) => (
        <>
          <p className="m-0 text-[13px] text-ink2">New order, shown with the original page numbers:</p>
          <PageGrid items={Array.from({ length: pdf.pages }, (_, k) => pdf.pages - 1 - k).map((i) => ({ key: String(i), doc: pdf.doc, page: i + 1, label: `Page ${i + 1}` }))} />
        </>
      )}
      run={async ({ pdf }, progress) => {
        const order = Array.from({ length: pdf.pages }, (_, k) => pdf.pages - 1 - k);
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], order.map((index) => ({ src: 0, index })), { progress });
        return { name: `${pdf.name} (reversed).pdf`, blob };
      }}
    />
  );
}
