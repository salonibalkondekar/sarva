import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { OutputField, defaultOutput, resolveFormat, type OutputState } from '../../ui/image/OutputField.tsx';
import { decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';

type Mode = 'grid' | 'size';

/** Cut lines along one side: equal parts, or every `tile` pixels (last piece smaller). */
function cuts(total: number, mode: Mode, parts: number, tile: number): number[] {
  const out = [0];
  if (mode === 'grid') {
    const p = Math.max(1, Math.min(total, Math.round(parts)));
    for (let i = 1; i < p; i += 1) out.push(Math.round((total * i) / p));
  } else {
    const t = Math.max(1, Math.round(tile));
    for (let x = t; x < total; x += t) out.push(x);
  }
  out.push(total);
  return out;
}

export default function ImageSplitter() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  const runner = useRunner();
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [mode, setMode] = useState<Mode>('grid');
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(2);
  const [tw, setTw] = useState(512);
  const [th, setTh] = useState(512);
  const [output, setOutput] = useState<OutputState>(defaultOutput);
  const canvas = useRef<HTMLCanvasElement>(null);
  useResetOn(runner, [mode, rows, cols, tw, th, output, item?.id]);

  useEffect(() => {
    if (!item || item.state !== 'ready') return;
    let live = true;
    decodeImage(item.file).then((d) => {
      d.frames.slice(1).forEach((f) => f.bitmap.close());
      if (live) setBitmap(d.frames[0].bitmap);
    });
    return () => {
      live = false;
    };
  }, [item]);

  const xs = bitmap ? cuts(bitmap.width, mode, cols, tw) : [];
  const ys = bitmap ? cuts(bitmap.height, mode, rows, th) : [];
  const count = Math.max(0, (xs.length - 1) * (ys.length - 1));

  useEffect(() => {
    const el = canvas.current;
    if (!el || !bitmap) return;
    const k = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    el.width = Math.round(bitmap.width * k);
    el.height = Math.round(bitmap.height * k);
    const g = el.getContext('2d')!;
    g.drawImage(bitmap, 0, 0, el.width, el.height);
    if (count > 400) return;
    g.lineWidth = Math.max(1, el.width / 500);
    g.setLineDash([8, 5]);
    for (const x of xs.slice(1, -1)) {
      g.strokeStyle = '#fff';
      g.beginPath();
      g.moveTo(x * k, 0);
      g.lineTo(x * k, el.height);
      g.stroke();
      g.strokeStyle = '#0f766e';
      g.lineDashOffset = 6;
      g.stroke();
      g.lineDashOffset = 0;
    }
    for (const y of ys.slice(1, -1)) {
      g.strokeStyle = '#fff';
      g.beginPath();
      g.moveTo(0, y * k);
      g.lineTo(el.width, y * k);
      g.stroke();
      g.strokeStyle = '#0f766e';
      g.lineDashOffset = 6;
      g.stroke();
      g.lineDashOffset = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bitmap, xs.join(), ys.join()]);

  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop an image to split" hint="Cut it into a grid of tiles or strips, for carousels, puzzles or printing." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }

  const preset = (r: number, c: number) => {
    setMode('grid');
    setRows(r);
    setCols(c);
  };

  const split = () => {
    if (!bitmap) return;
    if (count > 2500) {
      runner.setError(`That makes ${count} pieces. Choose bigger tiles (at most 2500 pieces).`);
      return;
    }
    runner.run(
      async (progress) => {
        const fmt = resolveFormat(output.out, item.format);
        const files: OutFile[] = [];
        const pr = String(ys.length - 1).length;
        const pc = String(xs.length - 1).length;
        let k = 0;
        for (let r = 0; r < ys.length - 1; r += 1) {
          for (let c = 0; c < xs.length - 1; c += 1) {
            k += 1;
            progress(`Saving piece ${k} of ${count}…`);
            const w = xs[c + 1] - xs[c];
            const h = ys[r + 1] - ys[r];
            const t = new OffscreenCanvas(w, h);
            t.getContext('2d')!.drawImage(bitmap, xs[c], ys[r], w, h, 0, 0, w, h);
            files.push({ name: `${baseName(item.file.name)} r${String(r + 1).padStart(pr, '0')} c${String(c + 1).padStart(pc, '0')}.${fmt}`, blob: await encodeCanvas(t, fmt, { quality: output.quality }) });
          }
        }
        return files;
      },
      { zipName: `${baseName(item.file.name)} (split).zip` },
    );
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to split this image instead"
      mainLabel="Image"
      actions={<PrimaryButton label="Split image" busy={!!runner.busy} onClick={split} />}
      panelTitle="Split"
      panel={
        <>
          <Segmented<Mode> label="Split by" name="mode" value={mode} onChange={setMode} options={[{ value: 'grid', label: 'Rows and columns' }, { value: 'size', label: 'Tile size' }]} />
          {mode === 'grid' ? (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Rows" value={rows} min={1} max={100} onChange={setRows} />
              <NumberField label="Columns" value={cols} min={1} max={100} onChange={setCols} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Tile width" unit="px" value={tw} min={1} onChange={setTw} />
              <NumberField label="Tile height" unit="px" value={th} min={1} onChange={setTh} />
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {[
              ['3 across', 1, 3],
              ['2 across', 1, 2],
              ['3 × 3', 3, 3],
              ['2 × 2', 2, 2],
              ['3 down', 3, 1],
            ].map(([label, r, c]) => (
              <button key={label as string} type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => preset(r as number, c as number)}>{label as string}</button>
            ))}
          </div>
          <OutputField value={output} onChange={setOutput} choices={['same', 'png', 'jpg', 'webp']} input={item.format} />
          {bitmap && (
            <p className="m-0 text-[13px] text-ink2" data-count>
              {count} piece{count === 1 ? '' : 's'} · about {xs[1] - xs[0]}×{ys[1] - ys[0]} px each{count > 1 ? ' · saved in a ZIP' : ''}
            </p>
          )}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{item.file.name}</strong>
          {item.state === 'ready' ? `${IN_LABEL[item.format]} · ${item.width}×${item.height} · ${formatBytes(item.file.size)}` : 'Opening…'}
        </p>
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
      </div>
      <div className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-3">
        <canvas ref={canvas} aria-label="Preview with cut lines" className="max-h-[70vh] max-w-full" />
      </div>
    </ToolLayout>
  );
}
