import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField, Slider } from '../../ui/fields.tsx';
import { canvasToBlob, renderPage } from '../../lib/pdfjs.ts';
import type { ToolProps } from '../ToolHost.tsx';

type Format = 'jpg' | 'png' | 'webp';
type Dpi = 72 | 150 | 300 | 0;
interface S {
  format: Format;
  dpi: Dpi;
  custom: number;
  quality: number;
}

const MIME: Record<Format, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const PRESET: Record<string, Format> = { 'pdf-to-jpg': 'jpg', 'pdf-to-png': 'png', 'pdf-to-webp': 'webp' };

export default function PdfToImages({ slug }: ToolProps) {
  const locked = PRESET[slug];
  const label = locked ? locked.toUpperCase() : 'images';
  return (
    <SinglePdfTool<S>
      dropTitle={`Drop a PDF to turn into ${label}`}
      dropHint="Each page becomes one picture. Several pictures come in one ZIP."
      action={locked ? `Save as ${locked.toUpperCase()}` : 'Save images'}
      pick="keep"
      pickInitial="all"
      pickLabel="Pages to save"
      initial={{ format: locked ?? 'jpg', dpi: 150, custom: 200, quality: 90 }}
      panel={({ s, set }) => (
        <>
          {!locked && (
            <Segmented label="Format" name="format" value={s.format} onChange={(format) => set({ format })} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }]} />
          )}
          <Segmented
            label="Resolution"
            name="dpi"
            value={s.dpi}
            onChange={(dpi) => set({ dpi })}
            options={[{ value: 72, label: '72 dpi' }, { value: 150, label: '150 dpi' }, { value: 300, label: '300 dpi' }, { value: 0, label: 'Custom' }]}
          />
          {s.dpi === 0 && <NumberField label="Custom resolution" value={s.custom} min={36} max={1200} unit="dpi" onChange={(custom) => set({ custom })} />}
          {s.format !== 'png' && <Slider label="Quality" value={s.quality} min={40} max={100} format={(v) => `${v}%`} onChange={(quality) => set({ quality })} />}
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      zipName={({ pdf, s }) => `${pdf.name} (${s.format.toUpperCase()}).zip`}
      run={async ({ pdf, s, sel }, progress) => {
        const dpi = s.dpi || Math.max(36, Math.min(1200, s.custom));
        const pad = String(pdf.pages).length;
        const files = [];
        for (const [k, i] of sel.list.entries()) {
          progress(`Drawing page ${i + 1} (${k + 1} of ${sel.list.length})…`);
          const canvas = await renderPage(pdf.doc, i + 1, { scale: dpi / 72 });
          const blob = await canvasToBlob(canvas, MIME[s.format], s.format === 'png' ? undefined : s.quality / 100);
          canvas.width = canvas.height = 0;
          files.push({ name: `${pdf.name}-${String(i + 1).padStart(pad, '0')}.${s.format}`, blob });
        }
        return files;
      }}
    />
  );
}
