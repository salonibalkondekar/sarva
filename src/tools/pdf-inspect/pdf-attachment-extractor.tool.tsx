import { PDFArray, PDFDict, PDFName, PDFStream, type PDFContext } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { libDoc, dictOf, get, nameStr, nameTree, numVal, pageDicts, parsePdfDate, streamData, textStr, fmtDate } from './inspect.ts';
import { Async, Card, CopyButton, Note, Stats, Table, useAsync } from './common.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { formatBytes } from '../../lib/format.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

interface Attachment {
  name: string;
  description: string;
  where: string;
  size: number;
  mime: string;
  created?: Date;
  modified?: Date;
  blob: Blob | null;
}

const MIME: Record<string, string> = { txt: 'text/plain', csv: 'text/csv', xml: 'application/xml', json: 'application/json', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', zip: 'application/zip' };

function fromFilespec(ctx: PDFContext, spec: PDFDict, where: string, fallback: string): Attachment | null {
  const ef = dictOf(ctx, get(ctx, spec, 'EF'));
  const stream = ef ? get(ctx, ef, 'UF') ?? get(ctx, ef, 'F') : undefined;
  const name = textStr(get(ctx, spec, 'UF')) ?? textStr(get(ctx, spec, 'F')) ?? fallback ?? 'attachment';
  const description = textStr(get(ctx, spec, 'Desc')) ?? '';
  if (!(stream instanceof PDFStream)) return { name, description, where, size: 0, mime: '', blob: null };
  const params = dictOf(ctx, get(ctx, stream.dict, 'Params'));
  const sub = nameStr(get(ctx, stream.dict, 'Subtype'))?.replace('#2F', '/') ?? '';
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const mime = sub.includes('/') ? sub : MIME[ext] ?? 'application/octet-stream';
  const data = streamData(stream);
  return {
    name,
    description,
    where,
    size: data?.length ?? numVal(get(ctx, params, 'Size')) ?? 0,
    mime,
    created: parsePdfDate(textStr(get(ctx, params, 'CreationDate'))),
    modified: parsePdfDate(textStr(get(ctx, params, 'ModDate'))),
    blob: data ? new Blob([data as BlobPart], { type: mime }) : null,
  };
}

async function find(pdf: LoadedPdf): Promise<Attachment[]> {
  const doc = await libDoc(pdf);
  const ctx = doc.context;
  const out: Attachment[] = [];
  const seen = new Set<PDFDict>();
  const names = dictOf(ctx, get(ctx, doc.catalog, 'Names'));
  for (const { key, value } of nameTree(ctx, dictOf(ctx, get(ctx, names, 'EmbeddedFiles')))) {
    const spec = dictOf(ctx, value);
    if (!spec || seen.has(spec)) continue;
    seen.add(spec);
    const a = fromFilespec(ctx, spec, 'Document', key);
    if (a) out.push(a);
  }
  pageDicts(doc).forEach((page, i) => {
    const annots = get(ctx, page, 'Annots');
    if (!(annots instanceof PDFArray)) return;
    for (const ref of annots.asArray()) {
      const an = dictOf(ctx, ref);
      if (!an || nameStr(get(ctx, an, 'Subtype')) !== 'FileAttachment') continue;
      const spec = dictOf(ctx, an.get(PDFName.of('FS')));
      if (!spec || seen.has(spec)) continue;
      seen.add(spec);
      const a = fromFilespec(ctx, spec, `Page ${i + 1}`, 'attachment');
      if (a) out.push(a);
    }
  });
  return out;
}

export default function AttachmentExtractor() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to find its attachments"
      dropHint="Files can be stored inside a PDF. Save them out here."
      action="Download all"
      initial={{}}
      panelTitle="Attachments"
      panel={({ pdf }) => <CopyButton label="Copy file list" text={async () => (await find(pdf)).map((a) => `${a.name} (${formatBytes(a.size)})`).join('\n') || 'No attachments'} />}
      main={({ pdf }) => <View pdf={pdf} />}
      zipName={({ pdf }) => `${pdf.name} attachments.zip`}
      run={async ({ pdf }) => {
        const list = (await find(pdf)).filter((a) => a.blob);
        if (!list.length) throw new Error('This PDF has no attached files.');
        return list.map((a) => ({ name: a.name.replace(/[\\/:*?"<>|]/g, '_'), blob: a.blob! }));
      }}
    />
  );
}

function View({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'attachments', () => find(pdf));
  return (
    <Async state={state}>
      {(list) =>
        !list.length ? (
          <Note>No attachments. This PDF does not have any files stored inside it.</Note>
        ) : (
          <div className="flex flex-col gap-3">
            <Stats items={[{ label: 'Attachments', value: list.length }, { label: 'Total size', value: formatBytes(list.reduce((s, a) => s + a.size, 0)) }]} />
            <Card title="Attached files">
              <Table
                label="Attachments"
                head={['File', 'Size', 'Where', 'Changed', '']}
                align={['l', 'r', 'l', 'l', 'r']}
                rows={list.map((a) => [
                  <span className="flex flex-col"><span data-attachment className="font-medium break-all">{a.name}</span>{a.description && <span className="text-xs text-muted">{a.description}</span>}</span>,
                  formatBytes(a.size),
                  a.where,
                  <span className="text-ink2">{fmtDate(a.modified ?? a.created) || '—'}</span>,
                  a.blob ? <button type="button" className="btn btn-ghost min-h-8 px-3 text-[13px]" aria-label={`Save ${a.name}`} onClick={() => downloadBlob(a.blob!, a.name)}>Save</button> : <span className="text-xs text-muted">Can’t read</span>,
                ])}
              />
            </Card>
          </div>
        )
      }
    </Async>
  );
}
