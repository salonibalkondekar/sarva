import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { formatBytes } from '../../lib/format.ts';
import { compressPdf, rasterizePdf, type CompressInfo, type Level } from './compress.ts';

interface S {
  level: Level;
  strip: boolean;
}

let last: { info?: CompressInfo; kept: boolean } = { kept: false };

const HINT: Record<Level, string> = {
  light: 'Pictures stay sharp enough for print (220 dpi).',
  balanced: 'Good for screens and email (150 dpi).',
  strong: 'Smallest file that keeps text selectable (100 dpi).',
  max: 'Every page becomes a picture. Text can no longer be selected or searched.',
};

export default function CompressPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to make it smaller"
      dropHint="Pictures are shrunk; text stays sharp and selectable."
      action="Compress PDF"
      initial={{ level: 'balanced', strip: true }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Strength" name="level" columns={2} value={s.level} onChange={(level) => set({ level })} options={[{ value: 'light', label: 'Light' }, { value: 'balanced', label: 'Balanced' }, { value: 'strong', label: 'Strong' }, { value: 'max', label: 'Maximum' }]} />
          <p className={`m-0 text-[13px] ${s.level === 'max' ? 'font-medium text-danger' : 'text-ink2'}`}>{HINT[s.level]}</p>
          <Check label="Remove metadata and thumbnails" checked={s.strip} disabled={s.level === 'max'} onChange={(strip) => set({ strip })} />
        </>
      )}
      resultNote={({ pdf }, files) => {
        const before = pdf.file.size;
        const after = files[0].blob.size;
        if (last.kept) return `Already compact: no smaller version was possible, so this is your original file (${formatBytes(before)}).`;
        const pct = Math.round((1 - after / before) * 100);
        const pics = last.info ? ` · ${last.info.changed} of ${last.info.images} pictures shrunk` : '';
        return `${formatBytes(before)} → ${formatBytes(after)} (${pct}% smaller)${pics}`;
      }}
      run={async ({ pdf, s }, progress) => {
        let bytes: Uint8Array;
        last = { kept: false };
        if (s.level === 'max') bytes = await rasterizePdf(pdf.doc, progress);
        else {
          const r = await compressPdf(pdf.bytes, pdf.password, s.level, s.strip, progress);
          bytes = r.bytes;
          last.info = r.info;
        }
        if (bytes.length >= pdf.file.size && !pdf.password) {
          last.kept = true;
          return { name: pdf.file.name, blob: new Blob([pdf.bytes as BlobPart], { type: 'application/pdf' }) };
        }
        return { name: `${pdf.name} (compressed).pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) };
      }}
    />
  );
}
