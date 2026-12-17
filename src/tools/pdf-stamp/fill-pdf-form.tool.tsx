import { useEffect, useState } from 'react';
import { PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, PDFName, type PDFDocument } from '@cantoo/pdf-lib';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check } from '../../ui/fields.tsx';
import { FileBar, useSinglePdf } from '../../ui/pdf/useSinglePdf.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import StampPreview from './Preview.tsx';
import { kindOf, refreshAppearances, type FieldKind } from './forms.ts';

type Value = string | boolean | string[];
interface Field {
  name: string;
  kind: FieldKind;
  multiline?: boolean;
  maxLength?: number;
  options?: string[];
  multi?: boolean;
  readOnly: boolean;
  /** Where its boxes are: page index and rectangle on the visible page (top-left origin). */
  boxes: { page: number; x: number; y: number; w: number; h: number; on?: string }[];
}

async function readFields(pdf: LoadedPdf): Promise<{ fields: Field[]; values: Record<string, Value> }> {
  const doc = await loadPdfLib(pdf.bytes, pdf.password);
  const pages = doc.getPages();
  const pageOfAnnot = new Map<string, number>();
  pages.forEach((p, i) => p.node.Annots()?.asArray().forEach((r) => pageOfAnnot.set(r.toString(), i)));
  const pageIdx = new Map(pages.map((p, i) => [p.ref.toString(), i]));
  const viewports = new Map<number, { convertToViewportPoint: (x: number, y: number) => number[] }>();
  const fields: Field[] = [];
  const values: Record<string, Value> = {};
  for (const f of doc.getForm().getFields()) {
    const kind = kindOf(f);
    if (kind === 'button' || kind === 'other') continue;
    const name = f.getName();
    const boxes: Field['boxes'] = [];
    const radioOptions = f instanceof PDFRadioGroup ? f.getOptions() : null;
    for (const [wi, w] of f.acroField.getWidgets().entries()) {
      const ref = doc.context.getObjectRef(w.dict);
      const pRef = w.dict.get(PDFName.of('P'));
      const page = (pRef && pageIdx.get(pRef.toString())) ?? (ref ? pageOfAnnot.get(ref.toString()) : undefined);
      if (page === undefined) continue;
      let vp = viewports.get(page);
      if (!vp) {
        vp = (await pdf.doc.getPage(page + 1)).getViewport({ scale: 1 });
        viewports.set(page, vp);
      }
      const r = w.getRectangle();
      const [x1, y1] = vp.convertToViewportPoint(r.x, r.y);
      const [x2, y2] = vp.convertToViewportPoint(r.x + r.width, r.y + r.height);
      let on: string | undefined;
      try {
        // Radio buttons may use 0, 1… as on-values with the names in /Opt, in widget order.
        on = radioOptions?.[wi] ?? w.getOnValue()?.decodeText();
      } catch {
        on = undefined;
      }
      boxes.push({ page, x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), on });
    }
    const field: Field = { name, kind, readOnly: f.isReadOnly(), boxes };
    if (f instanceof PDFTextField) {
      field.multiline = f.isMultiline();
      field.maxLength = f.getMaxLength();
      values[name] = f.getText() ?? '';
    } else if (f instanceof PDFCheckBox) values[name] = f.isChecked();
    else if (f instanceof PDFRadioGroup) {
      field.options = f.getOptions();
      values[name] = f.getSelected() ?? '';
    } else if (f instanceof PDFDropdown) {
      field.options = f.getOptions();
      values[name] = f.getSelected()[0] ?? '';
    } else if (f instanceof PDFOptionList) {
      field.options = f.getOptions();
      field.multi = f.isMultiselect();
      values[name] = f.getSelected();
    } else values[name] = '';
    fields.push(field);
  }
  return { fields, values };
}

async function applyValues(doc: PDFDocument, fields: Field[], values: Record<string, Value>) {
  const form = doc.getForm();
  for (const fd of fields) {
    if (fd.readOnly) continue;
    const v = values[fd.name];
    const f = form.getFieldMaybe(fd.name);
    if (!f) continue;
    if (f instanceof PDFTextField) f.setText(String(v ?? '') || undefined);
    else if (f instanceof PDFCheckBox) (v ? f.check() : f.uncheck());
    else if (f instanceof PDFRadioGroup) (v ? f.select(String(v)) : f.clear());
    else if (f instanceof PDFDropdown) (v ? f.select(String(v)) : f.clear());
    else if (f instanceof PDFOptionList) {
      const list = (v as string[]) ?? [];
      if (list.length) f.select(list);
      else f.clear();
    }
  }
  await refreshAppearances(doc, form);
}

