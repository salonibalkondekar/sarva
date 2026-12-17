import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { buildFromPages } from './ops.ts';

export default function DeletePages() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to delete pages"
      dropHint="Click the pages to remove, then save the rest as a new PDF."
      action="Delete pages"
      actionIcon="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"
      pick="remove"
      pickLabel="Pages to delete"
      initial={{}}
      blocked={({ sel, pdf }) =>
        !sel.list.length ? 'Pick the pages to delete: click them, or type a range like 2-4.' : sel.list.length >= pdf.pages ? 'You picked every page. Leave at least one.' : null
      }
      resultNote={({ sel, pdf }) => `${sel.list.length} deleted · ${pdf.pages - sel.list.length} page${pdf.pages - sel.list.length === 1 ? '' : 's'} left`}
      run={async ({ pdf, sel }, progress) => {
        const keep = [...Array(pdf.pages).keys()].filter((i) => !sel.set.has(i));
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], keep.map((index) => ({ src: 0, index })), { progress });
        return { name: `${pdf.name} (edited).pdf`, blob };
      }}
    />
  );
}
