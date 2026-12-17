import { PDFDict, PDFName, PDFStream, type PDFDocument } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { formatBytes } from '../../lib/format.ts';
import { libDoc } from './inspect.ts';
import { readMeta, infoDict } from './meta.ts';
import { Async, Card, Note, Pill, Table, useAsync } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

interface Scan {
  info: [string, string][];
  xmpSize: number;
  hasId: boolean;
  innerXmp: number;
  thumbs: number;
  pieceInfo: number;
}

function scan(doc: PDFDocument): Scan {
  const m = readMeta(doc);
  let innerXmp = 0;
  let thumbs = 0;
  let pieceInfo = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const d = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!d || d === doc.catalog) continue;
    if (d.has(PDFName.of('Metadata'))) innerXmp += 1;
    if (d.has(PDFName.of('Thumb'))) thumbs += 1;
    if (d.has(PDFName.of('PieceInfo'))) pieceInfo += 1;
  }
  if (doc.catalog.has(PDFName.of('PieceInfo'))) pieceInfo += 1;
  return { info: Object.entries({ ...m.info, ...m.custom }), xmpSize: m.xmp ? m.xmpSize : 0, hasId: m.hasId, innerXmp, thumbs, pieceInfo };
}

interface S {
  info: boolean;
  xmp: boolean;
  inner: boolean;
  id: boolean;
  thumbs: boolean;
  piece: boolean;
}

export default function RemoveMetadata() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to remove its hidden details"
      dropHint="Author, software, dates and other data stored inside the file."
      action="Remove and save"
      initial={{ info: true, xmp: true, inner: true, id: true, thumbs: true, piece: true }}
      panelTitle="Remove"
      panel={({ s, set }) => (
        <>
          <Check label="Document details" hint="Title, author, dates, software" checked={s.info} onChange={(info) => set({ info })} />
          <Check label="XMP metadata" hint="The XML copy of the details" checked={s.xmp} onChange={(xmp) => set({ xmp })} />
          <Check label="XMP on pages, images and fonts" checked={s.inner} onChange={(inner) => set({ inner })} />
          <Check label="Document ID" hint="A code that can link copies of the file" checked={s.id} onChange={(id) => set({ id })} />
          <Check label="Page thumbnails" checked={s.thumbs} onChange={(thumbs) => set({ thumbs })} />
          <Check label="App private data" hint="Editing data left by apps like Illustrator" checked={s.piece} onChange={(piece) => set({ piece })} />
        </>
      )}
      main={({ pdf }) => <Found pdf={pdf} />}
      blocked={({ s }) => (Object.values(s).some(Boolean) ? null : 'Tick at least one thing to remove.')}
      resultNote={({ s }) => `Removed: ${[s.info && 'details', s.xmp && 'XMP', s.inner && 'inner XMP', s.id && 'ID', s.thumbs && 'thumbnails', s.piece && 'app data'].filter(Boolean).join(', ')}`}
      run={async ({ pdf, s }, progress) => {
        progress('Removing…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        if (s.info) {
          const d = infoDict(doc);
          if (d) for (const k of d.keys()) d.delete(k);
          doc.context.trailerInfo.Info = undefined;
        }
        if (s.xmp) doc.catalog.delete(PDFName.of('Metadata'));
        if (s.piece) doc.catalog.delete(PDFName.of('PieceInfo'));
        for (const [, obj] of doc.context.enumerateIndirectObjects()) {
          const d = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
          if (!d || d === doc.catalog) continue;
          if (s.inner) d.delete(PDFName.of('Metadata'));
          if (s.thumbs) d.delete(PDFName.of('Thumb'));
          if (s.piece) d.delete(PDFName.of('PieceInfo'));
        }
        if (s.id) doc.context.trailerInfo.ID = undefined;
        return { name: `${pdf.name} (clean).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}

function Found({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'scan', async () => scan(await libDoc(pdf)));
  return (
    <Async state={state}>
      {(sc) => {
        const nothing = !sc.info.length && !sc.xmpSize && !sc.hasId && !sc.innerXmp && !sc.thumbs && !sc.pieceInfo;
        return (
          <div className="flex max-w-3xl flex-col gap-3">
            {nothing && <Note tone="ok">This PDF has no hidden details. There is nothing to remove.</Note>}
            <Card title="Document details" right={<Pill tone={sc.info.length ? 'warn' : 'ok'}>{sc.info.length ? `${sc.info.length} found` : 'None'}</Pill>}>
              {sc.info.length ? (
                <Table head={['Field', 'Value']} rows={sc.info.map(([k, v]) => [<span className="text-ink2">{k}</span>, <span className="break-all">{v}</span>])} label="Document details" />
              ) : (
                <p className="m-0 px-4 py-3 text-sm text-muted">None</p>
              )}
            </Card>
            <Card title="Other hidden data">
              <Table
                head={['Item', 'Found']}
                align={['l', 'r']}
                label="Other hidden data"
                rows={[
                  ['XMP metadata', sc.xmpSize ? formatBytes(sc.xmpSize) : 'No'],
                  ['XMP on pages, images and fonts', sc.innerXmp || 'No'],
                  ['Document ID', sc.hasId ? 'Yes' : 'No'],
                  ['Page thumbnails', sc.thumbs || 'No'],
                  ['App private data', sc.pieceInfo || 'No'],
                ]}
              />
            </Card>
          </div>
        );
      }}
    </Async>
  );
}