export default function FillForm() {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty('Drop a PDF form to fill in', 'Type into its fields here, then save a filled copy.')}</>;
  return <Workspace key={single.pdf.id} pdf={single.pdf} clear={single.clear} replace={single.addFiles} />;
}

const label = (name: string) => name.replace(/[._]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();

function Workspace({ pdf, clear, replace }: { pdf: LoadedPdf; clear: () => void; replace: (f: File[]) => void }) {
  const [fields, setFields] = useState<Field[] | null>(null);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [initial, setInitial] = useState<Record<string, Value>>({});
  const [active, setActive] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [flatten, setFlatten] = useState(false);
  const runner = useRunner();
  useResetOn(runner, [values, flatten]);

  useEffect(() => {
    readFields(pdf)
      .then(({ fields: f, values: v }) => {
        setFields(f);
        setValues(v);
        setInitial(v);
      })
      .catch(() => setFields([]));
  }, [pdf]);

  const focus = (fd: Field) => {
    setActive(fd.name);
    if (fd.boxes[0]) setPage(fd.boxes[0].page);
  };
  const setV = (name: string, v: Value) => setValues((prev) => ({ ...prev, [name]: v }));

  const save = () =>
    runner.run(async (progress) => {
      progress('Filling in the form…');
      const doc = await loadPdfLib(pdf.bytes, pdf.password);
      await applyValues(doc, fields ?? [], values);
      if (flatten) doc.getForm().flatten({ updateFieldAppearances: false });
      progress('Saving…');
      return { name: `${pdf.name} (filled).pdf`, blob: await savePdf(doc) };
    });

  const filled = fields?.filter((f) => {
    const v = values[f.name];
    return Array.isArray(v) ? v.length : !!v;
  }).length;

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this PDF instead"
      actions={<PrimaryButton label="Save filled PDF" busy={!!runner.busy} disabled={!fields?.length} onClick={save} />}
      panelTitle="Form fields"
      wide
      panel={
        fields === null ? (
          <p className="m-0 text-[13px] text-ink2">Reading the form…</p>
        ) : !fields.length ? (
          <p data-found className="m-0 rounded-lg bg-surface2 p-3 text-[13px] text-ink2">This PDF has no fillable fields. If it is a scan or a printed form, use the PDF Editor to type on it instead.</p>
        ) : (
          <>
            <p data-found className="m-0 text-[13px] text-ink2">{fields.length} field{fields.length === 1 ? '' : 's'} · {filled} filled</p>
            <div className="-mx-1 flex max-h-[min(60vh,560px)] flex-col gap-3 overflow-auto px-1 pb-1">
              {fields.map((fd) => (
                <FieldInput key={fd.name} fd={fd} value={values[fd.name]} active={active === fd.name} onFocus={() => focus(fd)} onChange={(v) => setV(fd.name, v)} />
              ))}
            </div>
            <Check label="Flatten after filling" hint="Fields become part of the page and can't be edited again." checked={flatten} onChange={setFlatten} />
            <button type="button" className="self-start border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" onClick={() => setValues(initial)}>Undo my changes</button>
          </>
        )
      }
      runner={runner}
    >
      <FileBar pdf={pdf} onChange={clear} />
      <StampPreview
        doc={pdf.doc}
        pages={pdf.pages}
        index={page}
        onIndex={setPage}
        overlay={(i) =>
          (fields ?? []).flatMap((fd) =>
            fd.boxes
              .filter((b) => b.page === i)
              .map((b, k) => (
                <div
                  key={`${fd.name}${k}`}
                  className="absolute flex items-center overflow-hidden rounded-[2px] text-black"
                  style={{ left: b.x, top: b.y, width: b.w, height: b.h, background: active === fd.name ? 'rgb(13 127 116 / 0.22)' : 'rgb(37 99 235 / 0.08)', outline: active === fd.name ? '2px solid #0d7f74' : '1px solid rgb(37 99 235 / 0.35)' }}
                >
                  <BoxValue fd={fd} box={b} value={values[fd.name]} />
                </div>
              )),
          )
        }
      />
    </ToolLayout>
  );
}

