import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { sizeName, toMm } from '../../lib/pdflib.ts';
import { libDoc } from './inspect.ts';
import { Async, Card, CopyButton, csvFile, Stats, Table, useAsync, fmtNum, Pill } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

type Unit = 'mm' | 'in' | 'pt';

interface PageRow {
  n: number;
  w: number;
  h: number;
  /** As shown, after rotation. */
  vw: number;
  vh: number;
  rotation: number;
  name?: string;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  cropped: boolean;
  media: string;
}

async function analyse(pdf: LoadedPdf): Promise<PageRow[]> {
  const doc = await libDoc(pdf);
  return doc.getPages().map((p, i) => {
    const crop = p.getCropBox();
    const media = p.getMediaBox();
    const rotation = ((p.getRotation().angle % 360) + 360) % 360;
    const turned = rotation === 90 || rotation === 270;
    const vw = turned ? crop.height : crop.width;
    const vh = turned ? crop.width : crop.height;
    const cropped = Math.abs(crop.width - media.width) > 0.5 || Math.abs(crop.height - media.height) > 0.5;
    return {
      n: i + 1,
      w: crop.width,
      h: crop.height,
      vw,
      vh,
      rotation,
      name: sizeName(vw, vh),
      orientation: Math.abs(vw - vh) < 1 ? 'Square' : vw > vh ? 'Landscape' : 'Portrait',
      cropped,
      media: `${fmtNum(media.width, 1)} × ${fmtNum(media.height, 1)} pt`,
    };
  });
}

const conv = (pt: number, u: Unit) => (u === 'mm' ? toMm(pt) : u === 'in' ? pt / 72 : pt);
const dims = (r: PageRow, u: Unit) => `${fmtNum(conv(r.vw, u), u === 'in' ? 2 : u === 'mm' ? 0 : 1)} × ${fmtNum(conv(r.vh, u), u === 'in' ? 2 : u === 'mm' ? 0 : 1)} ${u}`;

function groups(rows: PageRow[]) {
  const m = new Map<string, number[]>();
  for (const r of rows) {
    const key = `${r.name ?? dims(r, 'mm')} ${r.orientation.toLowerCase()}`;
    m.set(key, [...(m.get(key) ?? []), r.n]);
  }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}

export default function PageSizes() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to check its page sizes"
      dropHint="Paper size, orientation and rotation of every page."
      action="Download CSV"
      initial={{ unit: 'mm' as Unit }}
      panel={({ s, set, pdf }) => (
        <>
          <Segmented label="Units" name="unit" value={s.unit} onChange={(unit) => set({ unit })} options={[{ value: 'mm', label: 'mm' }, { value: 'in', label: 'inches' }, { value: 'pt', label: 'points' }]} />
          <CopyButton text={async () => groups(await analyse(pdf)).map(([k, v]) => `${v.length} × ${k}`).join('\n')} label="Copy summary" />
        </>
      )}
      main={({ pdf, s }) => <View pdf={pdf} unit={s.unit} />}
      run={async ({ pdf }) => {
        const rows = await analyse(pdf);
        return csvFile(`${pdf.name} page sizes.csv`, [
          ['Page', 'Width mm', 'Height mm', 'Width in', 'Height in', 'Width pt', 'Height pt', 'Paper', 'Orientation', 'Rotation'],
          ...rows.map((r) => [r.n, toMm(r.vw).toFixed(1), toMm(r.vh).toFixed(1), (r.vw / 72).toFixed(2), (r.vh / 72).toFixed(2), r.vw.toFixed(2), r.vh.toFixed(2), r.name ?? 'Custom', r.orientation, r.rotation]),
        ]);
      }}
    />
  );
}

function View({ pdf, unit }: { pdf: LoadedPdf; unit: Unit }) {
  const state = useAsync(pdf, 'sizes', () => analyse(pdf));
  return (
    <Async state={state}>
      {(rows) => {
        const g = groups(rows);
        const mixed = g.length > 1;
        return (
          <div className="flex flex-col gap-3">
            <Stats
              items={[
                { label: 'Pages', value: rows.length },
                { label: 'Sizes', value: new Set(rows.map((r) => r.name ?? dims(r, 'mm'))).size, hint: mixed ? 'Mixed page sizes' : 'All pages the same' },
                { label: 'Portrait', value: rows.filter((r) => r.orientation === 'Portrait').length },
                { label: 'Landscape', value: rows.filter((r) => r.orientation === 'Landscape').length },
                { label: 'Rotated', value: rows.filter((r) => r.rotation).length },
              ]}
            />
            <Card title="Summary">
              <ul data-summary className="m-0 flex list-none flex-col gap-1 px-4 py-3 text-sm">
                {g.map(([k, v]) => (
                  <li key={k}><strong>{v.length} page{v.length === 1 ? '' : 's'}</strong> {k}{mixed && v.length < rows.length ? <span className="text-muted"> · {v.length > 8 ? `${v.slice(0, 8).join(', ')}…` : v.join(', ')}</span> : null}</li>
                ))}
              </ul>
            </Card>
            <Card title="Every page">
              <Table
                label="Page sizes"
                head={['Page', 'Size', 'Paper', 'Orientation', 'Rotation', 'Boxes']}
                align={['r', 'l', 'l', 'l', 'r', 'l']}
                rows={rows.map((r) => [r.n, dims(r, unit), r.name ?? <span className="text-muted">Custom</span>, r.orientation, r.rotation ? `${r.rotation}°` : '—', r.cropped ? <Pill tone="warn">Cropped · media {r.media}</Pill> : <span className="text-muted">—</span>])}
              />
            </Card>
          </div>
        );
      }}
    </Async>
  );
}
