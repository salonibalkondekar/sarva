import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { closeDecoded, decodeImage, type Decoded } from '../../lib/image/decode.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { zipFiles } from '../../lib/zip.ts';

interface S {
  out: 'frames' | 'sheet';
  fmt: 'png' | 'jpg' | 'webp';
  cols: number;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;

function Thumb({ bmp }: { bmp: ImageBitmap }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const k = Math.min(1, 160 / Math.max(bmp.width, bmp.height));
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  }, [bmp]);
  return <canvas ref={ref} className="max-h-full max-w-full" />;
}

async function encode(c: OffscreenCanvas, fmt: S['fmt']) {
  if (fmt === 'jpg') {
    const g = c.getContext('2d')!;
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
  }
  return c.convertToBlob({ type: MIME[fmt], quality: 0.92 });
}

export default function GifFrameExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [d, setD] = useState<Decoded | null>(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [s, setS] = useState<S>({ out: 'frames', fmt: 'png', cols: 8 });
  const runner = useRunner();
  useResetOn(runner, [s, sel]);
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));

  const open = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setErr('');
    setD((old) => {
      if (old) closeDecoded(old);
      return null;
    });
    setFile(f);
    decodeImage(f, { animation: true })
      .then((dec) => {
        if (dec.frames.length < 2) {
          closeDecoded(dec);
          setFile(null);
          setErr('This picture has only one frame, so there is nothing to take apart.');
          return;
        }
        setD(dec);
        setSel(new Set(dec.frames.map((_, i) => i)));
      })
      .catch(() => {
        setFile(null);
        setErr('This file could not be read as an animation.');
      });
  };
  useEffect(() => {
    takeHandoff().then((f) => f.length && open(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!file || !d) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        {file ? <p role="status" className="m-0 text-sm text-ink2">Opening {file.name}…</p> : <Dropzone variant="hero" title="Drop an animated GIF to take apart" hint="Also animated WebP and PNG." accept="image/gif,image/webp,image/png,image/apng" multiple={false} onFiles={open} />}
        {err && <p role="alert" className="m-0 text-sm font-medium text-danger">{err}</p>}
      </div>
    );
  }

  const frames = d.frames;
  const total = frames.reduce((n, f) => n + f.delay, 0);
  const chosen = frames.map((f, i) => ({ f, i })).filter(({ i }) => sel.has(i));
  const toggle = (i: number) => setSel((prev) => {
    const n = new Set(prev);
    if (n.has(i)) n.delete(i);
    else n.add(i);
    return n;
  });

  const go = () => {
    if (!chosen.length) {
      runner.setError('Pick at least one frame.');
      return;
    }
    runner.run(async (progress) => {
      const base = baseName(file.name);
      if (s.out === 'sheet') {
        const cols = Math.min(s.cols, chosen.length);
        const rows = Math.ceil(chosen.length / cols);
        const c = new OffscreenCanvas(d.width * cols, d.height * rows);
        const g = c.getContext('2d')!;
        chosen.forEach(({ f }, k) => g.drawImage(f.bitmap, (k % cols) * d.width, Math.floor(k / cols) * d.height));
        return { name: `${base} sprite sheet.${s.fmt}`, blob: await encode(c, s.fmt) };
      }
      const out = [];
      for (const [k, { f, i }] of chosen.entries()) {
        const c = new OffscreenCanvas(d.width, d.height);
        c.getContext('2d')!.drawImage(f.bitmap, 0, 0);
        out.push({ name: `${base} frame ${String(i + 1).padStart(3, '0')}.${s.fmt}`, blob: await encode(c, s.fmt) });
        progress(`Frame ${k + 1} of ${chosen.length}`);
      }
      if (out.length === 1) return out[0];
      return { name: `${base} frames.zip`, blob: await zipFiles(out) };
    }, { title: () => (s.out === 'sheet' ? 'Sprite sheet saved' : chosen.length > 1 ? `${chosen.length} frames saved as a ZIP` : 'Frame saved') });
  };

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this animation instead"
      mainLabel="Frames"
      actions={<PrimaryButton label={s.out === 'sheet' ? 'Save sprite sheet' : `Save ${chosen.length} frame${chosen.length === 1 ? '' : 's'}`} busy={!!runner.busy} onClick={go} />}
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Save as" name="out" value={s.out} onChange={(out) => set({ out })} options={[{ value: 'frames', label: 'Separate pictures' }, { value: 'sheet', label: 'One sprite sheet' }]} />
          {s.out === 'sheet' && <Segmented label="Frames per row" name="cols" columns={4} value={s.cols} onChange={(cols) => set({ cols })} options={[4, 6, 8, 10, 12, 16, 24, 999].map((x) => ({ value: x, label: x === 999 ? 'One row' : String(x) }))} />}
          <Segmented label="Picture type" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }, { value: 'jpg', label: 'JPG' }]} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setSel(new Set(frames.map((_, i) => i)))}>Select all</button>
            <button type="button" className="btn btn-ghost" onClick={() => setSel(new Set())}>None</button>
            <button type="button" className="btn btn-ghost" onClick={() => setSel(new Set(frames.map((_, i) => i).filter((i) => i % 2 === 0)))}>Every other</button>
          </div>
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong className="block truncate text-ink">{file.name}</strong>
          {frames.length} frames · {d.width}×{d.height} · {(total / 1000).toFixed(2)} s · {formatBytes(file.size)}
        </p>
        <span className="text-[13px] text-ink2">{sel.size} selected</span>
      </div>
      <ul className="m-0 grid list-none gap-2.5 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))' }} aria-label="Frames">
        {frames.map((f, i) => (
          <li key={i}>
            <button type="button" aria-pressed={sel.has(i)} aria-label={`Frame ${i + 1}`} onClick={() => toggle(i)} className={`flex w-full flex-col gap-1 rounded-xl border p-1.5 text-left ${sel.has(i) ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface opacity-60'}`}>
              <span className="flex aspect-square items-center justify-center rounded-lg bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:12px_12px]"><Thumb bmp={f.bitmap} /></span>
              <span className="flex justify-between text-[11px] text-muted"><span className="font-semibold text-ink">{i + 1}</span>{f.delay} ms</span>
            </button>
          </li>
        ))}
      </ul>
    </ToolLayout>
  );
}
