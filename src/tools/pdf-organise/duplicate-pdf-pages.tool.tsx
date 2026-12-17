import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { buildFromPages, type PagePick } from './ops.ts';

type Where = 'after' | 'end';

export default function DuplicatePages() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to duplicate pages"
      dropHint="Repeat chosen pages, for forms, handouts or tickets."
      action="Duplicate pages"
      pick="keep"
      pickInitial="all"
      pickLabel="Pages to duplicate"
      initial={{ copies: 1, where: 'after' as Where }}
      panel={({ s, set, sel }) => (
        <>
          <NumberField label="Extra copies of each" value={s.copies} min={1} max={50} onChange={(copies) => set({ copies })} />
          <Segmented label="Put copies" name="where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'after', label: 'After each page' }, { value: 'end', label: 'At the end' }]} />
          <p className="m-0 text-[13px] text-ink2">The new PDF will have {sel.list.length * s.copies} more page{sel.list.length * s.copies === 1 ? '' : 's'}.</p>
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page to duplicate.')}
      run={async ({ pdf, s, sel }, progress) => {
        const picks: PagePick[] = [];
        const extra: PagePick[] = [];
        for (let i = 0; i < pdf.pages; i += 1) {
          picks.push({ src: 0, index: i });
          if (!sel.set.has(i)) continue;
          for (let c = 0; c < s.copies; c += 1) (s.where === 'after' ? picks : extra).push({ src: 0, index: i });
        }
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], [...picks, ...extra], { progress });
        return { name: `${pdf.name} (duplicated).pdf`, blob };
      }}
    />
  );
}
