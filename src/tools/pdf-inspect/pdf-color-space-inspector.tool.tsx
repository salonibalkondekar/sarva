import { PDFArray, PDFName, PDFStream, type PDFContext, type PDFObject } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { libDoc, deref, dictOf, get, nameStr, numVal, pageDicts, resourceEntries, streamData, textStr, arrOf } from './inspect.ts';
import { eachPageResources } from './walk.ts';
import { Async, Card, CopyButton, jsonFile, Note, Pill, Stats, Table, useAsync } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

type Family = 'RGB' | 'CMYK' | 'Gray' | 'Spot' | 'Lab' | 'Pattern' | 'Other';

interface Space {
  label: string;
  family: Family;
  spots?: string[];
}

function describeSpace(ctx: PDFContext, o: PDFObject | undefined, depth = 0): Space {
  const v = deref(ctx, o);
  const n = nameStr(v);
  if (n) {
    if (n === 'DeviceRGB' || n === 'RGB') return { label: 'DeviceRGB', family: 'RGB' };
    if (n === 'DeviceCMYK' || n === 'CMYK') return { label: 'DeviceCMYK', family: 'CMYK' };
    if (n === 'DeviceGray' || n === 'G') return { label: 'DeviceGray', family: 'Gray' };
    if (n === 'Pattern') return { label: 'Pattern', family: 'Pattern' };
    return { label: n, family: 'Other' };
  }
  if (v instanceof PDFArray && depth < 5) {
    const kind = nameStr(deref(ctx, v.get(0)));
    if (kind === 'ICCBased') {
      const s = deref(ctx, v.get(1));
      const comps = s instanceof PDFStream ? numVal(get(ctx, s.dict, 'N')) : undefined;
      const fam: Family = comps === 4 ? 'CMYK' : comps === 1 ? 'Gray' : comps === 3 ? 'RGB' : 'Other';
      return { label: `ICC profile (${fam === 'Other' ? `${comps} channels` : fam})`, family: fam };
    }
    if (kind === 'CalRGB') return { label: 'CalRGB', family: 'RGB' };
    if (kind === 'CalGray') return { label: 'CalGray', family: 'Gray' };
    if (kind === 'Lab') return { label: 'Lab', family: 'Lab' };
    if (kind === 'Indexed' || kind === 'I') {
      const base = describeSpace(ctx, v.get(1), depth + 1);
      return { label: `Indexed (${base.label})`, family: base.family, spots: base.spots };
    }
    if (kind === 'Separation') {
      const spot = nameStr(deref(ctx, v.get(1))) ?? '?';
      if (spot === 'All') return { label: 'Separation: All (registration)', family: 'Other' };
      if (spot === 'None') return { label: 'Separation: None', family: 'Other' };
      return { label: `Spot colour: ${spot}`, family: 'Spot', spots: [spot] };
    }
    if (kind === 'DeviceN') {
      const names = arrOf(ctx, v.get(1))?.asArray().map((x) => nameStr(deref(ctx, x)) ?? '?') ?? [];
      const process = ['Cyan', 'Magenta', 'Yellow', 'Black'];
      const spots = names.filter((x) => !process.includes(x) && x !== 'None');
      return { label: `DeviceN (${names.join(', ')})`, family: spots.length ? 'Spot' : 'CMYK', spots };
    }
    if (kind === 'Pattern') return { label: 'Pattern', family: 'Pattern' };
    return { label: kind ?? 'Unknown', family: 'Other' };
  }
  return { label: 'Unknown', family: 'Other' };
}

interface PageReport {
  n: number;
  spaces: Space[];
  images: { label: string; count: number }[];
  ops: Family[];
}

interface Report {
  pages: PageReport[];
  families: Family[];
  spots: string[];
  intents: { type: string; condition: string; profile: string }[];
}

function contentOps(ctx: PDFContext, page: ReturnType<typeof pageDicts>[number]): Family[] {
  const c = get(ctx, page, 'Contents');
  const streams = c instanceof PDFArray ? c.asArray().map((x) => deref(ctx, x)) : [c];
  const found = new Set<Family>();
  for (const s of streams) {
    const bytes = streamData(s);
    if (!bytes) continue;
    const text = new TextDecoder('latin1').decode(bytes);
    for (const tok of text.split(/[\s[\]<>]+/)) {
      if (tok === 'rg' || tok === 'RG') found.add('RGB');
      else if (tok === 'k' || tok === 'K') found.add('CMYK');
      else if (tok === 'g' || tok === 'G') found.add('Gray');
    }
  }
  return [...found];
}

