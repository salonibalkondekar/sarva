import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { PDFName } from '@cantoo/pdf-lib';
import { libDoc } from './inspect.ts';
import { readMeta, infoDict } from './meta.ts';
import { Card, Note, Pill, useAsync, Async } from './common.tsx';
import { formatBytes } from '../../lib/format.ts';

interface S {
  ready: boolean;
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  created: string;
  modified: string;
  touchModified: boolean;
  dropXmp: boolean;
  hasXmp: boolean;
}

const toLocal = (d?: Date) => {
  if (!d) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function PdfMetadata() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to see its details"
      dropHint="Title, author, keywords, dates and the software that made it."
      action="Save PDF"
      initial={{ ready: false, title: '', author: '', subject: '', keywords: '', creator: '', producer: '', created: '', modified: '', touchModified: true, dropXmp: true, hasXmp: false }}
      onOpen={(pdf, set) => {
        libDoc(pdf).then((doc) => {
          const m = readMeta(doc);
          set({
            ready: true,
            title: m.info.Title ?? '',
            author: m.info.Author ?? '',
            subject: m.info.Subject ?? '',
            keywords: m.info.Keywords ?? '',
            creator: m.info.Creator ?? '',
            producer: m.info.Producer ?? '',
            created: toLocal(m.created),
            modified: toLocal(m.modified),
            hasXmp: !!m.xmp,
          });
        });
      }}
      panel={({ s, set }) => (
        <>
          <TextField label="Created" type="datetime-local" value={s.created} onChange={(created) => set({ created })} />
          <TextField label="Last changed" type="datetime-local" value={s.modified} onChange={(modified) => set({ modified, touchModified: false })} />
          <Check label="Set “Last changed” to now when saving" checked={s.touchModified} onChange={(touchModified) => set({ touchModified })} />
          {s.hasXmp && (
            <Check
              label="Remove the old XMP copy"
              hint="This PDF also stores its details as XMP, which some readers show first. Removing it makes your edits the ones people see."
              checked={s.dropXmp}
              onChange={(dropXmp) => set({ dropXmp })}
            />
          )}
        </>
      )}
      main={({ s, set, pdf }) => <Fields s={s} set={set} pdf={pdf} />}
      blocked={({ s }) => (s.ready ? null : 'Still reading the PDF…')}
      run={async ({ pdf, s }, progress) => {
        progress('Saving…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        const d = infoDict(doc);
        const put = (key: string, v: string, fn: (v: string) => void) => {
          if (v.trim()) fn(v.trim());
          else d?.delete(PDFName.of(key));
        };
        put('Title', s.title, (v) => doc.setTitle(v));
        put('Author', s.author, (v) => doc.setAuthor(v));
        put('Subject', s.subject, (v) => doc.setSubject(v));
        put('Keywords', s.keywords, (v) => doc.setKeywords(v.split(/\s*[,;]\s*/).filter(Boolean)));
        put('Creator', s.creator, (v) => doc.setCreator(v));
        put('Producer', s.producer, (v) => doc.setProducer(v));
        if (s.created) doc.setCreationDate(new Date(s.created));
        else infoDict(doc)?.delete(PDFName.of('CreationDate'));
        if (s.touchModified) doc.setModificationDate(new Date());
        else if (s.modified) doc.setModificationDate(new Date(s.modified));
        else infoDict(doc)?.delete(PDFName.of('ModDate'));
        if (s.hasXmp && s.dropXmp) doc.catalog.delete(PDFName.of('Metadata'));
        return { name: `${pdf.name}.pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}

function Fields({ s, set, pdf }: { s: S; set: (p: Partial<S>) => void; pdf: Parameters<typeof libDoc>[0] }) {
  const state = useAsync(pdf, 'meta', async () => readMeta(await libDoc(pdf)));
  return (
    <Async state={state}>
      {(m) => (
        <div className="flex max-w-3xl flex-col gap-3">
          <Card title="Document details" right={m.xmp ? <Pill tone="neutral">XMP · {formatBytes(m.xmpSize)}</Pill> : <Pill>No XMP</Pill>}>
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <TextField label="Title" value={s.title} onChange={(title) => set({ title })} />
              <TextField label="Author" value={s.author} onChange={(author) => set({ author })} />
              <TextField label="Subject" value={s.subject} onChange={(subject) => set({ subject })} />
              <TextField label="Keywords" value={s.keywords} onChange={(keywords) => set({ keywords })} hint="Separate with commas" />
              <TextField label="Creator (app that made the original)" value={s.creator} onChange={(creator) => set({ creator })} />
              <TextField label="Producer (app that wrote the PDF)" value={s.producer} onChange={(producer) => set({ producer })} />
            </div>
          </Card>
          {Object.keys(m.custom).length > 0 && (
            <Card title="Other details">
              <dl className="m-0 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-1.5 p-4 text-sm">
                {Object.entries(m.custom).map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-ink2">{k}</dt><dd className="m-0 break-all">{v}</dd></div>
                ))}
              </dl>
            </Card>
          )}
          {!m.info.Title && !m.info.Author && !m.xmp && <Note>This PDF has no title or author set yet. Fill them in and save.</Note>}
        </div>
      )}
    </Async>
  );
}
