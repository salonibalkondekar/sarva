import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check, ColorField, NumberField, TextField } from '../../ui/fields.tsx';
import type { Spot } from '../../lib/pdflib.ts';
import StampPreview, { TextStampView } from './Preview.tsx';
import { PagesField, pageSet } from './fields.tsx';
import { drawRule, drawTextStamp, type TextStamp } from './stamp.ts';
import { stampEach, stampedName } from './run.ts';

interface S {
  hl: string;
  hc: string;
  hr: string;
  fl: string;
  fc: string;
  fr: string;
  size: number;
  color: string;
  margin: number;
  range: string;
  skipFirst: boolean;
  lines: boolean;
  title: string;
}

const today = () => new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

function fill(text: string, i: number, total: number, file: string, title: string) {
  return text
    .replace(/\{page\}/gi, String(i + 1))
    .replace(/\{pages\}/gi, String(total))
    .replace(/\{date\}/gi, today())
    .replace(/\{file\}/gi, file)
    .replace(/\{title\}/gi, title || file);
}

function stampsFor(s: S, i: number, total: number, file: string): TextStamp[] {
  const slots: [Spot, string][] = [
    ['top-left', s.hl],
    ['top-center', s.hc],
    ['top-right', s.hr],
    ['bottom-left', s.fl],
    ['bottom-center', s.fc],
    ['bottom-right', s.fr],
  ];
  return slots.filter(([, t]) => t.trim()).map(([spot, t]) => ({ spot, text: fill(t, i, total, file, s.title), size: s.size, color: s.color, margin: s.margin }));
}

function targets(s: S, total: number) {
  const set = pageSet(s.range, total);
  if (set && s.skipFirst) set.delete(0);
  return set;
}

const hasHeader = (s: S) => !!(s.hl.trim() || s.hc.trim() || s.hr.trim());
const hasFooter = (s: S) => !!(s.fl.trim() || s.fc.trim() || s.fr.trim());
/** Rule heights, measured from the visible page's bottom. */
const ruleY = (s: S, vh: number) => ({ top: vh - s.margin - s.size * 1.2, bottom: s.margin + s.size * 1.1 });

export default function HeaderFooter() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to add a header and footer"
      dropHint="Text at the top and bottom of every page, with page numbers, date or file name."
      action="Add header & footer"
      wide
      initial={{ hl: '{title}', hc: '', hr: '{date}', fl: '{file}', fc: '', fr: 'Page {page} of {pages}', size: 9, color: '#444444', margin: 28, range: '', skipFirst: false, lines: false, title: '' }}
      onOpen={(pdf, set) => {
        void pdf.doc.getMetadata().then((m) => set({ title: String((m.info as { Title?: string })?.Title ?? '') })).catch(() => {});
      }}
      panel={({ s, set, pdf }) => (
        <>
          <fieldset data-group="header" className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-[13px] font-semibold text-ink">Header</legend>
            <div className="grid grid-cols-3 gap-2">
              <TextField label="Left" value={s.hl} onChange={(hl) => set({ hl })} />
              <TextField label="Centre" value={s.hc} onChange={(hc) => set({ hc })} />
              <TextField label="Right" value={s.hr} onChange={(hr) => set({ hr })} />
            </div>
          </fieldset>
          <fieldset data-group="footer" className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-[13px] font-semibold text-ink">Footer</legend>
            <div className="grid grid-cols-3 gap-2">
              <TextField label="Left" value={s.fl} onChange={(fl) => set({ fl })} />
              <TextField label="Centre" value={s.fc} onChange={(fc) => set({ fc })} />
              <TextField label="Right" value={s.fr} onChange={(fr) => set({ fr })} />
            </div>
          </fieldset>
          <p className="m-0 text-xs text-muted">Codes: {'{page} {pages} {date} {file} {title}'}</p>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Text size" value={s.size} min={5} max={40} unit="pt" onChange={(size) => set({ size })} />
            <NumberField label="Margin" value={s.margin} min={0} max={200} unit="pt" onChange={(margin) => set({ margin })} />
          </div>
          <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
          <PagesField value={s.range} onChange={(range) => set({ range })} total={pdf.pages} />
          <Check label="Skip the first page" checked={s.skipFirst} onChange={(skipFirst) => set({ skipFirst })} />
          <Check label="Draw a line under the header and over the footer" checked={s.lines} onChange={(lines) => set({ lines })} />
        </>
      )}
      main={({ pdf, s }) => {
        const set = targets(s, pdf.pages);
        return (
          <StampPreview
            doc={pdf.doc}
            pages={pdf.pages}
            stamped={(i) => !!set?.has(i)}
            overlay={(i, vw, vh) => {
              const r = ruleY(s, vh);
              return (
                <>
                  {stampsFor(s, i, pdf.pages, pdf.file.name).map((st) => <TextStampView key={st.spot} s={st} vw={vw} vh={vh} />)}
                  {s.lines && hasHeader(s) && <div className="absolute" style={{ left: s.margin, right: s.margin, top: vh - r.top, borderTop: `0.6px solid ${s.color}` }} />}
                  {s.lines && hasFooter(s) && <div className="absolute" style={{ left: s.margin, right: s.margin, top: vh - r.bottom, borderTop: `0.6px solid ${s.color}` }} />}
                </>
              );
            }}
          />
        );
      }}
      blocked={({ s, pdf }) => {
        if (!hasHeader(s) && !hasFooter(s)) return 'Type some header or footer text first.';
        const t = targets(s, pdf.pages);
        if (!t) return 'Fix the page range first.';
        return t.size ? null : 'No pages chosen.';
      }}
      run={async ({ pdf, s }, progress) => {
        const blob = await stampEach(
          pdf,
          targets(s, pdf.pages)!,
          async (page, i, fonts) => {
            for (const st of stampsFor(s, i, pdf.pages, pdf.file.name)) await drawTextStamp(page, fonts, st);
            if (s.lines) {
              const vh = page.getRotation().angle % 180 ? page.getCropBox().width : page.getCropBox().height;
              const r = ruleY(s, vh);
              if (hasHeader(s)) drawRule(page, r.top, s.margin, s.color);
              if (hasFooter(s)) drawRule(page, r.bottom, s.margin, s.color);
            }
          },
          progress,
        );
        return { name: stampedName(pdf, 'header & footer'), blob };
      }}
    />
  );
}