async function analyse(pdf: LoadedPdf): Promise<Report> {
  const doc = await libDoc(pdf);
  const ctx = doc.context;
  const pages: PageReport[] = pageDicts(doc).map((p, i) => ({ n: i + 1, spaces: [], images: [], ops: contentOps(ctx, p) }));
  eachPageResources(doc, (i, res) => {
    const pr = pages[i];
    const add = (s: Space) => !pr.spaces.some((x) => x.label === s.label) && pr.spaces.push(s);
    for (const cs of resourceEntries(ctx, res, 'ColorSpace')) add(describeSpace(ctx, cs.obj));
    for (const sh of resourceEntries(ctx, res, 'Shading')) {
      const d = dictOf(ctx, sh.obj);
      if (d) add(describeSpace(ctx, d.get(PDFName.of('ColorSpace'))));
    }
    for (const x of resourceEntries(ctx, res, 'XObject')) {
      if (!(x.obj instanceof PDFStream) || nameStr(get(ctx, x.obj.dict, 'Subtype')) !== 'Image') continue;
      const d = x.obj.dict;
      let label: string;
      if (get(ctx, d, 'ImageMask')) label = 'Stencil mask';
      else if (!d.get(PDFName.of('ColorSpace'))) label = 'Set inside the image (JPEG 2000)';
      else {
        const s = describeSpace(ctx, d.get(PDFName.of('ColorSpace')));
        add(s);
        label = s.label;
      }
      const e = pr.images.find((im) => im.label === label);
      if (e) e.count += 1;
      else pr.images.push({ label, count: 1 });
    }
  });
  for (const p of pages) {
    for (const f of p.ops) {
      const label = f === 'RGB' ? 'DeviceRGB' : f === 'CMYK' ? 'DeviceCMYK' : 'DeviceGray';
      if (!p.spaces.some((s) => s.label === label)) p.spaces.push({ label, family: f });
    }
  }
  const families = [...new Set(pages.flatMap((p) => p.spaces.map((s) => s.family)))].filter((f) => f !== 'Pattern' && f !== 'Other');
  const spots = [...new Set(pages.flatMap((p) => p.spaces.flatMap((s) => s.spots ?? [])))];
  const intents = (arrOf(ctx, doc.catalog.get(PDFName.of('OutputIntents')))?.asArray() ?? []).map((x) => {
    const d = dictOf(ctx, x);
    const prof = d ? deref(ctx, d.get(PDFName.of('DestOutputProfile'))) : undefined;
    const n = prof instanceof PDFStream ? numVal(get(ctx, prof.dict, 'N')) : undefined;
    return {
      type: (nameStr(get(ctx, d, 'S')) ?? '?').replace('GTS_', ''),
      condition: textStr(get(ctx, d, 'OutputConditionIdentifier')) ?? textStr(get(ctx, d, 'Info')) ?? '—',
      profile: n ? (n === 4 ? 'CMYK profile' : n === 3 ? 'RGB profile' : `${n}-channel profile`) : 'None',
    };
  });
  return { pages, families, spots, intents };
}

const tone = (f: Family) => (f === 'CMYK' ? 'ok' : f === 'Spot' ? 'warn' : 'neutral') as 'ok' | 'warn' | 'neutral';

function summary(r: Report): string {
  if (!r.families.length) return 'No colour found (the pages may be empty)';
  if (r.families.length === 1) return `${r.families[0]} only`;
  return `Mixed: ${r.families.join(', ')}`;
}

export default function ColorSpaces() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to check its colours"
      dropHint="RGB, CMYK, grey, spot colours and ICC profiles, page by page."
      action="Download report"
      initial={{}}
      panel={({ pdf }) => <CopyButton text={async () => { const r = await analyse(pdf); return [`Colour: ${summary(r)}`, ...(r.spots.length ? [`Spot colours: ${r.spots.join(', ')}`] : []), ...r.pages.map((p) => `Page ${p.n}: ${p.spaces.map((s) => s.label).join(', ') || 'none'}`)].join('\n'); }} />}
      main={({ pdf }) => <View pdf={pdf} />}
      run={async ({ pdf }) => {
        const r = await analyse(pdf);
        return jsonFile(`${pdf.name} colour report.json`, { summary: summary(r), families: r.families, spotColours: r.spots, outputIntents: r.intents, pages: r.pages.map((p) => ({ page: p.n, colourSpaces: p.spaces.map((s) => s.label), images: p.images })) });
      }}
    />
  );
}

function View({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'colour', () => analyse(pdf));
  return (
    <Async state={state}>
      {(r) => {
        const has = (f: Family) => r.families.includes(f);
        return (
          <div className="flex flex-col gap-3">
            <Stats
              items={[
                { label: 'Colour', value: <span data-summary>{summary(r)}</span> },
                { label: 'Spot colours', value: r.spots.length },
                { label: 'Output intent', value: r.intents.length ? r.intents[0].type : 'None' },
                { label: 'Pages', value: r.pages.length },
              ]}
            />
            {has('RGB') && !has('CMYK') && <Note>This PDF uses <strong>RGB</strong> colour, which is right for screens. A print shop will convert it to CMYK, and bright colours may look a little duller on paper.</Note>}
            {has('RGB') && has('CMYK') && <Note tone="warn">This PDF mixes <strong>RGB and CMYK</strong>. For professional printing, ask whether your printer wants everything in CMYK.</Note>}
            {has('CMYK') && !has('RGB') && <Note tone="ok">Colours are in <strong>CMYK</strong>, the model printing presses use.</Note>}
            {r.spots.length > 0 && <Note tone="warn">Spot colours: <strong>{r.spots.join(', ')}</strong>. Each one is printed with its own ink, unless your printer converts it.</Note>}
            {r.intents.length > 0 && (
              <Card title="Output intent">
                <Table head={['Standard', 'Printing condition', 'Profile']} rows={r.intents.map((x) => [x.type, x.condition, x.profile])} label="Output intents" />
              </Card>
            )}
            <Card title="Page by page">
              <Table
                label="Colour spaces per page"
                head={['Page', 'Colour spaces', 'Images']}
                align={['r', 'l', 'l']}
                rows={r.pages.map((p) => [
                  p.n,
                  <span className="flex flex-wrap gap-1">{p.spaces.length ? p.spaces.map((s) => <Pill key={s.label} tone={tone(s.family)}>{s.label}</Pill>) : <span className="text-muted">None</span>}</span>,
                  p.images.length ? <span className="text-ink2">{p.images.map((im) => `${im.count} × ${im.label}`).join(', ')}</span> : <span className="text-muted">—</span>,
                ])}
              />
            </Card>
          </div>
        );
      }}
    </Async>
  );
}
