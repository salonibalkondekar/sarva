import { PDFDict, PDFBool, PDFDocument } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { libDoc, dictOf, get, nameStr, numVal } from './inspect.ts';
import { readMeta, xmpValue } from './meta.ts';
import { Async, Card, jsonFile, Pill, Stats, useAsync, CopyButton } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

interface Row {
  label: string;
  value: string;
  tone?: 'ok' | 'warn' | 'bad' | 'neutral';
  explain: string;
}

interface Report {
  header: string;
  effective: string;
  rows: Row[];
}

function count(bytes: Uint8Array, needle: string): number {
  const text = new TextDecoder('latin1').decode(bytes);
  let n = 0;
  let i = text.indexOf(needle);
  while (i >= 0) {
    n += 1;
    i = text.indexOf(needle, i + needle.length);
  }
  return n;
}

function encryptionName(d: PDFDict | undefined, ctx: Parameters<typeof get>[0]): string {
  if (!d) return '';
  const v = numVal(get(ctx, d, 'V')) ?? 0;
  const r = numVal(get(ctx, d, 'R')) ?? 0;
  const len = numVal(get(ctx, d, 'Length')) ?? 40;
  if (v >= 5 || r >= 5) return 'AES 256-bit';
  if (v === 4) {
    const cf = dictOf(ctx, get(ctx, d, 'CF'));
    const std = dictOf(ctx, cf ? get(ctx, cf, 'StdCF') : undefined);
    const cfm = std ? nameStr(get(ctx, std, 'CFM')) : undefined;
    return cfm === 'AESV2' ? 'AES 128-bit' : 'RC4 128-bit';
  }
  return `RC4 ${len}-bit`;
}

