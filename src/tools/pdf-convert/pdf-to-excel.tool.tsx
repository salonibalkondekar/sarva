import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import type { PdfJsDoc } from '../../lib/pdfjs.ts';
import { pageTable, type Cell } from './table-extract.ts';

interface S {
  format: 'xlsx' | 'csv';
  sheets: 'each' | 'one';
}

function Preview({ doc, page }: { doc: PdfJsDoc; page: number | undefined }) {
  const [rows, setRows] = useState<Cell[][] | null>(null);
  useEffect(() => {
    let live = true;
    setRows(null);
    if (page === undefined) return;
    pageTable(doc, page + 1).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [doc, page]);
  if (page === undefined) return null;
  if (!rows) return <p className="m-0 text-sm text-ink2">Reading page {page + 1}…</p>;
  if (!rows.length) return <p className="m-0 rounded-xl bg-surface2 p-3 text-sm text-ink2">Page {page + 1} has no text. Scanned pages need OCR first.</p>;
  const width = Math.max(...rows.map((r) => r.length));
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <p className="m-0 text-[13px] text-ink2">Preview of page {page + 1}: {rows.length} rows × {width} columns</p>
      <div className="card max-h-[65vh] overflow-auto">
        <table data-preview className="w-full border-collapse text-[13px]">
          <tbody>
            {rows.slice(0, 200).map((r, i) => (
              <tr key={i} className="border-b border-line">
                <td className="w-8 bg-surface2 px-2 py-1 text-right text-xs text-muted">{i + 1}</td>
                {Array.from({ length: width }, (_, j) => (
                  <td key={j} className={`border-l border-line px-2 py-1 ${typeof r[j] === 'number' ? 'text-right tabular-nums' : ''}`}>{r[j] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PdfToExcel() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to turn into a spreadsheet"
      dropHint="Text is split into rows and columns. Works best on PDFs with tables."
      action="Save spreadsheet"
      pick="keep"
      pickInitial="all"
      initial={{ format: 'xlsx', sheets: 'each' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Format" name="format" value={s.format} onChange={(format) => set({ format })} options={[{ value: 'xlsx', label: 'Excel .xlsx' }, { value: 'csv', label: 'CSV' }]} />
          <Segmented
            label={s.format === 'xlsx' ? 'Sheets' : 'Files'}
            name="sheets"
            value={s.sheets}
            onChange={(sheets) => set({ sheets })}
            options={[{ value: 'each', label: s.format === 'xlsx' ? 'One per page' : 'One per page' }, { value: 'one', label: s.format === 'xlsx' ? 'All on one' : 'All in one' }]}
          />
        </>
      )}
      main={({ pdf, sel }) => <Preview doc={pdf.doc} page={sel.list[0]} />}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      zipName={({ pdf }) => `${pdf.name} (CSV).zip`}
      run={async ({ pdf, s, sel }, progress) => {
        const tables: { page: number; rows: Cell[][] }[] = [];
        for (const [k, i] of sel.list.entries()) {
          progress(`Reading page ${i + 1} (${k + 1} of ${sel.list.length})…`);
          tables.push({ page: i + 1, rows: await pageTable(pdf.doc, i + 1) });
        }
        const merged = () => tables.flatMap((t, k) => (k ? [[], ...t.rows] : t.rows));
        if (s.format === 'csv') {
          const csv = (rows: Cell[][]) => new Blob(['﻿' + XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(rows))], { type: 'text/csv;charset=utf-8' });
          if (s.sheets === 'one' || tables.length === 1) return { name: `${pdf.name}.csv`, blob: csv(merged()) };
          return tables.map((t) => ({ name: `${pdf.name} - page ${t.page}.csv`, blob: csv(t.rows) }));
        }
        const wb = XLSX.utils.book_new();
        if (s.sheets === 'one') XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(merged()), 'Pages');
        else tables.forEach((t) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t.rows.length ? t.rows : [['(no text on this page)']]), `Page ${t.page}`));
        const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', bookSST: true, compression: true }) as ArrayBuffer;
        return { name: `${pdf.name}.xlsx`, blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
      }}
    />
  );
}
