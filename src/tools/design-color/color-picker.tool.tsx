import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { clamp, contrast, css, format, fromHsl, fromOklch, inGamut, inP3, nearestName, rd, scale, textOn, toHex, toHsl, toOklch, tryParse, type Format, type Rgb } from '../../lib/design/color.ts';
import { CopyRows } from '../dev-net/common.tsx';
import { ColorIn, ColorSlider, Swatch, trackOf } from './common.tsx';

type Adjust = 'oklch' | 'hsl';
const FALLBACK: Rgb = { r: 0.23, g: 0.51, b: 0.96, a: 1 };

const ROWS: [string, Format, string][] = [
  ['HEX', 'hex', 'hex'],
  ['RGB', 'rgb', 'rgb'],
  ['HSL', 'hsl', 'hsl'],
  ['HWB', 'hwb', 'hwb'],
  ['OKLCH', 'oklch', 'oklch'],
  ['OKLab', 'oklab', 'oklab'],
  ['Lab', 'lab', 'lab'],
  ['LCH', 'lch', 'lch'],
  ['Display P3', 'p3', 'p3'],
  ['CMYK', 'cmyk', 'cmyk'],
];

function grade(r: number): string {
  return r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'Fails';
}

/** Click anywhere on a picture to take its colour. */
function ImagePick({ url, onPick, onClose }: { url: string; onPick: (hex: string) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<Rgb | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const c = canvas.current!;
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
    };
    img.src = url;
  }, [url]);
  const at = (e: React.MouseEvent<HTMLCanvasElement>): Rgb => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const x = Math.min(c.width - 1, Math.floor(((e.clientX - r.left) / r.width) * c.width));
    const y = Math.min(c.height - 1, Math.floor(((e.clientY - r.top) / r.height) * c.height));
    const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, 1, 1).data;
    return { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: 1 };
  };
  return (
    <section className="card flex flex-col gap-2 p-3" data-image>
      <div className="flex items-center gap-2 text-[13px] text-ink2">
        <span>Click the picture to take a colour</span>
        {hover && <span className="h-5 w-8 rounded border border-line" style={{ background: css(hover) }} data-hover={toHex(hover)} />}
        {hover && <span className="font-mono">{toHex(hover)}</span>}
        <button type="button" className="icon-quiet ml-auto h-7 w-auto px-2 text-xs font-medium" onClick={onClose}>
          Close picture
        </button>
      </div>
      <canvas ref={canvas} className="max-h-[300px] w-auto max-w-full cursor-crosshair self-start rounded-md" onMouseMove={(e) => setHover(at(e))} onMouseLeave={() => setHover(null)} onClick={(e) => onPick(toHex(at(e)))} />
    </section>
  );
}