async function check(pdf: LoadedPdf): Promise<Report> {
  const bytes = pdf.bytes;
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  const header = head.match(/%PDF-(\d\.\d)/)?.[1] ?? '?';
  const doc = await libDoc(pdf);
  const ctx = doc.context;
  const catVersion = nameStr(get(ctx, doc.catalog, 'Version'));
  const effective = catVersion && parseFloat(catVersion) > parseFloat(header) ? catVersion : header;
  const meta = readMeta(doc);
  // Opening with the password removes the encryption details, so read them from a raw copy.
  let enc = dictOf(ctx, ctx.trailerInfo.Encrypt);
  let encCtx = ctx;
  if (!enc) {
    try {
      const raw = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      enc = dictOf(raw.context, raw.context.trailerInfo.Encrypt);
      encCtx = raw.context;
    } catch {
      /* ignore */
    }
  }
  const markInfo = dictOf(ctx, get(ctx, doc.catalog, 'MarkInfo'));
  const marked = markInfo ? get(ctx, markInfo, 'Marked') : undefined;
  const tagged = (marked instanceof PDFBool && marked.asBoolean()) || !!get(ctx, doc.catalog, 'StructTreeRoot');
  const pdfa = xmpValue(meta.xmp, 'pdfaid:part');
  const pdfaConf = xmpValue(meta.xmp, 'pdfaid:conformance');
  const pdfx = xmpValue(meta.xmp, 'pdfx:GTS_PDFXVersion') ?? xmpValue(meta.xmp, 'pdfxid:GTS_PDFXVersion');
  const pdfua = xmpValue(meta.xmp, 'pdfuaid:part');
  const linear = /\/Linearized\s/.test(head);
  const eofs = count(bytes, '%%EOF');
  const xrefStream = /\/Type\s*\/XRef\b/.test(new TextDecoder('latin1').decode(bytes.subarray(Math.max(0, bytes.length - 4096)))) || count(bytes, '/XRef') > 0;
  const objStm = count(bytes, '/ObjStm') > 0;
  const hasForm = !!get(ctx, doc.catalog, 'AcroForm');
  const js = count(bytes, '/JavaScript') > 0 || count(bytes, '/JS') > 0;

  const rows: Row[] = [
    { label: 'Header version', value: `PDF ${header}`, explain: 'The version written at the very start of the file.' },
    {
      label: 'Version in catalog',
      value: catVersion ? `PDF ${catVersion}` : 'Not set',
      explain: catVersion ? 'A later edit raised the version without rewriting the header. Readers use the higher one.' : 'Only the header version applies.',
    },
    { label: 'Encryption', value: enc ? encryptionName(enc, encCtx) : 'None', tone: enc ? 'warn' : 'ok', explain: enc ? (pdf.password ? 'Needs a password to open.' : 'Opens without a password but has permission limits.') : 'Anyone can open and copy from it.' },
    { label: 'Fast web view', value: linear ? 'Yes' : 'No', explain: 'Linearized files can show the first page before the whole file has downloaded.' },
    { label: 'Tagged', value: tagged ? 'Yes' : 'No', tone: tagged ? 'ok' : 'neutral', explain: 'Tags describe headings, lists and reading order, used by screen readers.' },
    { label: 'PDF/A (archiving)', value: pdfa ? `PDF/A-${pdfa}${(pdfaConf ?? '').toLowerCase()}` : 'Not claimed', tone: pdfa ? 'ok' : 'neutral', explain: pdfa ? 'The file says it meets the archiving standard. This tool reads the claim; it does not validate it.' : 'The file does not claim to be an archive-safe PDF/A.' },
    { label: 'PDF/X (printing)', value: pdfx ?? 'Not claimed', tone: pdfx ? 'ok' : 'neutral', explain: 'PDF/X is the standard for files sent to print shops.' },
    { label: 'PDF/UA (accessibility)', value: pdfua ? `PDF/UA-${pdfua}` : 'Not claimed', explain: 'PDF/UA is the accessibility standard.' },
    { label: 'Compressed structure', value: objStm ? 'Object streams' : xrefStream ? 'Cross-reference stream' : 'Classic table', explain: objStm ? 'Uses PDF 1.5 object streams, which make files smaller.' : 'Uses the classic cross-reference table.' },
    { label: 'Saved edits', value: eofs > 1 ? `${eofs - 1} later update${eofs > 2 ? 's' : ''}` : 'None', tone: eofs > 1 ? 'warn' : 'neutral', explain: eofs > 1 ? 'Changes were appended to the end of the file. Earlier versions of the content may still be inside.' : 'The file was written in one go.' },
    { label: 'Form fields', value: hasForm ? 'Yes' : 'No', explain: 'Fillable fields (AcroForm).' },
    { label: 'JavaScript', value: js ? 'Present' : 'None', tone: js ? 'warn' : 'ok', explain: js ? 'The file contains scripts. Sarva never runs them.' : 'No scripts found.' },
    { label: 'Producer', value: meta.info.Producer || '—', explain: 'The software that wrote the PDF.' },
    { label: 'Creator', value: meta.info.Creator || '—', explain: 'The app the document was made in.' },
  ];
  return { header, effective, rows };
}

export default function VersionChecker() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to check its version"
      dropHint="Version, standards it claims, encryption and how it was saved."
      action="Download report"
      initial={{}}
      panel={({ pdf }) => <CopyButton text={async () => (await check(pdf)).rows.map((r) => `${r.label}: ${r.value}`).join('\n')} />}
      main={({ pdf }) => <View pdf={pdf} />}
      run={async ({ pdf }) => {
        const r = await check(pdf);
        return jsonFile(`${pdf.name} version report.json`, Object.fromEntries(r.rows.map((x) => [x.label, x.value])));
      }}
    />
  );
}

function View({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'version', () => check(pdf));
  return (
    <Async state={state}>
      {(r) => (
        <div className="flex max-w-4xl flex-col gap-3">
          <Stats items={[{ label: 'PDF version', value: r.effective }, { label: 'Pages', value: pdf.pages }, { label: 'Encrypted', value: r.rows[2].value === 'None' ? 'No' : 'Yes' }, { label: 'Tagged', value: r.rows[4].value }]} />
          <Card title="Details">
            <dl className="m-0 divide-y divide-line">
              {r.rows.map((row) => (
                <div key={row.label} data-row={row.label} className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[200px_1fr]">
                  <dt className="text-sm font-medium text-ink2">{row.label}</dt>
                  <dd className="m-0 flex flex-col gap-0.5">
                    <span className="text-sm font-semibold">{row.tone && row.tone !== 'neutral' ? <Pill tone={row.tone}>{row.value}</Pill> : <span className="break-all">{row.value}</span>}</span>
                    <span className="text-xs text-muted">{row.explain}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      )}
    </Async>
  );
}
