import { useEffect, useRef, useState } from 'react';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField, Slider, TextField } from '../../ui/fields.tsx';
import StampPreview, { fontCss, measure } from './Preview.tsx';
import { PagesField, pageSet } from './fields.tsx';
import { drawWatermark, placeCenters, type Place, type Watermark } from './stamp.ts';
import { stampEach, stampedName } from './run.ts';

interface Img {
  name: string;
  url: string;
  bytes: Uint8Array;
  png: boolean;
  w: number;
  h: number;
}

interface S extends Watermark {
  spot: Exclude<Place, 'tile'>;
  tiled: boolean;
  range: string;
  image: Img | null;
}

const placeOf = (s: S): Place => (s.tiled ? 'tile' : s.spot);

function Overlay({ s, vw, vh }: { s: S; vw: number; vh: number }) {
  const isImg = s.kind === 'image' && s.image;
  if (!isImg && !s.text.trim()) return null;
  const w = isImg ? (vw * s.imageScale) / 100 : measure(s.text, s.size, s.bold);
  const h = isImg ? (w * s.image!.h) / s.image!.w : s.size * 0.7;
  return (
    <>
      {placeCenters(vw, vh, w, h, s.rotation, placeOf(s)).map((c, k) => (
        <div key={k} className="absolute" style={{ left: c.x, top: vh - c.y, transform: `translate(-50%, -50%) rotate(${-s.rotation}deg)`, opacity: s.opacity }}>
          {isImg ? <img src={s.image!.url} alt="" style={{ width: w, height: h, display: 'block' }} /> : <span style={{ ...fontCss(s.size, s.bold), color: s.color, display: 'block' }}>{s.text}</span>}
        </div>
      ))}
    </>
  );
}

function ImagePicker({ image, onImage }: { image: Img | null; onImage: (i: Img | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  async function pick(f: File) {
    setError('');
    const png = f.type === 'image/png' || /\.png$/i.test(f.name);
    const jpg = /jpe?g/.test(f.type) || /\.jpe?g$/i.test(f.name);
    if (!png && !jpg) return setError('Use a PNG or JPG image. PNG keeps transparent backgrounds.');
    const bytes = new Uint8Array(await f.arrayBuffer());
    const url = URL.createObjectURL(f);
    const el = new Image();
    el.onload = () => onImage({ name: f.name, url, bytes, png, w: el.naturalWidth, h: el.naturalHeight });
    el.onerror = () => setError('This image could not be read.');
    el.src = url;
  }
  return (
    <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
      Image
      <input ref={ref} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Choose watermark image" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
      <div className="flex items-center gap-2">
        {image && <img src={image.url} alt="" className="h-9 w-9 flex-none rounded border border-line object-contain" />}
        <span className="min-w-0 flex-1 truncate font-normal">{image ? image.name : 'No image chosen'}</span>
        <button type="button" className="btn btn-ghost" onClick={() => ref.current?.click()}>{image ? 'Change' : 'Choose image'}</button>
      </div>
      {error && <span className="text-xs font-normal text-danger">{error}</span>}
    </div>
  );
}

export default function WatermarkTool() {
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to add a watermark"
      dropHint="Stamp text like CONFIDENTIAL, or your logo, across the pages."
      action="Add watermark"
      initial={{ kind: 'text', text: 'CONFIDENTIAL', size: 64, color: '#d32f2f', opacity: 0.25, rotation: 45, bold: true, imageScale: 40, place: 'center', spot: 'center', tiled: false, layer: 'over', range: '', image: null }}
      panel={({ s, set, pdf }) => (
        <>
          <Segmented label="Watermark" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'text', label: 'Text' }, { value: 'image', label: 'Image' }]} />
          {s.kind === 'text' ? (
            <>
              <TextField label="Watermark text" value={s.text} onChange={(text) => set({ text })} />
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Text size" value={s.size} min={6} max={300} unit="pt" onChange={(size) => set({ size })} />
                <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
              </div>
              <Check label="Bold" checked={s.bold} onChange={(bold) => set({ bold })} />
            </>
          ) : (
            <>
              <ImagePicker image={s.image} onImage={(image) => { if (image) urls.current.push(image.url); set({ image }); }} />
              <Slider label="Width" value={s.imageScale} min={5} max={100} format={(v) => `${v}% of page`} onChange={(imageScale) => set({ imageScale })} />
            </>
          )}
          <Slider label="Opacity" value={Math.round(s.opacity * 100)} min={5} max={100} format={(v) => `${v}%`} onChange={(v) => set({ opacity: v / 100 })} />
          <Slider label="Rotation" value={s.rotation} min={-90} max={90} step={5} format={(v) => `${v}°`} onChange={(rotation) => set({ rotation })} />
          <Segmented label="Layout" name="tiled" value={s.tiled ? 'tile' : 'one'} onChange={(v) => set({ tiled: v === 'tile' })} options={[{ value: 'one', label: 'Once' }, { value: 'tile', label: 'Tiled' }]} />
          {!s.tiled && (
            <Segmented
              label="Position"
              name="spot"
              columns={3}
              value={s.spot}
              onChange={(spot) => set({ spot })}
              options={[
                { value: 'top-left', label: '↖' },
                { value: 'top-center', label: '↑' },
                { value: 'top-right', label: '↗' },
                { value: 'middle-left', label: '←' },
                { value: 'center', label: 'Centre' },
                { value: 'middle-right', label: '→' },
                { value: 'bottom-left', label: '↙' },
                { value: 'bottom-center', label: '↓' },
                { value: 'bottom-right', label: '↘' },
              ]}
            />
          )}
          <Segmented label="Layer" name="layer" value={s.layer} onChange={(layer) => set({ layer })} options={[{ value: 'over', label: 'Over the page' }, { value: 'under', label: 'Behind content' }]} />
          <PagesField value={s.range} onChange={(range) => set({ range })} total={pdf.pages} />
        </>
      )}
      main={({ pdf, s }) => {
        const set = pageSet(s.range, pdf.pages);
        return <StampPreview doc={pdf.doc} pages={pdf.pages} stamped={(i) => !!set?.has(i)} overlay={(_i, vw, vh) => <Overlay s={s} vw={vw} vh={vh} />} />;
      }}
      blocked={({ s, pdf }) => {
        if (s.kind === 'text' && !s.text.trim()) return 'Type the watermark text first.';
        if (s.kind === 'image' && !s.image) return 'Choose an image for the watermark first.';
        return pageSet(s.range, pdf.pages) ? null : 'Fix the page range first.';
      }}
      run={async ({ pdf, s }, progress) => {
        let image: Awaited<ReturnType<import('@cantoo/pdf-lib').PDFDocument['embedPng']>> | undefined;
        const wm: Watermark = { ...s, place: placeOf(s) };
        const blob = await stampEach(
          pdf,
          pageSet(s.range, pdf.pages)!,
          (page, _i, fonts) => drawWatermark(page, fonts, wm, image),
          progress,
          async (doc) => {
            if (s.kind === 'image' && s.image) image = s.image.png ? await doc.embedPng(s.image.bytes) : await doc.embedJpg(s.image.bytes);
          },
        );
        return { name: stampedName(pdf, 'watermarked'), blob };
      }}
    />
  );
}
