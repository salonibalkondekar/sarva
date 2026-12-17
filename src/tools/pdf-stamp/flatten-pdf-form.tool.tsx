import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { flattenFields, rasterize } from './forms.ts';

interface S {
  mode: 'fields' | 'image';
  dpi: number;
  fields: number | null;
  annots: number | null;
}

export default function FlattenForm() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF form to flatten"
      dropHint="Filled-in fields become part of the page and can no longer be changed."
      action="Flatten PDF"
      initial={{ mode: 'fields', dpi: 150, fields: null, annots: null }}
      onOpen={(pdf, set) => {
        void (async () => {
          try {
            const doc = await loadPdfLib(pdf.bytes, pdf.password);
            const fields = doc.getForm().getFields().length;
            let annots = 0;
            for (let n = 1; n <= pdf.pages; n += 1) {
              const a = await (await pdf.doc.getPage(n)).getAnnotations();
              annots += a.filter((x: { subtype?: string }) => x.subtype !== 'Widget' && x.subtype !== 'Link').length;
            }
            set({ fields, annots, mode: fields ? 'fields' : 'image' });
          } catch {
            set({ fields: 0, annots: 0 });
          }
        })();
      }}
      panel={({ s, set }) => (
        <>
          <p data-found className="m-0 rounded-lg bg-surface2 p-3 text-[13px] text-ink2">
            {s.fields === null
              ? 'Looking for form fields…'
              : s.fields
                ? `Found ${s.fields} form field${s.fields === 1 ? '' : 's'}${s.annots ? ` and ${s.annots} comment${s.annots === 1 ? '' : 's'} or mark-up` : ''}.`
                : `This PDF has no form fields.${s.annots ? ` It has ${s.annots} comment${s.annots === 1 ? '' : 's'} or mark-up, which “Whole pages” can flatten.` : ''}`}
          </p>
          <Segmented
            label="Flatten"
            name="mode"
            value={s.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'fields', label: 'Form fields' },
              { value: 'image', label: 'Whole pages' },
            ]}
          />
          <p className="m-0 text-xs text-muted">
            {s.mode === 'fields' ? 'Text stays sharp and selectable.' : 'Pages become pictures: fields, comments and everything else are fixed in place. Text can no longer be selected.'}
          </p>
          {s.mode === 'image' && (
            <Segmented label="Quality" name="dpi" value={s.dpi} onChange={(dpi) => set({ dpi })} options={[{ value: 100, label: 'Small' }, { value: 150, label: 'Good' }, { value: 220, label: 'High' }, { value: 300, label: 'Print' }]} />
          )}
        </>
      )}
      main={({ pdf }) => <PageGrid items={Array.from({ length: pdf.pages }, (_, i) => ({ key: String(i), doc: pdf.doc, page: i + 1, label: String(i + 1) }))} />}
      blocked={({ s }) => (s.fields === null ? 'Still reading the form. Try again in a moment.' : s.mode === 'fields' && !s.fields ? 'There are no form fields to flatten. Choose “Whole pages” to flatten comments and mark-up.' : null)}
      resultNote={({ s }) => (s.mode === 'fields' ? `${s.fields} field${s.fields === 1 ? '' : 's'} flattened` : undefined)}
      run={async ({ pdf, s }, progress) => {
        if (s.mode === 'image') return { name: `${pdf.name} (flattened).pdf`, blob: await rasterize(pdf.doc, s.dpi, progress) };
        progress('Flattening fields…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        await flattenFields(doc);
        return { name: `${pdf.name} (flattened).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}
