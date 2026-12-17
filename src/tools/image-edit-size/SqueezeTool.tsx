import { useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, type OutFile } from '../../ui/run.tsx';
import { Check, Icon, icons, NumberField, Slider } from '../../ui/fields.tsx';
import { useImages, type ImageItem } from '../../ui/image/useImages.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, sameFormat } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL, formatInfo, type OutFormat } from '../../lib/image/formats.ts';
import { ctx2d, toCanvas } from '../../lib/image/canvas.ts';
import { scaleHQ } from './ops.ts';
import { encodeToTarget, palettePng, similarity } from './squeeze.ts';

export type SqueezeMode = 'compress' | 'target' | 'optimize';
type Fmt = 'same' | 'jpg' | 'webp' | 'avif' | 'png';
type Preset = 'light' | 'balanced' | 'strong' | 'custom';
type Level = 'high' | 'balanced' | 'small';

interface Result {
  blob: Blob;
  name: string;
  width: number;
  height: number;
  note?: string;
  kept?: boolean;
  missed?: boolean;
}

const PRESET_Q: Record<Exclude<Preset, 'custom'>, number> = { light: 88, balanced: 76, strong: 58 };
const FLOOR: Record<Level, number> = { high: 0.985, balanced: 0.97, small: 0.95 };

function hasAlpha(c: OffscreenCanvas): boolean {
  const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true;
  return false;
}

const pct = (a: number, b: number) => Math.round((1 - b / a) * 100);

