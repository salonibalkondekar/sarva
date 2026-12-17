import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField, SelectField, TextField } from '../../ui/fields.tsx';
import type { Spot } from '../../lib/pdflib.ts';
import StampPreview, { TextStampView } from './Preview.tsx';
import { PagesField, pageSet, SpotPicker } from './fields.tsx';
import { drawTextStamp } from './stamp.ts';
import { stampEach, stampedName } from './run.ts';

type Fmt = 'long' | 'medium' | 'iso' | 'dmy' | 'mdy' | 'locale' | 'datetime';
interface S {
  which: 'today' | 'pick';
  date: string;
  format: Fmt;
  prefix: string;
  spot: Spot;
  range: string;
  size: number;
  color: string;
  margin: number;
  bold: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function formatDate(s: Pick<S, 'which' | 'date' | 'format'>): string {
  const now = new Date();
  let d = now;
  if (s.which === 'pick' && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
    const [y, m, day] = s.date.split('-').map(Number);
    d = new Date(y, m - 1, day, now.getHours(), now.getMinutes());
  }
  switch (s.format) {
    case 'iso':
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    case 'dmy':
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    case 'mdy':
      return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
    case 'medium':
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    case 'locale':
      return d.toLocaleDateString();
    case 'datetime':
      return `${d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    default:
      return `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })} ${d.getFullYear()}`;
  }
}

const text = (s: S) => `${s.prefix.trim() ? `${s.prefix.trim()} ` : ''}${formatDate(s)}`;

export default function AddDate() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to add a date"
      dropHint="Stamp today's date, or any date, on some or all pages."
      action="Add date"
      initial={{ which: 'today', date: isoToday(), format: 'long', prefix: '', spot: 'top-right', range: '', size: 11, color: '#222222', margin: 28, bold: false }}
      panel={({ s, set, pdf }) => (
        <>
          <Segmented label="Date" name="which" value={s.which} onChange={(which) => set({ which })} options={[{ value: 'today', label: 'Today' }, { value: 'pick', label: 'Pick a date' }]} />
          {s.which === 'pick' && <TextField label="Date to use" type="date" value={s.date} onChange={(date) => set({ date })} />}
          <SelectField
            label="Format"
            value={s.format}
            onChange={(format) => set({ format })}
            options={(['long', 'medium', 'iso', 'dmy', 'mdy', 'locale', 'datetime'] as Fmt[]).map((f) => ({ value: f, label: formatDate({ ...s, format: f }) }))}
          />
          <TextField label="Text before the date" value={s.prefix} placeholder="e.g. Signed on" onChange={(prefix) => set({ prefix })} />
          <SpotPicker value={s.spot} onChange={(spot) => set({ spot })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Text size" value={s.size} min={5} max={72} unit="pt" onChange={(size) => set({ size })} />
            <NumberField label="Margin" value={s.margin} min={0} max={200} unit="pt" onChange={(margin) => set({ margin })} />
          </div>
          <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
          <Check label="Bold" checked={s.bold} onChange={(bold) => set({ bold })} />
          <PagesField value={s.range} onChange={(range) => set({ range })} total={pdf.pages} />
        </>
      )}
      main={({ pdf, s }) => {
        const set = pageSet(s.range, pdf.pages);
        return (
          <StampPreview
            doc={pdf.doc}
            pages={pdf.pages}
            stamped={(i) => !!set?.has(i)}
            overlay={(_i, vw, vh) => <TextStampView vw={vw} vh={vh} s={{ spot: s.spot, size: s.size, color: s.color, margin: s.margin, bold: s.bold, text: text(s) }} />}
          />
        );
      }}
      blocked={({ s, pdf }) => (pageSet(s.range, pdf.pages) ? null : 'Fix the page range first.')}
      run={async ({ pdf, s }, progress) => {
        const t = text(s);
        const blob = await stampEach(pdf, pageSet(s.range, pdf.pages)!, (page, _i, fonts) => drawTextStamp(page, fonts, { spot: s.spot, size: s.size, color: s.color, margin: s.margin, bold: s.bold, text: t }), progress);
        return { name: stampedName(pdf, 'dated'), blob };
      }}
    />
  );
}
