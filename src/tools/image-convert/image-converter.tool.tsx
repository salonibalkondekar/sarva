import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, type OutFile } from '../../ui/run.tsx';
import { Check, ColorField, Icon, icons, NumberField, Slider } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { decodeImage, closeDecoded } from '../../lib/image/decode.ts';
import { convertImage, isAnimated, targetSize, type ConvertOpts, type ResizeMode } from '../../lib/image/convert.ts';
import { formatInfo, IMAGE_ACCEPT, IN_LABEL, OUT_FORMATS, sniff, type InFormat, type OutFormat } from '../../lib/image/formats.ts';
import type { ToolProps } from '../ToolHost.tsx';

interface Item {
  id: string;
  file: File;
  format: InFormat;
  thumb: string;
  width: number;
  height: number;
  animated: boolean;
  state: 'reading' | 'ready' | 'working' | 'done' | 'error';
  result?: { blob: Blob; name: string; width: number; height: number; notes: string[] };
  error?: string;
}

/** Tools that are this converter with the formats fixed, e.g. JPG to PNG. */
export const PRESETS: Record<string, { to: OutFormat; title: string; hint?: string }> = {
  'image-converter': { to: 'jpg', title: 'Drop images to convert' },
  'batch-convert-images': { to: 'jpg', title: 'Drop images to convert them all', hint: 'Add as many as you like. They are saved together in one ZIP.' },
  'jpg-to-png': { to: 'png', title: 'Drop JPG images to turn into PNG' },
  'png-to-jpg': { to: 'jpg', title: 'Drop PNG images to turn into JPG', hint: 'See-through areas become white, or a colour you pick.' },
  'jpg-to-webp': { to: 'webp', title: 'Drop JPG images to turn into WebP', hint: 'WebP files are usually much smaller, with the same look.' },
  'png-to-webp': { to: 'webp', title: 'Drop PNG images to turn into WebP', hint: 'Transparency is kept.' },
  'webp-to-jpg': { to: 'jpg', title: 'Drop WebP images to turn into JPG' },
  'webp-to-png': { to: 'png', title: 'Drop WebP images to turn into PNG' },
  'avif-to-jpg': { to: 'jpg', title: 'Drop AVIF images to turn into JPG' },
  'avif-to-png': { to: 'png', title: 'Drop AVIF images to turn into PNG' },
  'bmp-to-png': { to: 'png', title: 'Drop BMP images to turn into PNG', hint: 'Same picture, a fraction of the file size.' },
  'gif-to-png': { to: 'png', title: 'Drop GIF images to turn into PNG', hint: 'Animated GIFs give their first frame.' },
  'image-to-ico': { to: 'ico', title: 'Drop an image to make an ICO icon', hint: 'Pick the icon sizes; they all go in one .ico file.' },
  'heic-to-jpg': { to: 'jpg', title: 'Drop iPhone HEIC photos to turn into JPG' },
  'heic-to-png': { to: 'png', title: 'Drop iPhone HEIC photos to turn into PNG' },
  'tiff-to-jpg': { to: 'jpg', title: 'Drop TIFF images to turn into JPG', hint: 'Multi-page TIFFs give their first page.' },
};

function change(before: number, after: number): string {
  const pct = Math.round((1 - after / before) * 100);
  if (pct > 0) return `${pct}% smaller`;
  if (pct === 0) return 'same size';
  const times = after / before;
  return times >= 2 ? `${times >= 10 ? Math.round(times) : times.toFixed(1)}× larger` : `${-pct}% larger`;
}

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
let n = 0;

async function readItem(file: File): Promise<Partial<Item>> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const format = sniff(head, file.name);
  if (format === 'unknown') return { format, state: 'error', error: 'Not an image Sarva can read.' };
  try {
    const d = await decodeImage(file);
    const b = d.frames[0].bitmap;
    const s = Math.min(1, 96 / Math.max(b.width, b.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * s));
    c.height = Math.max(1, Math.round(b.height * s));
    c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
    const animated = await isAnimated(file);
    const out = { format, thumb: c.toDataURL('image/png'), width: d.width, height: d.height, animated, state: 'ready' as const };
    closeDecoded(d);
    return out;
  } catch (err) {
    return { format, state: 'error', error: err instanceof Error ? err.message : 'Could not be read.' };
  }
}

