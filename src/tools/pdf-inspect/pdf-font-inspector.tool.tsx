import { PDFDict, PDFStream, PDFArray, type PDFContext, type PDFObject } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { libDoc, deref, dictOf, get, nameStr, resourceEntries } from './inspect.ts';
import { eachPageResources } from './walk.ts';
import { Async, Card, CopyButton, csvFile, Note, Pill, Stats, Table, useAsync } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

const STANDARD14 = /^(Times-(Roman|Bold|Italic|BoldItalic)|Helvetica(-Bold|-Oblique|-BoldOblique)?|Courier(-Bold|-Oblique|-BoldOblique)?|Symbol|ZapfDingbats)$/;

interface FontRow {
  key: string;
  name: string;
  type: string;
  embedded: boolean;
  subset: boolean;
  encoding: string;
  standard: boolean;
  pages: number[];
}

function describe(ctx: PDFContext, font: PDFDict): Omit<FontRow, 'key' | 'pages'> {
  const subtype = nameStr(get(ctx, font, 'Subtype')) ?? '?';
  let base = nameStr(get(ctx, font, 'BaseFont')) ?? (subtype === 'Type3' ? 'Type 3 font' : 'Unnamed');
  let descriptor = dictOf(ctx, get(ctx, font, 'FontDescriptor'));
  let type = subtype === 'TrueType' ? 'TrueType' : subtype === 'Type0' ? 'Type 0 (composite)' : subtype === 'Type3' ? 'Type 3' : subtype === 'MMType1' ? 'Multiple Master' : 'Type 1';
  if (subtype === 'Type0') {
    const desc = get(ctx, font, 'DescendantFonts');
    const first = desc instanceof PDFArray ? dictOf(ctx, desc.get(0)) : undefined;
    if (first) {
      descriptor = dictOf(ctx, get(ctx, first, 'FontDescriptor'));
      const ds = nameStr(get(ctx, first, 'Subtype'));
      type = ds === 'CIDFontType2' ? 'CID TrueType' : 'CID Type 0 (CFF)';
    }
  }
  let embedded = subtype === 'Type3';
  if (descriptor) {
    const ff3 = get(ctx, descriptor, 'FontFile3');
    if (get(ctx, descriptor, 'FontFile') || get(ctx, descriptor, 'FontFile2') || ff3) embedded = true;
    if (ff3 instanceof PDFStream && nameStr(get(ctx, ff3.dict, 'Subtype')) === 'OpenType') type += ' · OpenType';
  }
  const subset = /^[A-Z]{6}\+/.test(base);
  if (subset) base = base.slice(7);
  const encObj: PDFObject | undefined = get(ctx, font, 'Encoding');
  let encoding = nameStr(encObj) ?? '';
  if (encObj instanceof PDFDict) encoding = `${nameStr(get(ctx, encObj, 'BaseEncoding')) ?? 'Built-in'} + changes`;
  if (!encoding) encoding = subtype === 'Type3' ? 'Custom' : 'Built-in';
  if (get(ctx, font, 'ToUnicode')) encoding += ' · ToUnicode';
  return { name: base, type, embedded, subset, encoding, standard: !embedded && STANDARD14.test(base) };
}

async function analyse(pdf: LoadedPdf): Promise<FontRow[]> {
  const doc = await libDoc(pdf);
  const ctx = doc.context;
  const fonts = new Map<string, FontRow>();
  const ids = new Map<PDFDict, string>();
  eachPageResources(doc, (pageIndex, res) => {
    for (const f of resourceEntries(ctx, res, 'Font')) {
      const d = f.obj instanceof PDFDict ? f.obj : undefined;
      if (!d) continue;
      let key = f.ref ? f.ref.toString() : ids.get(d);
      if (!key) {
        key = `direct${ids.size}`;
        ids.set(d, key);
      }
      let row = fonts.get(key);
      if (!row) {
        row = { key, pages: [], ...describe(ctx, d) };
        fonts.set(key, row);
      }
      if (!row.pages.includes(pageIndex + 1)) row.pages.push(pageIndex + 1);
    }
  });
  void deref;
  return [...fonts.values()].sort((a, b) => a.pages[0] - b.pages[0] || a.name.localeCompare(b.name));
}

const pagesText = (p: number[]) => (p.length > 10 ? `${p.slice(0, 10).join(', ')}… (${p.length})` : p.join(', '));

export default function FontInspector() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to list its fonts"
      dropHint="See which fonts are used and whether they travel with the file."
      action="Download CSV"
      initial={{}}
      panel={({ pdf }) => <CopyButton text={async () => (await analyse(pdf)).map((f) => `${f.name} — ${f.type}, ${f.embedded ? (f.subset ? 'embedded subset' : 'embedded') : 'not embedded'}, pages ${pagesText(f.pages)}`).join('\n')} />}
      main={({ pdf }) => <View pdf={pdf} />}
      run={async ({ pdf }) => {
        const rows = await analyse(pdf);
        return csvFile(`${pdf.name} fonts.csv`, [['Font', 'Type', 'Embedded', 'Subset', 'Encoding', 'Pages'], ...rows.map((f) => [f.name, f.type, f.embedded ? 'yes' : 'no', f.subset ? 'yes' : 'no', f.encoding, f.pages.join(' ')])]);
      }}
    />
  );
}

function View({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'fonts', () => analyse(pdf));
  return (
    <Async state={state}>
      {(rows) => {
        const missing = rows.filter((f) => !f.embedded);
        const missingOdd = missing.filter((f) => !f.standard);
        return (
          <div className="flex flex-col gap-3">
            <Stats items={[{ label: 'Fonts', value: rows.length }, { label: 'Embedded', value: rows.length - missing.length }, { label: 'Not embedded', value: missing.length }, { label: 'Subsets', value: rows.filter((f) => f.subset).length }]} />
            {!rows.length && <Note>No fonts found. The pages may be scanned images, or the text was turned into shapes.</Note>}
            {missingOdd.length > 0 && <Note tone="warn"><strong>{missingOdd.length} font{missingOdd.length > 1 ? 's are' : ' is'} not embedded.</strong> On other computers the text may show in a different font. Print shops usually ask for every font to be embedded.</Note>}
            {missing.length > 0 && !missingOdd.length && <Note>Only standard PDF fonts (like Helvetica or Times) are not embedded. Every PDF reader has these, so the text looks right everywhere, but some print shops and PDF/A still ask for them to be embedded.</Note>}
            {rows.length > 0 && (
              <Card title="Fonts">
                <Table
                  label="Fonts"
                  head={['Font', 'Type', 'Embedded', 'Encoding', 'Pages']}
                  rows={rows.map((f) => [
                    <span className="font-medium">{f.name}</span>,
                    f.type,
                    f.embedded ? <Pill tone="ok">{f.subset ? 'Subset' : 'Full'}</Pill> : <Pill tone={f.standard ? 'neutral' : 'warn'}>{f.standard ? 'No · standard' : 'No'}</Pill>,
                    <span className="text-ink2">{f.encoding}</span>,
                    <span className="tabular-nums text-ink2">{pagesText(f.pages)}</span>,
                  ])}
                />
              </Card>
            )}
          </div>
        );
      }}
    </Async>
  );
}
