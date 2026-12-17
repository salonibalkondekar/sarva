import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner } from '../../ui/run.tsx';
import { Icon, icons, NumberField } from '../../ui/fields.tsx';
import { useImages, type ImageItem } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { formatBytes } from '../../lib/format.ts';

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const NAMED: [number, string][] = [[1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [16 / 10, '16:10'], [21 / 9, '21:9'], [5 / 4, '5:4'], [2, '2:1'], [9 / 16, '9:16'], [3 / 4, '3:4'], [2 / 3, '2:3'], [4 / 5, '4:5']];

export function ratio(w: number, h: number): string {
  const g = gcd(w, h);
  const exact = `${w / g}:${h / g}`;
  if (w / g <= 32 && h / g <= 32) return exact;
  const r = w / h;
  const near = NAMED.find(([v]) => Math.abs(v - r) / v < 0.01);
  return near ? `≈ ${near[1]}` : `${r.toFixed(2)}:1`;
}

/** Pixels per inch stored in the file, if any. */
async function readDpi(it: ImageItem): Promise<number | null> {
  const b = new Uint8Array(await it.file.slice(0, 256 * 1024).arrayBuffer());
  if (it.format === 'png') {
    for (let i = 8; i + 8 < b.length; ) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (type === 'pHYs') {
        const x = ((b[i + 8] << 24) | (b[i + 9] << 16) | (b[i + 10] << 8) | b[i + 11]) >>> 0;
        return b[i + 16] === 1 ? Math.round(x * 0.0254) : null;
      }
      if (type === 'IDAT') break;
      i += 12 + len;
    }
    return null;
  }
  try {
    const exifr = (await import('exifr')).default;
    const m = await exifr.parse(it.file, { tiff: true, jfif: true, exif: false, gps: false, xmp: false, icc: false, iptc: false } as never);
    if (!m) return null;
    const x = Number(m.XResolution ?? m.Xdensity);
    if (!x) return null;
    const unit = String(m.ResolutionUnit ?? m.ResolutionUnits ?? m.Units ?? '').toLowerCase();
    if (unit === '3' || unit.startsWith('c') || (m.Xdensity && unit === '2')) return Math.round(x * 2.54);
    if (unit === '1' && !m.XResolution) return Math.round(x);
    if (unit === '0' || unit === 'none' || (m.Xdensity && unit === '0')) return null;
    return Math.round(x);
  } catch {
    return null;
  }
}

type Unit = 'px' | 'cm' | 'in';

export default function ImageDimensions() {
  const imgs = useImages();
  const runner = useRunner();
  const [dpi, setDpi] = useState<Record<string, number | null>>({});
  const [unit, setUnit] = useState<Unit>('px');
  const [printDpi, setPrintDpi] = useState(300);
  const [copied, setCopied] = useState(false);
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);

  useEffect(() => {
    (async () => {
      for (const it of imgs.items) {
        if (it.state !== 'ready' || it.id in dpi) continue;
        const v = await readDpi(it);
        setDpi((d) => ({ ...d, [it.id]: v }));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgs.items]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop images to see their dimensions" hint="Width, height, aspect ratio, megapixels and print size, for as many images as you like." accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const rows = imgs.items.filter((i) => i.state === 'ready');
  const size = (px: number, it: ImageItem) => {
    if (unit === 'px') return String(px);
    const d = dpi[it.id] || printDpi;
    const inches = px / d;
    return unit === 'in' ? inches.toFixed(2) : (inches * 2.54).toFixed(1);
  };
  const csv = [
    ['File', 'Format', 'Width px', 'Height px', 'Aspect ratio', 'Megapixels', 'DPI', 'Orientation', 'Bytes'].join(','),
    ...rows.map((it) => [`"${it.file.name.replace(/"/g, '""')}"`, IN_LABEL[it.format], it.width, it.height, ratio(it.width, it.height), ((it.width * it.height) / 1e6).toFixed(2), dpi[it.id] ?? '', it.width > it.height ? 'Landscape' : it.width < it.height ? 'Portrait' : 'Square', it.file.size].join(',')),
  ].join('\n');

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to add images"
      mainLabel="Dimensions"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label="Save as CSV" onClick={() => runner.run(async () => ({ name: 'image dimensions.csv', blob: new Blob([csv], { type: 'text/csv' }) }), { title: () => 'CSV saved' })} />
        </>
      }
      panelTitle="Show sizes in"
      panel={
        <>
          <Segmented<Unit> label="Unit" name="unit" value={unit} onChange={setUnit} options={[{ value: 'px', label: 'Pixels' }, { value: 'cm', label: 'cm' }, { value: 'in', label: 'Inches' }]} />
          {unit !== 'px' && <NumberField label="Print resolution, when the file has none" unit="dpi" value={printDpi} min={1} max={2400} onChange={setPrintDpi} />}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              if (!(await copyText(csv.replace(/,/g, '\t')))) return;
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy table'}
          </button>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2"><strong className="text-ink">{imgs.items.length} image{imgs.items.length === 1 ? '' : 's'}</strong></p>
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Remove all</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[13px]" data-table>
          <thead>
            <tr className="border-b border-line bg-surface2 text-left text-xs text-ink2">
              <th className="px-3 py-2 font-semibold">Image</th>
              <th className="px-2 py-2 font-semibold">Width × height{unit !== 'px' ? ` (${unit})` : ''}</th>
              <th className="px-2 py-2 font-semibold">Ratio</th>
              <th className="px-2 py-2 font-semibold">MP</th>
              <th className="px-2 py-2 font-semibold">DPI</th>
              <th className="px-2 py-2 font-semibold">Size</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {imgs.items.map((it) => (
              <tr key={it.id} data-item={it.file.name} className="border-b border-line last:border-0">
                <td className="px-3 py-1.5">
                  <span className="flex items-center gap-2">
                    <span className="flex h-8 w-8 flex-none items-center justify-center overflow-hidden rounded bg-surface2">{it.thumb && <img src={it.thumb} alt="" className="max-h-full max-w-full" />}</span>
                    <span className="min-w-0">
                      <span className="block max-w-[220px] truncate font-medium">{it.file.name}</span>
                      <span className="text-xs text-muted">{it.state === 'error' ? <span className="text-danger">{it.error}</span> : IN_LABEL[it.format]}</span>
                    </span>
                  </span>
                </td>
                {it.state === 'ready' ? (
                  <>
                    <td className="px-2 py-1.5 font-semibold tabular-nums" data-dims>{size(it.width, it)} × {size(it.height, it)}</td>
                    <td className="px-2 py-1.5 tabular-nums" data-ratio>{ratio(it.width, it.height)}</td>
                    <td className="px-2 py-1.5 tabular-nums">{((it.width * it.height) / 1e6).toFixed(1)}</td>
                    <td className="px-2 py-1.5 tabular-nums">{dpi[it.id] ?? '—'}</td>
                    <td className="px-2 py-1.5 tabular-nums">{formatBytes(it.file.size)}</td>
                  </>
                ) : (
                  <td colSpan={5} className="px-2 py-1.5 text-muted">{it.state === 'reading' ? 'Reading…' : ''}</td>
                )}
                <td className="pr-2"><button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${it.file.name}`} onClick={() => imgs.remove(it.id)}><Icon d={icons.trash} size={14} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ToolLayout>
  );
}