export default function ImageConverter({ slug }: ToolProps) {
  const preset = PRESETS[slug] ?? PRESETS['image-converter'];
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<OutFormat>(preset.to);
  const [quality, setQuality] = useState(82);
  const [resize, setResize] = useState<{ mode: ResizeMode; width: number; height: number; percent: number }>({ mode: 'none', width: 1920, height: 1920, percent: 50 });
  const [fillOn, setFillOn] = useState(false);
  const [background, setBackground] = useState('#ffffff');
  const [icoSizes, setIcoSizes] = useState<number[]>([16, 32, 48, 256]);
  const [keepAnimation, setKeepAnimation] = useState(true);
  const runner = useRunner();
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const info = formatInfo(format);
  const update = (id: string, patch: Partial<Item>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function add(files: File[]) {
    const fresh: Item[] = files.map((file) => ({ id: `img${(n += 1)}`, file, format: 'unknown', thumb: '', width: 0, height: 0, animated: false, state: 'reading' }));
    setItems((prev) => [...prev, ...fresh]);
    for (const it of fresh) update(it.id, await readItem(it.file));
  }

  useEffect(() => {
    takeHandoff().then((f) => { if (f.length) add(f); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Changing a setting makes earlier results out of date.
  useEffect(() => {
    setItems((prev) => prev.map((i) => (i.state === 'done' ? { ...i, state: 'ready', result: undefined } : i)));
    runner.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, quality, resize, fillOn, background, icoSizes, keepAnimation]);

  const intake = useFileIntake(add, items.length > 0);

  if (!items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={preset.title} hint={preset.hint ?? 'JPG, PNG, WebP, AVIF, HEIC, GIF, BMP, TIFF, ICO and SVG. As many as you like.'} accept={IMAGE_ACCEPT} onFiles={add} />
      </div>
    );
  }

  const usable = items.filter((i) => i.state !== 'error' && i.state !== 'reading');
  const anyAnimated = items.some((i) => i.animated);
  const anyTransparentCapable = items.some((i) => ['png', 'webp', 'avif', 'gif', 'ico', 'tiff', 'svg', 'heic'].includes(i.format));

  const convert = () => {
    if (!usable.length) {
      runner.setError(items.some((i) => i.state === 'reading') ? 'Still reading your images. One moment.' : 'None of these files can be converted.');
      return;
    }
    const opts: ConvertOpts = { format, quality, resize, background: fillOn || !info.alpha ? background : null, icoSizes, keepAnimation };
    runner.run(
      async (progress) => {
        const files: OutFile[] = [];
        let k = 0;
        for (const it of itemsRef.current) {
          if (it.state === 'error' || it.state === 'reading') continue;
          k += 1;
          progress(`Converting ${k} of ${usable.length}: ${it.file.name}`);
          update(it.id, { state: 'working', error: undefined });
          try {
            const r = await convertImage(it.file, opts);
            const name = `${baseName(it.file.name)}.${format}`;
            update(it.id, { state: 'done', result: { blob: r.blob, name, width: r.width, height: r.height, notes: r.notes } });
            files.push({ name, blob: r.blob });
          } catch (err) {
            update(it.id, { state: 'ready', error: err instanceof Error ? err.message : 'Could not convert this image.' });
          }
        }
        if (!files.length) throw new Error('No image could be converted.');
        return files;
      },
      {
        zipName: `images (${info.label}).zip`,
        title: (f) => (f.length > 1 ? `${f.length} images converted · saved as a ZIP` : 'Image converted'),
        note: (f) => {
          const before = usable.reduce((s, i) => s + i.file.size, 0);
          const after = f.reduce((s, x) => s + x.blob.size, 0);
          const pct = Math.round((1 - after / before) * 100);
          return `${formatBytes(before)} → ${formatBytes(after)}${pct ? ` (${change(before, after)})` : ''}`;
        },
      },
    );
  };

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add images"
      mainLabel="Images"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label={`Convert to ${info.label}`} busy={!!runner.busy} onClick={convert} />
        </>
      }
      panelTitle="Convert"
      panel={
        <>
          <Segmented label="Convert to" name="format" value={format} columns={4} onChange={setFormat} options={OUT_FORMATS.map((o) => ({ value: o.value, label: o.label }))} />
          {info.lossy && (
            <div className="flex flex-col gap-1">
              <Slider label={format === 'avif' || format === 'webp' ? 'Quality (100 = lossless)' : 'Quality'} value={quality} min={10} max={100} onChange={setQuality} />
              <div className="flex justify-between text-[11px] text-muted"><span>Smaller file</span><span>Better picture</span></div>
            </div>
          )}
          {format === 'ico' ? (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Icon sizes (px)</legend>
              <div className="grid grid-cols-4 gap-2">
                {ICO_SIZES.map((s) => (
                  <Check key={s} label={String(s)} checked={icoSizes.includes(s)} onChange={(on) => setIcoSizes((prev) => (on ? [...prev, s] : prev.filter((x) => x !== s)))} />
                ))}
              </div>
            </fieldset>
          ) : (
            <>
              <Segmented label="Size" name="resize" value={resize.mode} onChange={(mode) => setResize((r) => ({ ...r, mode }))} options={[{ value: 'none', label: 'Original' }, { value: 'fit', label: 'Max size' }, { value: 'percent', label: 'Percent' }]} />
              {resize.mode === 'fit' && (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label="Max width" unit="px" value={resize.width} min={1} onChange={(width) => setResize((r) => ({ ...r, width }))} />
                  <NumberField label="Max height" unit="px" value={resize.height} min={1} onChange={(height) => setResize((r) => ({ ...r, height }))} />
                </div>
              )}
              {resize.mode === 'percent' && <Slider label="Scale" value={resize.percent} min={5} max={200} step={5} format={(v) => `${v}%`} onChange={(percent) => setResize((r) => ({ ...r, percent }))} />}
            </>
          )}
          {info.alpha ? (
            anyTransparentCapable && <Check label="Fill see-through areas with a colour" checked={fillOn} onChange={setFillOn} />
          ) : (
            anyTransparentCapable && <p className="m-0 text-[13px] text-ink2">{info.label} has no transparency, so see-through areas get this colour:</p>
          )}
          {(fillOn || !info.alpha) && anyTransparentCapable && <ColorField label="Background" value={background} onChange={setBackground} />}
          {anyAnimated && (
            format === 'gif' ? (
              <Check label="Keep animation" checked={keepAnimation} onChange={setKeepAnimation} />
            ) : (
              <p className="m-0 text-[13px] text-ink2">Animated images keep only their first frame in {info.label}. Choose GIF to keep the animation.</p>
            )
          )}
          <p className="m-0 text-xs text-muted">Camera and location details are left out of the new files.</p>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{items.length} image{items.length === 1 ? '' : 's'}</strong> · {formatBytes(items.reduce((s, i) => s + i.file.size, 0))}
        </p>
        <button type="button" className="btn btn-ghost" onClick={() => { setItems([]); runner.reset(); }}>Remove all</button>
      </div>
      <ul className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
        {items.map((it) => {
          const size = it.width ? targetSize(it.width, it.height, format === 'ico' ? { ...resize, mode: 'none' } : resize) : null;
          const r = it.result;
          const pct = r ? Math.round((1 - r.blob.size / it.file.size) * 100) : 0;
          return (
            <li key={it.id} data-item={it.file.name} className="flex items-center gap-3 px-3 py-2">
              <span className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:12px_12px]">
                {it.thumb ? (
                  <img src={it.thumb} alt="" className="max-h-full max-w-full object-contain" />
                ) : it.state === 'reading' ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
                ) : (
                  <span className="text-muted"><Icon d={icons.file} size={18} /></span>
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span data-name className="truncate text-sm font-medium" title={it.file.name}>{it.file.name}</span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  {it.format !== 'unknown' && <span className="rounded bg-surface2 px-1.5 py-px font-semibold text-ink2">{IN_LABEL[it.format]}</span>}
                  {it.width > 0 && <span>{it.width}×{it.height}</span>}
                  <span>· {formatBytes(it.file.size)}</span>
                  {it.animated && <span>· animated</span>}
                  {it.state !== 'error' && !r && size && (size.width !== it.width || size.height !== it.height) && <span>→ {size.width}×{size.height}</span>}
                </span>
                {it.error && <span role="alert" className="text-xs font-medium text-danger">{it.error}</span>}
                {r?.notes.map((note) => <span key={note} className="text-xs text-ink2">{note}</span>)}
              </span>
              <span className="flex flex-none items-center gap-2 text-right text-xs">
                {it.state === 'working' && <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-label="Converting" />}
                {r && (
                  <>
                    <span className="flex flex-col">
                      <span className="font-semibold text-ink">{formatInfo(format).label} · {formatBytes(r.blob.size)}</span>
                      <span className={pct > 0 ? 'text-accent-strong' : 'text-muted'}>{change(it.file.size, r.blob.size)}</span>
                    </span>
                    <button type="button" className="icon-quiet" aria-label={`Save ${r.name}`} title="Save" onClick={() => downloadBlob(r.blob, r.name)}><Icon d={icons.download} /></button>
                  </>
                )}
                <button type="button" className="icon-quiet" aria-label={`Remove ${it.file.name}`} onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}><Icon d={icons.trash} /></button>
              </span>
            </li>
          );
        })}
      </ul>
    </ToolLayout>
  );
}