export default function SqueezeTool({ mode, title, hint }: { mode: SqueezeMode; title: string; hint: string }) {
  const imgs = useImages();
  const runner = useRunner();
  const [preset, setPreset] = useState<Preset>('balanced');
  const [quality, setQuality] = useState(76);
  const [byTarget, setByTarget] = useState(mode === 'target');
  const [targetKb, setTargetKb] = useState(mode === 'target' ? 50 : 200);
  const [allowShrink, setAllowShrink] = useState(true);
  const [fmt, setFmt] = useState<Fmt>(mode === 'target' ? 'jpg' : 'same');
  const [reduceColors, setReduceColors] = useState(true);
  const [colors, setColors] = useState(256);
  const [limit, setLimit] = useState(mode === 'optimize');
  const [maxSide, setMaxSide] = useState(2560);
  const [keepSmaller, setKeepSmaller] = useState(true);
  const [level, setLevel] = useState<Level>('balanced');
  const [avif, setAvif] = useState(false);
  const [results, setResults] = useState<Record<string, Result>>({});
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);

  useEffect(() => {
    setResults({});
    runner.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, quality, byTarget, targetKb, allowShrink, fmt, reduceColors, colors, limit, maxSide, keepSmaller, level, avif]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={title} hint={hint} accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  async function processOne(it: ImageItem, progress: (m: string) => void): Promise<Result> {
    const d = await decodeImage(it.file);
    try {
      let c = toCanvas(d.frames[0].bitmap);
      if (limit && Math.max(c.width, c.height) > maxSide) {
        const k = maxSide / Math.max(c.width, c.height);
        c = scaleHQ(c, c.width * k, c.height * k);
      }
      const base = baseName(it.file.name);
      const resized = c.width !== it.width || c.height !== it.height;

      if (mode === 'optimize') {
        const alpha = hasAlpha(c);
        const floor = FLOOR[level];
        const cands: { blob: Blob; label: string; f: OutFormat }[] = [];
        const lossy: OutFormat[] = [...(alpha ? [] : (['jpg'] as OutFormat[])), 'webp', ...(avif ? (['avif'] as OutFormat[]) : [])];
        for (const f of lossy) {
          let lo = 30;
          let hi = 95;
          let best: Blob | null = null;
          let bestQ = 95;
          for (let i = 0; i < 5; i += 1) {
            const q = Math.round((lo + hi) / 2);
            progress(`${it.file.name}: trying ${formatInfo(f).label} at ${q}…`);
            const b = await encodeCanvas(c, f, { quality: q });
            if ((await similarity(c, b)) >= floor) {
              best = b;
              bestQ = q;
              hi = q - 1;
            } else lo = q + 1;
          }
          if (!best) best = await encodeCanvas(c, f, { quality: 95 });
          cands.push({ blob: best, label: `${formatInfo(f).label} at quality ${bestQ}`, f });
        }
        progress(`${it.file.name}: trying PNG…`);
        const pal = await palettePng(c, 256);
        if ((await similarity(c, pal)) >= floor + 0.005) cands.push({ blob: pal, label: 'PNG with 256 colours', f: 'png' });
        if (alpha || it.format === 'png') cands.push({ blob: await encodeCanvas(c, 'png'), label: 'PNG', f: 'png' });
        cands.sort((a, b) => a.blob.size - b.blob.size);
        const win = cands[0];
        if (!resized && win.blob.size >= it.file.size) return { blob: it.file, name: it.file.name, width: it.width, height: it.height, kept: true, note: 'Already well compressed; original kept' };
        return { blob: win.blob, name: `${base}.${win.f}`, width: c.width, height: c.height, note: `Best: ${win.label}` };
      }

      const out: OutFormat = fmt === 'same' ? sameFormat(it.format) : fmt;
      let blob: Blob;
      let missed = false;
      let note: string | undefined;
      let width = c.width;
      let height = c.height;
      if (out === 'png') {
        blob = reduceColors ? await palettePng(c, colors) : await encodeCanvas(c, 'png');
        if (byTarget && blob.size > targetKb * 1024) {
          missed = true;
          note = 'PNG cannot aim at a size; pick JPG or WebP for that';
        }
      } else if (byTarget || mode === 'target') {
        const r = await encodeToTarget(c, out, targetKb * 1024, { allowShrink, progress: (m) => progress(`${it.file.name}: ${m}`) });
        blob = r.blob;
        width = r.width;
        height = r.height;
        missed = !r.ok;
        note = r.ok ? `Quality ${r.quality}${r.width !== c.width ? ', made smaller to fit' : ''}` : `Could not get under ${targetKb} KB${allowShrink ? '' : ' without making it smaller'}`;
      } else {
        const q = preset === 'custom' ? quality : PRESET_Q[preset];
        blob = await encodeCanvas(c, out, { quality: q });
      }
      const name = `${base}.${out}`;
      const sameType = out === sameFormat(it.format) && it.format !== 'heic';
      if (keepSmaller && mode !== 'target' && sameType && !resized && blob.size >= it.file.size) {
        return { blob: it.file, name: it.file.name, width: it.width, height: it.height, kept: true, note: 'Already smaller than any result; original kept' };
      }
      return { blob, name, width, height, note, missed };
    } finally {
      closeDecoded(d);
    }
  }

  const go = () => {
    if (!imgs.ready.length) {
      runner.setError(imgs.reading ? 'Still reading your images. One moment.' : 'None of these files can be used.');
      return;
    }
    runner.run(
      async (progress) => {
        const files: OutFile[] = [];
        const list = imgs.current().filter((i) => i.state === 'ready');
        for (const [k, it] of list.entries()) {
          progress(`Image ${k + 1} of ${list.length}: ${it.file.name}`);
          const r = await processOne(it, progress);
          setResults((prev) => ({ ...prev, [it.id]: r }));
          if (!r.missed) files.push({ name: r.name, blob: r.blob });
        }
        if (!files.length) throw new Error(list.length > 1 ? `None of these could get under ${targetKb} KB. Allow making them smaller, or pick a larger size.` : `This picture cannot get under ${targetKb} KB${allowShrink ? '' : ' at its current size. Tick "Make the picture smaller if needed"'}, or pick a larger size.`);
        return files;
      },
      {
        zipName: mode === 'target' ? `images under ${targetKb} KB.zip` : 'compressed images.zip',
        title: (f) => (f.length > 1 ? `${f.length} images saved as a ZIP` : 'Image saved') + (f.length < imgs.ready.length ? ` · ${imgs.ready.length - f.length} could not reach the size` : ''),
        note: (f) => {
          const before = imgs.ready.reduce((n, i) => n + i.file.size, 0);
          const after = f.reduce((n, x) => n + x.blob.size, 0);
          const p = pct(before, after);
          return `${formatBytes(before)} → ${formatBytes(after)}${p > 0 ? ` (${p}% smaller)` : ''}`;
        },
      },
    );
  };

  const outFmt: OutFormat | null = fmt === 'same' ? null : fmt;
  const panel =
    mode === 'optimize' ? (
      <>
        <Segmented label="Look" name="level" value={level} onChange={setLevel} options={[{ value: 'high', label: 'Best looking' }, { value: 'balanced', label: 'Balanced' }, { value: 'small', label: 'Smallest' }]} />
        <Check label="Also try AVIF" hint="Often smallest, but slower, and some older apps can't open it." checked={avif} onChange={setAvif} />
        <Check label="Limit very large images" checked={limit} onChange={setLimit} />
        {limit && <NumberField label="Longest side" unit="px" value={maxSide} min={64} onChange={setMaxSide} />}
      </>
    ) : (
      <>
        {mode === 'compress' && <Segmented label="Aim for" name="by" value={byTarget ? 'size' : 'quality'} onChange={(v) => setByTarget(v === 'size')} options={[{ value: 'quality', label: 'Quality' }, { value: 'size', label: 'File size' }]} />}
        {mode === 'compress' && !byTarget && (
          <>
            <Segmented label="Compression" name="preset" columns={4} value={preset} onChange={(p) => { setPreset(p); if (p !== 'custom') setQuality(PRESET_Q[p]); }} options={[{ value: 'light', label: 'Light' }, { value: 'balanced', label: 'Balanced' }, { value: 'strong', label: 'Strong' }, { value: 'custom', label: 'Custom' }]} />
            {preset === 'custom' && <Slider label="Quality" value={quality} min={10} max={100} onChange={setQuality} />}
          </>
        )}
        {(byTarget || mode === 'target') && (
          <>
            {mode === 'target' && (
              <Segmented label="Target" name="kb" columns={5} value={[20, 50, 100, 200, 500].includes(targetKb) ? targetKb : 0} onChange={(v) => v && setTargetKb(v)} options={[{ value: 20, label: '20 KB' }, { value: 50, label: '50 KB' }, { value: 100, label: '100 KB' }, { value: 200, label: '200 KB' }, { value: 500, label: '500 KB' }]} />
            )}
            <NumberField label="Under" unit="KB" value={targetKb} min={2} onChange={setTargetKb} />
            <Check label="Make the picture smaller if needed" hint="Otherwise only the quality goes down." checked={allowShrink} onChange={setAllowShrink} />
          </>
        )}
        <Segmented
          label="Save as"
          name="fmt"
          columns={mode === 'target' ? 3 : 5}
          value={fmt}
          onChange={setFmt}
          options={(mode === 'target' ? (['jpg', 'webp', 'avif'] as Fmt[]) : (['same', 'jpg', 'webp', 'avif', 'png'] as Fmt[])).map((f) => ({ value: f, label: f === 'same' ? 'Same' : formatInfo(f).label }))}
        />
        {outFmt === 'png' || (fmt === 'same' && imgs.ready.some((i) => sameFormat(i.format) === 'png')) ? (
          <>
            <Check label="Reduce colours (PNG)" hint="Much smaller for graphics, logos and screenshots. Photos may show banding." checked={reduceColors} onChange={setReduceColors} />
            {reduceColors && <Segmented label="Colours" name="colors" columns={4} value={colors} onChange={setColors} options={[256, 128, 64, 32].map((v) => ({ value: v, label: String(v) }))} />}
          </>
        ) : null}
        <Check label="Limit size" checked={limit} onChange={setLimit} />
        {limit && <NumberField label="Longest side" unit="px" value={maxSide} min={16} onChange={setMaxSide} />}
        {mode === 'compress' && <Check label="Keep the original if it is already smaller" checked={keepSmaller} onChange={setKeepSmaller} />}
      </>
    );

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to add images"
      mainLabel="Images"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label={mode === 'optimize' ? 'Optimise' : mode === 'target' ? 'Resize to size' : 'Compress'} busy={!!runner.busy} onClick={go} />
        </>
      }
      panelTitle="Options"
      panel={panel}
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{imgs.items.length} image{imgs.items.length === 1 ? '' : 's'}</strong> · {formatBytes(imgs.items.reduce((n, i) => n + i.file.size, 0))}
        </p>
        <button type="button" className="btn btn-ghost" onClick={() => { imgs.clear(); setResults({}); runner.reset(); }}>Remove all</button>
      </div>
      <ul className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
        {imgs.items.map((it) => {
          const r = results[it.id];
          const p = r ? pct(it.file.size, r.blob.size) : 0;
          return (
            <li key={it.id} data-item={it.file.name} className="flex items-center gap-3 px-3 py-2">
              <span className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">
                {it.thumb ? <img src={it.thumb} alt="" className="max-h-full max-w-full object-contain" /> : it.state === 'reading' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" /> : <span className="text-muted"><Icon d={icons.file} size={18} /></span>}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span data-name className="truncate text-sm font-medium" title={it.file.name}>{it.file.name}</span>
                <span className="text-xs text-muted">
                  {it.state === 'error' ? <span className="text-danger">{it.error}</span> : `${IN_LABEL[it.format]} · ${it.width}×${it.height} · ${formatBytes(it.file.size)}`}
                </span>
                {r?.note && <span className={`text-xs ${r.missed ? 'font-medium text-danger' : 'text-ink2'}`}>{r.note}</span>}
              </span>
              {r && (
                <span className="flex flex-none items-center gap-2 text-right text-xs">
                  <span className="flex flex-col">
                    <span data-result-size className="font-semibold text-ink">{formatBytes(r.blob.size)}{r.width !== it.width ? ` · ${r.width}×${r.height}` : ''}</span>
                    <span className={p > 0 ? 'text-accent-strong' : 'text-muted'}>{r.kept ? 'unchanged' : p > 0 ? `${p}% smaller` : p < 0 ? `${-p}% larger` : 'same size'}</span>
                  </span>
                  <button type="button" className="icon-quiet" aria-label={`Save ${r.name}`} onClick={() => downloadBlob(r.blob, r.name)}><Icon d={icons.download} /></button>
                </span>
              )}
              <button type="button" className="icon-quiet flex-none" aria-label={`Remove ${it.file.name}`} onClick={() => imgs.remove(it.id)}><Icon d={icons.trash} /></button>
            </li>
          );
        })}
      </ul>
    </ToolLayout>
  );
}