/** What the field will show once saved, drawn in the preview. */
function BoxValue({ fd, box, value }: { fd: Field; box: Field['boxes'][number]; value: Value }) {
  const mark = (on: boolean) => (on ? <span className="w-full text-center font-bold" style={{ fontSize: box.h * 0.85, lineHeight: 1 }}>✓</span> : null);
  if (fd.kind === 'checkbox') return mark(!!value);
  if (fd.kind === 'radio') return value && (box.on === undefined || box.on === value) ? <span className="mx-auto rounded-full bg-black" style={{ width: box.h * 0.45, height: box.h * 0.45 }} /> : null;
  const text = Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value : '';
  if (!text) return null;
  const size = fd.multiline ? Math.min(12, box.h * 0.7) : Math.min(box.h * 0.65, 14);
  return <span className={`px-[2px] ${fd.multiline ? 'self-start whitespace-pre-wrap' : 'whitespace-pre'}`} style={{ fontSize: size, lineHeight: 1.15 }}>{text}</span>;
}

function FieldInput({ fd, value, active, onFocus, onChange }: { fd: Field; value: Value; active: boolean; onFocus: () => void; onChange: (v: Value) => void }) {
  const name = label(fd.name);
  const pageTag = fd.boxes[0] ? <span className="text-xs font-normal text-muted">p. {fd.boxes[0].page + 1}</span> : null;
  const wrap = `flex flex-col gap-1.5 rounded-lg p-1.5 text-[13px] font-medium text-ink2 ${active ? 'bg-accent-soft' : ''}`;
  const head = (
    <span className="flex items-center justify-between gap-2">
      <span className="truncate" title={fd.name}>{name}{fd.readOnly ? ' (read-only)' : ''}</span>
      {pageTag}
    </span>
  );
  if (fd.kind === 'checkbox')
    return (
      <label className={`${wrap} flex-row items-center`} onFocus={onFocus}>
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={!!value} disabled={fd.readOnly} onChange={(e) => onChange(e.target.checked)} />
        <span className="flex-1">{head}</span>
      </label>
    );
  if (fd.kind === 'radio')
    return (
      <fieldset className={`${wrap} m-0 border-0`} onFocus={onFocus} disabled={fd.readOnly}>
        <legend className="sr-only">{name}</legend>
        {head}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {fd.options!.map((o) => (
            <label key={o} className="flex items-center gap-1.5 font-normal text-ink">
              <input type="radio" name={`r-${fd.name}`} className="accent-[var(--accent)]" checked={value === o} onChange={() => onChange(o)} />
              {o}
            </label>
          ))}
          <button type="button" className="border-0 bg-transparent p-0 text-xs text-muted underline" onClick={() => onChange('')}>Clear</button>
        </div>
      </fieldset>
    );
  if (fd.kind === 'dropdown')
    return (
      <label className={wrap}>
        {head}
        <select className="field" value={String(value ?? '')} disabled={fd.readOnly} onFocus={onFocus} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {fd.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  if (fd.kind === 'list')
    return (
      <label className={wrap}>
        {head}
        <select className="field py-1" multiple={fd.multi} size={Math.min(5, fd.options!.length)} value={fd.multi ? (value as string[]) : ((value as string[])[0] ?? '')} disabled={fd.readOnly} onFocus={onFocus} onChange={(e) => onChange(Array.from(e.target.selectedOptions).map((o) => o.value))}>
          {fd.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  if (fd.kind === 'signature')
    return (
      <div className={wrap}>
        {head}
        <span className="text-xs font-normal text-muted">Signature field. Use Sign PDF to sign it.</span>
      </div>
    );
  return (
    <label className={wrap}>
      {head}
      {fd.multiline ? (
        <textarea className="field py-2" rows={3} value={String(value ?? '')} maxLength={fd.maxLength} disabled={fd.readOnly} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="field" value={String(value ?? '')} maxLength={fd.maxLength} disabled={fd.readOnly} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}
