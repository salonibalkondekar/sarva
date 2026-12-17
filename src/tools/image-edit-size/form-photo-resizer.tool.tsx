import { useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check, NumberField, SelectField, Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import CropBox, { clampRect, startRect } from './CropBox.tsx';
import { cleanSignature, scaleHQ, type Rect } from './ops.ts';
import { encodeToTarget } from './squeeze.ts';
import { padJpeg, setJpegDpi } from './jpeg.ts';

type Kind = 'photo' | 'sign';
interface Spec {
  w: number;
  h: number;
  unit: 'px' | 'cm';
  dpi: number;
  minKb: number;
  maxKb: number;
}

// Typical published requirements. Forms change them, so every value stays editable.
const PRESETS: { value: string; label: string; photo: Spec; sign: Spec }[] = [
  { value: 'ssc', label: 'SSC (CGL, CHSL, MTS…)', photo: { w: 3.5, h: 4.5, unit: 'cm', dpi: 200, minKb: 20, maxKb: 50 }, sign: { w: 6, h: 2, unit: 'cm', dpi: 200, minKb: 10, maxKb: 20 } },
  { value: 'upsc', label: 'UPSC', photo: { w: 600, h: 600, unit: 'px', dpi: 200, minKb: 20, maxKb: 300 }, sign: { w: 600, h: 400, unit: 'px', dpi: 200, minKb: 20, maxKb: 100 } },
  { value: 'ibps', label: 'IBPS / SBI (bank exams)', photo: { w: 200, h: 230, unit: 'px', dpi: 200, minKb: 20, maxKb: 50 }, sign: { w: 140, h: 60, unit: 'px', dpi: 200, minKb: 10, maxKb: 20 } },
  { value: 'nta', label: 'NEET / JEE (NTA)', photo: { w: 3.5, h: 4.5, unit: 'cm', dpi: 200, minKb: 10, maxKb: 200 }, sign: { w: 3.5, h: 1.5, unit: 'cm', dpi: 200, minKb: 4, maxKb: 30 } },
  { value: 'rrb', label: 'Railways (RRB)', photo: { w: 320, h: 240, unit: 'px', dpi: 200, minKb: 20, maxKb: 50 }, sign: { w: 140, h: 60, unit: 'px', dpi: 200, minKb: 10, maxKb: 40 } },
  { value: 'pan', label: 'PAN card (NSDL)', photo: { w: 2.5, h: 3.5, unit: 'cm', dpi: 200, minKb: 4, maxKb: 50 }, sign: { w: 4.5, h: 2, unit: 'cm', dpi: 200, minKb: 4, maxKb: 50 } },
  { value: 'passport', label: 'Passport photo (35×45 mm)', photo: { w: 3.5, h: 4.5, unit: 'cm', dpi: 300, minKb: 10, maxKb: 300 }, sign: { w: 4.5, h: 1.5, unit: 'cm', dpi: 300, minKb: 10, maxKb: 300 } },
  { value: 'custom', label: 'My own sizes', photo: { w: 300, h: 400, unit: 'px', dpi: 200, minKb: 10, maxKb: 100 }, sign: { w: 300, h: 100, unit: 'px', dpi: 200, minKb: 5, maxKb: 50 } },
];

const px = (v: number, s: Spec) => Math.max(8, Math.round(s.unit === 'cm' ? (v / 2.54) * s.dpi : v));

export default function FormPhotoResizer() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop your photo or signature" hint="Resized to the exact size and KB your exam or government form asks for." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }
  if (item.state === 'reading') return <p role="status" className="p-6 text-sm text-ink2">Opening {item.file.name}…</p>;
  return <Workspace key={item.id} file={item.file} format={IN_LABEL[item.format]} dims={`${item.width}×${item.height}`} thumb={item.thumb} replace={imgs.add} clear={imgs.clear} />;
}

