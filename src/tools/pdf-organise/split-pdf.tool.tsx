import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField, TextField } from '../../ui/fields.tsx';
import { parseRangeGroups, formatRanges } from '../../lib/ranges.ts';
import { buildFromPages } from './ops.ts';

type Mode = 'every' | 'each' | 'ranges' | 'parts';
interface S {
  mode: Mode;
  every: number;
  parts: number;
  ranges: string;
}

const COLORS = ['#0f766e', '#7c3aed', '#c2410c', '#1d4ed8', '#be123c', '#4d7c0f', '#a16207', '#0e7490'];

function groupsFor(s: S, total: number): { groups: number[][]; error?: string } {
  const all = [...Array(total).keys()];
  if (s.mode === 'each') return { groups: all.map((i) => [i]) };
  if (s.mode === 'every') {
    const n = Math.max(1, Math.floor(s.every || 1));
    const groups: number[][] = [];
    for (let i = 0; i < total; i += n) groups.push(all.slice(i, i + n));
    return { groups };
  }
  if (s.mode === 'parts') {
    const parts = Math.max(1, Math.min(total, Math.floor(s.parts || 1)));
    const groups: number[][] = [];
    let start = 0;
    for (let k = 0; k < parts; k += 1) {
      const size = Math.floor(total / parts) + (k < total % parts ? 1 : 0);
      groups.push(all.slice(start, start + size));
      start += size;
    }
    return { groups };
  }
  return parseRangeGroups(s.ranges, total);
}

export default function SplitPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to split"
      dropHint="Cut it into several smaller PDFs: by page, every few pages, or by your own ranges."
      action="Split PDF"
      initial={{ mode: 'every', every: 2, parts: 2, ranges: '' }}
      onOpen={(pdf, set) => set({ ranges: pdf.pages > 2 ? `1-${Math.ceil(pdf.pages / 2)}, ${Math.ceil(pdf.pages / 2) + 1}-${pdf.pages}` : '1' })}
      panel={({ s, set, pdf }) => {
        const r = groupsFor(s, pdf.pages);
        return (
          <>
            <Segmented
              label="Split"
              name="mode"
              columns={2}
              value={s.mode}
              onChange={(mode) => set({ mode })}
              options={[
                { value: 'every', label: 'Every few pages' },
                { value: 'each', label: 'Every page' },
                { value: 'ranges', label: 'By ranges' },
                { value: 'parts', label: 'Equal parts' },
              ]}
            />
            {s.mode === 'every' && <NumberField label="Pages in each file" value={s.every} min={1} max={pdf.pages} onChange={(every) => set({ every })} />}
            {s.mode === 'parts' && <NumberField label="Number of files" value={s.parts} min={2} max={pdf.pages} onChange={(parts) => set({ parts })} />}
            {s.mode === 'ranges' && (
              <TextField label="Ranges, one file each" value={s.ranges} placeholder="1-3, 4-8, 9" onChange={(ranges) => set({ ranges })} error={r.error} hint="Separate files with commas. 1-3, 4-8 makes two PDFs." />
            )}
            {!r.error && <p className="m-0 text-[13px] text-ink2">This makes <strong className="text-ink">{r.groups.length} PDF{r.groups.length === 1 ? '' : 's'}</strong>{r.groups.length > 1 ? ', saved together in a ZIP' : ''}.</p>}
          </>
        );
      }}
      main={({ pdf, s }) => {
        const { groups } = groupsFor(s, pdf.pages);
        const fileOf = new Map<number, number>();
        groups.forEach((g, k) => g.forEach((i) => !fileOf.has(i) && fileOf.set(i, k)));
        return (
          <PageGrid
            items={Array.from({ length: pdf.pages }, (_, i) => {
              const k = fileOf.get(i);
              return { key: String(i), doc: pdf.doc, page: i + 1, label: String(i + 1), tag: k === undefined ? undefined : { text: `File ${k + 1}`, color: COLORS[k % COLORS.length] } };
            })}
          />
        );
      }}
      blocked={({ s, pdf }) => groupsFor(s, pdf.pages).error ?? null}
      zipName={({ pdf }) => `${pdf.name} (split).zip`}
      run={async ({ pdf, s }, progress) => {
        const { groups } = groupsFor(s, pdf.pages);
        const src = [{ bytes: pdf.bytes, password: pdf.password }];
        const files = [];
        const pad = String(groups.length).length;
        for (const [k, g] of groups.entries()) {
          progress(`Making file ${k + 1} of ${groups.length}…`);
          const label = g.length === 1 ? `page ${g[0] + 1}` : `pages ${formatRanges(g)}`;
          files.push({ name: `${pdf.name} ${String(k + 1).padStart(pad, '0')} (${label}).pdf`, blob: await buildFromPages(src, g.map((index) => ({ src: 0, index }))) });
        }
        return files;
      }}
    />
  );
}
