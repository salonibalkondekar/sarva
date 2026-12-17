import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { buildFromPages } from './ops.ts';

type Mode = 'odd' | 'even' | 'both';

export default function OddEven() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to pull out odd or even pages"
      dropHint="Useful for printing both sides on a printer without duplex."
      action="Extract pages"
      initial={{ mode: 'odd' as Mode }}
      panel={({ s, set }) => (
        <Segmented label="Pages" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'odd', label: 'Odd' }, { value: 'even', label: 'Even' }, { value: 'both', label: 'Both, 2 files' }]} />
      )}
      main={({ pdf, s }) => (
        <PageGrid
          items={Array.from({ length: pdf.pages }, (_, i) => ({
            key: String(i),
            doc: pdf.doc,
            page: i + 1,
            label: String(i + 1),
            tone: s.mode === 'both' ? undefined : (i % 2 === 0) === (s.mode === 'odd') ? ('selected' as const) : undefined,
            tag: s.mode === 'both' ? { text: i % 2 === 0 ? 'Odd' : 'Even', color: i % 2 === 0 ? '#0f766e' : '#7c3aed' } : undefined,
          }))}
        />
      )}
      blocked={({ s, pdf }) => (pdf.pages < 2 && s.mode !== 'odd' ? 'This PDF has only one page, so it has no even pages.' : null)}
      run={async ({ pdf, s }, progress) => {
        const src = [{ bytes: pdf.bytes, password: pdf.password }];
        const all = [...Array(pdf.pages).keys()];
        const odd = all.filter((i) => i % 2 === 0);
        const even = all.filter((i) => i % 2 === 1);
        const make = async (list: number[], label: string) => ({ name: `${pdf.name} (${label} pages).pdf`, blob: await buildFromPages(src, list.map((index) => ({ src: 0, index })), { progress }) });
        if (s.mode === 'odd') return make(odd, 'odd');
        if (s.mode === 'even') return make(even, 'even');
        return [await make(odd, 'odd'), await make(even, 'even')];
      }}
    />
  );
}
