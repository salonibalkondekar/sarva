import { useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { formatBytes } from '../../lib/format.ts';
import FaviconWorkspace from './FaviconWorkspace.tsx';
import type { IconOpts } from './icons.ts';

export default function FaviconGenerator() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [opts, setOpts] = useState<IconOpts>({ fit: 'fit', padding: 0, bg: null, shape: 'square' });

  useEffect(() => {
    if (!item || item.state !== 'ready') return;
    let live = true;
    decodeImage(item.file).then((d) => (live ? setBitmap(d.frames[0].bitmap) : closeDecoded(d)));
    return () => {
      live = false;
    };
  }, [item]);

  if (!item || item.state === 'error' || !bitmap) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop an image to make a favicon" hint="A square logo works best. You get .ico, PNG sizes, the Apple icon and a web manifest." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }

  return (
    <FaviconWorkspace
      art={bitmap}
      opts={opts}
      setOpts={setOpts}
      showFit
      onFiles={imgs.add}
      zipName="favicon.zip"
      header={
        <div className="flex flex-wrap items-center gap-3">
          <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
            <strong data-name className="block truncate text-ink">{item.file.name}</strong>
            {IN_LABEL[item.format]} · {item.width}×{item.height} · {formatBytes(item.file.size)}
            {item.width !== item.height && ' · not square'}
          </p>
          <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
        </div>
      }
    />
  );
}