function Workspace({ file, format, dims, thumb, replace, clear }: { file: File; format: string; dims: string; thumb: string; replace: (f: File[]) => void; clear: () => void }) {
  const [preset, setPreset] = useState('ssc');
  const [kind, setKind] = useState<Kind>('photo');
  const [spec, setSpec] = useState<Spec>(PRESETS[0].photo);
  const [clean, setClean] = useState(true);
  const [strength, setStrength] = useState(40);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [preview, setPreview] = useState('');
  const runner = useRunner();
  useResetOn(runner, [spec, kind, rect, clean, strength]);

  useEffect(() => {
    let live = true;
    decodeImage(file).then((d) => {
      if (!live) return closeDecoded(d);
      setBitmap(d.frames[0].bitmap);
    });
    return () => {
      live = false;
    };
  }, [file]);

  const W = px(spec.w, spec);
  const H = px(spec.h, spec);
  const ratio = W / H;
  useEffect(() => {
    if (bitmap) setRect(startRect(bitmap.width, bitmap.height, ratio));
  }, [bitmap, ratio]);

  const pick = (p: string, k: Kind) => {
    setPreset(p);
    setKind(k);
    const found = PRESETS.find((x) => x.value === p)!;
    setSpec(k === 'photo' ? found.photo : found.sign);
  };

  function draw(): OffscreenCanvas | null {
    if (!bitmap || !rect) return null;
    const c = makeCanvas(rect.w, rect.h);
    const g = ctx2d(c);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
    let out = scaleHQ(c, W, H);
    if (kind === 'sign' && clean) out = cleanSignature(out, strength);
    return out;
  }

  useEffect(() => {
    const t = setTimeout(async () => {
      const c = draw();
      if (!c) return;
      const b = await c.convertToBlob({ type: 'image/png' });
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(b);
      });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bitmap, rect, W, H, kind, clean, strength]);

  const save = () => {
    if (spec.minKb > spec.maxKb) {
      runner.setError('The smallest size must be less than the largest.');
      return;
    }
    let note = '';
    runner.run(
      async (progress) => {
        const c = draw()!;
        const r = await encodeToTarget(c, 'jpg', spec.maxKb * 1024, { allowShrink: false, progress });
        if (!r.ok) throw new Error(`At ${W}×${H} px this picture cannot get under ${spec.maxKb} KB. Try a larger maximum, or smaller dimensions.`);
        let bytes = setJpegDpi(new Uint8Array(await r.blob.arrayBuffer()), spec.dpi);
        const padded = bytes.length < spec.minKb * 1024;
        if (padded) bytes = padJpeg(bytes, spec.minKb * 1024 + 256);
        note = `${W}×${H} px · ${spec.dpi} DPI · ${formatBytes(bytes.length)} (needs ${spec.minKb}–${spec.maxKb} KB)${padded ? ' · padded up to the minimum' : ''}`;
        return { name: `${baseName(file.name)} (${kind === 'photo' ? 'photo' : 'signature'} ${W}x${H}).jpg`, blob: new Blob([bytes as BlobPart], { type: 'image/jpeg' }) };
      },
      { title: () => 'JPG saved', note: () => note },
    );
  };

  const field = (k: keyof Spec) => (v: number) => setSpec((s) => ({ ...s, [k]: v }));

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to use this picture instead"
      mainLabel="Picture"
      actions={<PrimaryButton label="Save JPG" busy={!!runner.busy} onClick={save} />}
      panelTitle="Form rules"
      wide
      panel={
        <>
          <SelectField label="Form" value={preset} onChange={(p) => pick(p, kind)} options={PRESETS.map(({ value, label }) => ({ value, label }))} />
          <Segmented label="This is a" name="kind" value={kind} onChange={(k) => pick(preset, k)} options={[{ value: 'photo', label: 'Photo' }, { value: 'sign', label: 'Signature' }]} />
          <p className="m-0 text-xs text-muted">Typical values. Check your form's notice; you can change any of them.</p>
          <Segmented label="Size in" name="unit" value={spec.unit} onChange={(unit) => setSpec((s) => ({ ...s, unit, w: unit === 'cm' ? +((s.w / s.dpi) * 2.54).toFixed(2) : px(s.w, s), h: unit === 'cm' ? +((s.h / s.dpi) * 2.54).toFixed(2) : px(s.h, s) }))} options={[{ value: 'px', label: 'Pixels' }, { value: 'cm', label: 'Centimetres' }]} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Width" unit={spec.unit} value={spec.w} min={spec.unit === 'cm' ? 0.5 : 16} step={spec.unit === 'cm' ? 0.1 : 1} onChange={field('w')} />
            <NumberField label="Height" unit={spec.unit} value={spec.h} min={spec.unit === 'cm' ? 0.5 : 16} step={spec.unit === 'cm' ? 0.1 : 1} onChange={field('h')} />
            <NumberField label="Min size" unit="KB" value={spec.minKb} min={0} onChange={field('minKb')} />
            <NumberField label="Max size" unit="KB" value={spec.maxKb} min={2} onChange={field('maxKb')} />
          </div>
          <NumberField label="DPI" value={spec.dpi} min={50} max={1200} onChange={field('dpi')} hint={spec.unit === 'cm' ? `= ${W}×${H} pixels` : 'Written into the file; some forms check it.'} />
          {kind === 'sign' && (
            <>
              <Check label="Clean up signature" hint="Whiter paper, darker ink." checked={clean} onChange={setClean} />
              {clean && <Slider label="Strength" value={strength} min={0} max={100} onChange={setStrength} />}
            </>
          )}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">{thumb && <img src={thumb} alt="" className="max-h-full max-w-full" />}</span>
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{file.name}</strong>
          {format} · {dims} · {formatBytes(file.size)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change picture</button>
      </div>
      <div className="flex flex-1 flex-col gap-3 lg:flex-row">
        {bitmap && rect && <CropBox image={bitmap} rect={rect} ratio={ratio} onChange={(r) => setRect(clampRect(r, bitmap.width, bitmap.height, ratio))} />}
        <div className="flex flex-none flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface p-4 lg:w-60">
          {preview && <img data-preview src={preview} alt="Result" className="max-h-56 max-w-full border border-line bg-white" />}
          <span className="text-xs text-muted">{W}×{H} px</span>
        </div>
      </div>
    </ToolLayout>
  );
}
