import { useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { useImages, type ImageItem } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, sameFormat } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { stripJpeg, stripPng, stripWebp, type Stripped } from './meta.ts';

async function strip(it: ImageItem, keepIcc: boolean): Promise<{ out: Stripped; ext: string }> {
  const bytes = new Uint8Array(await it.file.arrayBuffer());
  if (it.format === 'jpg') return { out: stripJpeg(bytes, keepIcc), ext: /\.jpeg$/i.test(it.file.name) ? 'jpeg' : 'jpg' };
  if (it.format === 'png') return { out: stripPng(bytes, keepIcc), ext: 'png' };
  if (it.format === 'webp') return { out: stripWebp(bytes, keepIcc), ext: 'webp' };
  // Other formats: draw the picture again, which leaves every detail behind.
  const d = await decodeImage(it.file);
  try {
    const b = d.frames[0].bitmap;
    const c = new OffscreenCanvas(b.width, b.height);
    c.getContext('2d')!.drawImage(b, 0, 0);
    const fmt = sameFormat(it.format);
    const blob = await encodeCanvas(c, fmt, { quality: 95 });
    return { out: { bytes: new Uint8Array(await blob.arrayBuffer()), removed: ['All details (picture saved again)'], lossless: false }, ext: fmt };
  } finally {
    closeDecoded(d);
  }
}

export default function RemoveMetadata() {
  const imgs = useImages();
  const runner = useRunner();
  const [keepIcc, setKeepIcc] = useState(true);
  const [found, setFound] = useState<Record<string, { gps: boolean; count: number }>>({});
  const [done, setDone] = useState<Record<string, { removed: string[]; size: number; lossless: boolean }>>({});
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);
  useResetOn(runner, [keepIcc, imgs.items.length]);
  useEffect(() => setDone({}), [keepIcc]);

  // Look at what each file holds, to show before removing.
  useEffect(() => {
    (async () => {
      const exifr = (await import('exifr')).default;
      for (const it of imgs.items) {
        if (it.state !== 'ready' || found[it.id]) continue;
        let gps = false;
        let count = 0;
        try {
          const all = await exifr.parse(it.file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false } as never);
          count = all ? Object.keys(all).length : 0;
          gps = !!(all && (all.latitude !== undefined || all.GPSLatitude !== undefined));
        } catch {
          /* no metadata readable */
        }
        setFound((f) => ({ ...f, [it.id]: { gps, count } }));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgs.items]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop photos to remove hidden details" hint="Location, camera, dates and comments are taken out. JPG, PNG and WebP keep their exact pixels." accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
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
          progress(`Cleaning ${k + 1} of ${list.length}: ${it.file.name}`);
          const { out, ext } = await strip(it, keepIcc);
          const removed = [...out.removed];
          if (found[it.id]?.gps && !removed.some((r) => r.startsWith('GPS'))) removed.unshift('GPS location');
          files.push({ name: `${baseName(it.file.name)}.${ext}`, blob: new Blob([out.bytes as BlobPart], { type: it.file.type || 'application/octet-stream' }) });
          setDone((d) => ({ ...d, [it.id]: { removed, size: out.bytes.length, lossless: out.lossless } }));
        }
        return files;
      },
      { zipName: 'cleaned images.zip', title: (f) => (f.length > 1 ? `${f.length} images cleaned · saved as a ZIP` : 'Image cleaned') },
    );
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to add images"
      mainLabel="Images"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label="Remove details" busy={!!runner.busy} onClick={go} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Check label="Keep the colour profile" checked={keepIcc} onChange={setKeepIcc} />
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2"><strong className="text-ink">{imgs.items.length} image{imgs.items.length === 1 ? '' : 's'}</strong></p>
        <button type="button" className="btn btn-ghost" onClick={() => { imgs.clear(); setDone({}); runner.reset(); }}>Remove all</button>
      </div>
      <ul className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
        {imgs.items.map((it) => {
          const f = found[it.id];
          const d = done[it.id];
          return (
            <li key={it.id} data-item={it.file.name} className="flex items-center gap-3 px-3 py-2">
              <span className="flex h-11 w-11 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">
                {it.thumb ? <img src={it.thumb} alt="" className="max-h-full max-w-full" /> : <Icon d={icons.file} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span data-name className="truncate text-sm font-medium">{it.file.name}</span>
                <span className="text-xs text-muted">
                  {it.state === 'error' ? <span className="text-danger">{it.error}</span> : `${IN_LABEL[it.format]} · ${formatBytes(it.file.size)}`}
                  {f && !d && (f.count ? ` · ${f.count} details found` : ' · no details found')}
                  {f?.gps && !d && <span className="font-semibold text-danger"> · has location</span>}
                </span>
                {d && (
                  <span className="text-xs text-accent-strong" data-removed>
                    {d.removed.length ? `Removed: ${d.removed.join(', ')}` : 'Nothing to remove'} · {formatBytes(d.size)}{d.lossless ? ' · pixels untouched' : ''}
                  </span>
                )}
              </span>
              <button type="button" className="icon-quiet" aria-label={`Remove ${it.file.name}`} onClick={() => imgs.remove(it.id)}><Icon d={icons.trash} /></button>
            </li>
          );
        })}
      </ul>
    </ToolLayout>
  );
}
