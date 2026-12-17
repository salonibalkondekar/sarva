import FileToPdf from './FileToPdf.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { layoutPdf, type Block, type Cell } from './layout.ts';
import { defaultSetup, layoutOpts, SetupFields, type Setup } from './shared.tsx';
import { baseName } from '../../lib/format.ts';

interface Sheet {
  name: string;
  rows: Cell[][];
  /** Column widths from the sheet, in points, when it has them. */
  widths?: number[];
}
interface Model {
  sheets: Sheet[];
}
interface S extends Setup {
  picked: string[];
  fit: boolean;
  grid: boolean;
  header: boolean;
  titles: boolean;
  widths: 'content' | 'sheet';
}

const MAX_ROWS = 20000;

async function load(file: File): Promise<{ model: Model; notes?: string[] }> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true, dense: false });
  const notes: string[] = [];
  const sheets: Sheet[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws['!ref']) {
      sheets.push({ name, rows: [] });
      continue;
    }
    const range = XLSX.utils.decode_range(ws['!ref']);
    let lastRow = -1;
    let lastCol = -1;
    for (let r = range.s.r; r <= range.e.r; r += 1)
      for (let c = range.s.c; c <= range.e.c; c += 1) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell && (cell.w ?? cell.v ?? '') !== '') {
          lastRow = Math.max(lastRow, r);
          lastCol = Math.max(lastCol, c);
        }
      }
    if (lastRow < 0) {
      sheets.push({ name, rows: [] });
      continue;
    }
    if (lastRow - range.s.r + 1 > MAX_ROWS) {
      notes.push(`“${name}” has more than ${MAX_ROWS.toLocaleString()} rows; only the first ${MAX_ROWS.toLocaleString()} are included.`);
      lastRow = range.s.r + MAX_ROWS - 1;
    }
    const merges = (ws['!merges'] ?? []) as { s: { r: number; c: number }; e: { r: number; c: number } }[];
    const covered = new Set<string>();
    const spanAt = new Map<string, number>();
    for (const m of merges) {
      spanAt.set(`${m.s.r}:${m.s.c}`, Math.min(m.e.c, lastCol) - m.s.c + 1);
      for (let r = m.s.r; r <= m.e.r; r += 1) for (let c = m.s.c; c <= m.e.c; c += 1) if (r !== m.s.r || c !== m.s.c) covered.add(`${r}:${c}`);
    }
    const rows: Cell[][] = [];
    for (let r = range.s.r; r <= lastRow; r += 1) {
      const row: Cell[] = [];
      for (let c = range.s.c; c <= lastCol; c += 1) {
        const key = `${r}:${c}`;
        if (covered.has(key) && !spanAt.has(key)) {
          // Hidden under a merged cell: covered by the merge on the left, or an empty cell under a tall merge.
          const leftMerged = merges.some((m) => m.s.r === r && c > m.s.c && c <= m.e.c);
          if (!leftMerged) row.push({ runs: [{ text: '' }] });
          continue;
        }
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        const text = cell ? String(cell.w ?? (cell.v instanceof Date ? cell.v.toLocaleDateString() : (cell.v ?? ''))) : '';
        row.push({ runs: [{ text }], align: cell?.t === 'n' || cell?.t === 'd' ? 'right' : undefined, colspan: spanAt.get(key) });
      }
      rows.push(row);
    }
    const cols = (ws['!cols'] ?? []) as { wpx?: number; wch?: number; width?: number; hidden?: boolean }[];
    const widths = cols.length ? Array.from({ length: lastCol - range.s.c + 1 }, (_, i) => {
      const col = cols[range.s.c + i];
      const px = col?.wpx ?? (col?.wch ? col.wch * 7 + 5 : col?.width ? col.width * 7 : 64);
      return px * 0.75;
    }) : undefined;
    sheets.push({ name, rows, widths });
  }
  if (!sheets.some((s) => s.rows.length)) throw new Error('This spreadsheet is empty.');
  return { model: { sheets }, notes };
}

function build(model: Model, s: S): Block[] {
  const blocks: Block[] = [];
  const chosen = model.sheets.filter((sh) => s.picked.includes(sh.name) && sh.rows.length);
  chosen.forEach((sh, k) => {
    if (k) blocks.push({ t: 'break' });
    if (s.titles) blocks.push({ t: 'h', level: 4, runs: [{ text: sh.name }] });
    blocks.push({
      t: 'table',
      rows: sh.rows.map((cells, i) => ({ cells, header: s.header && i === 0 })),
      widths: s.widths === 'sheet' ? sh.widths : undefined,
      grid: s.grid,
      fit: s.fit,
      repeatHeader: s.header,
    });
  });
  return blocks.length ? blocks : [{ t: 'p', runs: [{ text: 'No sheets chosen.' }] }];
}

export default function ExcelToPdf() {
  return (
    <FileToPdf<Model, S>
      dropTitle="Drop a spreadsheet"
      dropHint="Excel (.xlsx, .xls), OpenDocument (.ods) or CSV. Each sheet becomes a neat table."
      accept=".xlsx,.xlsm,.xls,.ods,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
      isFile={(f) => /\.(xlsx|xlsm|xlsb|xls|ods|csv|tsv)$/i.test(f.name)}
      wrongFile="That is not a spreadsheet. Choose an .xlsx, .xls, .ods or .csv file."
      initial={{ ...defaultSetup, orientation: 'landscape', marginMm: 8, fontSize: 9, picked: [], fit: true, grid: true, header: true, titles: true, widths: 'content' }}
      load={load}
      initialFor={(l) => ({ picked: l.model.sheets.filter((sh) => sh.rows.length).map((sh) => sh.name) })}
      nameOf={(s) => s.name}
      panel={({ s, set, loaded }) => {
        const named = loaded.model.sheets.filter((sh) => sh.rows.length);
        return (
          <>
            {named.length > 1 && (
              <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
                <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Sheets</legend>
                {named.map((sh) => (
                  <Check
                    key={sh.name}
                    label={sh.name}
                    hint={`${sh.rows.length} row${sh.rows.length === 1 ? '' : 's'}`}
                    checked={s.picked.includes(sh.name)}
                    onChange={(on) => set({ picked: on ? [...s.picked, sh.name] : s.picked.filter((n) => n !== sh.name) })}
                  />
                ))}
              </fieldset>
            )}
            <SetupFields s={s} set={set} namePlaceholder={baseName(loaded.file.name)} fontSizes={[7, 8, 9, 10, 11]} />
            <Segmented label="Column widths" name="widths" value={s.widths} onChange={(widths) => set({ widths })} options={[{ value: 'content', label: 'Fit content' }, { value: 'sheet', label: 'As in sheet' }]} />
            <Check label="Shrink to page width" checked={s.fit} onChange={(fit) => set({ fit })} />
            <Check label="First row is a header" hint="Bold, and repeated on every page" checked={s.header} onChange={(header) => set({ header })} />
            <Check label="Gridlines" checked={s.grid} onChange={(grid) => set({ grid })} />
            <Check label="Sheet names as titles" checked={s.titles} onChange={(titles) => set({ titles })} />
          </>
        );
      }}
      build={(l, s, progress) => layoutPdf(build(l.model, s), { ...layoutOpts(s), title: baseName(l.file.name) }, progress)}
    />
  );
}
