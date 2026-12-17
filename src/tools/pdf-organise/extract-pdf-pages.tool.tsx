import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { buildFromPages } from './ops.ts';
import { formatRanges } from '../../lib/ranges.ts';

export default function ExtractPages() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to extract pages"
      dropHint="Pick the pages you want. They are saved as a new PDF."
      action="Extract pages"
      pick="keep"
      pickLabel="Pages to extract"
      initial={{ mode: 'one' as 'one' | 'each' }}
      panel={({ s, set }) => (
        <Segmented label="Save as" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'one', label: 'One PDF' }, { value: 'each', label: 'A PDF per page' }]} />
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page: click it, or type a range like 2-4.')}
      run={async ({ pdf, s, sel }, progress) => {
        const src = [{ bytes: pdf.bytes, password: pdf.password }];
        if (s.mode === 'one') {
          const blob = await buildFromPages(src, sel.list.map((index) => ({ src: 0, index })), { progress });
          return { name: `${pdf.name} (pages ${formatRanges(sel.list)}).pdf`, blob };
        }
        const files = [];
        for (const [k, index] of sel.list.entries()) {
          progress(`Saving page ${k + 1} of ${sel.list.length}…`);
          files.push({ name: `${pdf.name} - page ${index + 1}.pdf`, blob: await buildFromPages(src, [{ src: 0, index }]) });
        }
        return files;
      }}
    />
  );
}