export default function ColorPicker() {
  const [s, set, reset] = useSaved('design-picker', { text: '#3b82f6', adjust: 'oklch' as Adjust, comma: false, upper: false, recent: [] as string[] });
  const [img, setImg] = useState('');
  const c = tryParse(s.text) ?? FALLBACK;
  const hex = toHex(c, s.upper);
  const fileRef = useRef<HTMLInputElement>(null);

  // remember a colour once it has stayed put for a moment
  useEffect(() => {
    const t = setTimeout(() => {
      const h = toHex(c);
      if (s.recent[0] !== h) set({ recent: [h, ...s.recent.filter((x) => x !== h)].slice(0, 12) });
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hex]);

  const openImage = (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'));
    if (!f) return;
    if (img) URL.revokeObjectURL(img);
    setImg(URL.createObjectURL(f));
  };

  const [L, C, H0] = toOklch(c);
  const H = Number.isNaN(H0) ? 0 : H0;
  const [h0, S, Lh] = toHsl(clamp(c));
  const hh = Number.isNaN(h0) ? 0 : h0;
  const setOk = (l: number, ch: number, h: number, a = c.a) => set({ text: format(fromOklch([l, ch, h], a), 'oklch') });
  const setHsl = (h: number, sat: number, l: number, a = c.a) => set({ text: format(fromHsl([h, sat, l], a), 'hsl') });
  const pct = (v: number) => `${rd(v, 1)}%`;
  const name = nearestName(c);
  const gamut = inGamut(c) ? 'Fits every screen (sRGB)' : inP3(c) ? 'Wide colour: shows fully only on Display P3 screens' : 'Beyond what screens can show: shown as the nearest colour';
  const opaque = { ...c, a: 1 };
  const onW = contrast(opaque, { r: 1, g: 1, b: 1, a: 1 });
  const onB = contrast(opaque, { r: 0, g: 0, b: 0, a: 1 });

  return (
    <ToolLayout
      mainLabel="Colour"
      onFiles={openImage}
      overlayText="Drop a picture to pick from it"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Pick from a picture
          </button>
          <CopyBtn primary label="Copy hex" text={() => hex} />
        </>
      }
      panel={
        <>
          <Segmented label="Sliders" name="cp-adjust" value={s.adjust} options={[{ value: 'oklch', label: 'OKLCH' }, { value: 'hsl', label: 'HSL' }]} onChange={(adjust) => set({ adjust })} />
          <Check label="Commas in rgb() and hsl()" checked={s.comma} onChange={(comma) => set({ comma })} />
          <Check label="Capital letters in hex" checked={s.upper} onChange={(upper) => set({ upper })} />
          {s.recent.length > 0 && (
            <div className="flex flex-col gap-1.5" data-recent>
              <span className="text-[13px] font-medium text-ink2">Recent</span>
              <div className="grid grid-cols-6 gap-1.5">
                {s.recent.map((h) => (
                  <button key={h} type="button" className="h-8 rounded-md border border-line" style={{ background: h }} title={h} aria-label={h} onClick={() => set({ text: h })} />
                ))}
              </div>
            </div>
          )}
        </>
      }
    >
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => openImage([...(e.target.files ?? [])])} />
      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-3">
        <section className="card grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="checker relative min-h-[150px] overflow-hidden rounded-xl border border-line" data-big>
            <div className="absolute inset-0 flex flex-col justify-end p-3" style={{ background: css(c), color: textOn(opaque) }}>
              <span className="h-display text-[26px] leading-tight font-semibold" data-hex>
                {hex}
              </span>
              <span className="text-[13px] opacity-90" data-name>
                {name.exact ? name.name : `Close to ${name.name}`}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <ColorIn label="Colour" value={s.text} onChange={(text) => set({ text })} />
            {s.adjust === 'oklch' ? (
              <>
                <ColorSlider label="Lightness" value={rd(L * 100, 1)} min={0} max={100} step={0.1} format={pct} onChange={(v) => setOk(v / 100, C, H)} track={trackOf((t) => fromOklch([t, C, H]))} />
                <ColorSlider label="Chroma" value={rd(C, 3)} min={0} max={0.37} step={0.001} onChange={(v) => setOk(L, v, H)} track={trackOf((t) => fromOklch([L, t * 0.37, H]))} />
                <ColorSlider label="Hue" value={rd(H, 1)} min={0} max={360} step={0.5} format={(v) => `${v}°`} onChange={(v) => setOk(L, C, v)} track={trackOf((t) => fromOklch([L, C, t * 360]), 18)} />
              </>
            ) : (
              <>
                <ColorSlider label="Hue" value={rd(hh, 1)} min={0} max={360} step={1} format={(v) => `${v}°`} onChange={(v) => setHsl(v, S, Lh)} track={trackOf((t) => fromHsl([t * 360, S, Lh]), 18)} />
                <ColorSlider label="Saturation" value={rd(S, 1)} min={0} max={100} step={1} format={pct} onChange={(v) => setHsl(hh, v, Lh)} track={trackOf((t) => fromHsl([hh, t * 100, Lh]))} />
                <ColorSlider label="Lightness" value={rd(Lh, 1)} min={0} max={100} step={1} format={pct} onChange={(v) => setHsl(hh, S, v)} track={trackOf((t) => fromHsl([hh, S, t * 100]))} />
              </>
            )}
            <ColorSlider label="Opacity" alpha value={rd(c.a * 100, 0)} min={0} max={100} step={1} format={(v) => `${v}%`} onChange={(v) => (s.adjust === 'oklch' ? setOk(L, C, H, v / 100) : setHsl(hh, S, Lh, v / 100))} track={trackOf((t) => ({ ...opaque, a: t }), 2)} />
          </div>
        </section>
        {img && <ImagePick url={img} onPick={(h) => set({ text: h })} onClose={() => setImg('')} />}
        <p className="m-0 px-1 text-[13px] text-ink2" data-gamut>
          {gamut}
        </p>
        <CopyRows rows={ROWS.map(([k, f, id]) => [k, format(c, f, { comma: s.comma, upper: s.upper }), id])} />
        <section className="card p-3" data-shades>
          <h2 className="m-0 mb-2 text-[13px] font-semibold">Lighter and darker</h2>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
            {scale(opaque).map((x) => (
              <Swatch key={x.step} color={x.color} label={x.step} sub={toHex(x.color).slice(1)} selected={x.isBase} className="h-14" onClick={() => set({ text: toHex(x.color, s.upper) })} />
            ))}
          </div>
        </section>
        <section className="card grid grid-cols-2 overflow-hidden" data-contrast>
          {[
            ['On white', onW, '#ffffff'],
            ['On black', onB, '#000000'],
          ].map(([k, r, bg]) => (
            <div key={k as string} className="flex items-center gap-3 p-3" style={{ background: bg as string }} data-on={k}>
              <span className="text-[22px] font-semibold" style={{ color: css(opaque) }}>
                Aa
              </span>
              <span className="flex flex-col text-[13px]" style={{ color: bg === '#ffffff' ? '#3f3f46' : '#d4d4d8' }}>
                <span className="font-semibold tabular-nums">{`${rd(r as number, 2)}:1`}</span>
                <span>{`${k} · ${grade(r as number)}`}</span>
              </span>
            </div>
          ))}
        </section>
      </div>
    </ToolLayout>
  );
}
