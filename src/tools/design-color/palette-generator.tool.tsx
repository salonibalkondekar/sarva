import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, PickGrid, ResetBtn, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { harmony, HARMONIES, nearestName, scale, textOn, toHex, tryParse, type Harmony, type Rgb } from '../../lib/design/color.ts';
import { extract } from '../../lib/design/extract.ts';
import { exportPalette, EXPORTS, randomColors, type ExportFormat } from '../../lib/design/palette.ts';
import { canvasBlob, ColorIn, HexCopy } from './common.tsx';

type Mode = 'harmony' | 'scale' | 'random' | 'picture';
interface Item {
  key: string | number;
  color: Rgb;
  share?: number;
  locked?: boolean;
}

const lockIcon = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z';
const openIcon = 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z';

async function png(items: Item[]): Promise<Blob> {
  const w = 180;
  const c = document.createElement('canvas');
  c.width = w * items.length;
  c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  items.forEach((it, i) => {
    g.fillStyle = toHex(it.color);
    g.fillRect(i * w, 0, w, 220);
    g.fillStyle = '#18181b';
    g.font = '600 20px ui-monospace, Menlo, monospace';
    g.fillText(toHex(it.color).toUpperCase(), i * w + 14, 254);
    g.fillStyle = '#71717a';
    g.font = '15px system-ui, sans-serif';
    g.fillText(String(typeof it.key === 'number' && it.share === undefined ? nearestName(it.color).name : it.share !== undefined ? `${Math.round(it.share * 100)}%` : it.key), i * w + 14, 280);
  });
  return canvasBlob(c);
}

export default function PaletteGenerator() {
  const [s, set, reset] = useSaved('design-palette', {
    mode: 'harmony' as Mode,
    base: '#2a7de1',
    harmony: 'analogous' as Harmony,
    wheel: 'oklch' as 'oklch' | 'hsl',
    count: 5,
    seed: 7,
    locks: [] as (string | null)[],
    k: 6,
    name: 'brand',
    format: 'css' as ExportFormat,
  });
  const [pixels, setPixels] = useState<{ url: string; data: Uint8ClampedArray } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = tryParse(s.base) ?? { r: 0.16, g: 0.49, b: 0.88, a: 1 };

  const items: Item[] = useMemo(() => {
    if (s.mode === 'harmony') return harmony({ ...base, a: 1 }, s.harmony, s.wheel).map((color, i) => ({ key: i + 1, color }));
    if (s.mode === 'scale') return scale({ ...base, a: 1 }).map((x) => ({ key: x.step, color: x.color }));
    if (s.mode === 'random') {
      const fresh = randomColors(s.seed, s.count);
      return fresh.map((c, i) => {
        const l = s.locks[i];
        return { key: i + 1, color: l ? tryParse(l)! : c, locked: !!l };
      });
    }
    return pixels ? extract(pixels.data, s.k).map((f, i) => ({ key: i + 1, color: f.color, share: f.share })) : [];
  }, [s.mode, s.base, s.harmony, s.wheel, s.seed, s.count, s.locks, s.k, pixels]); // eslint-disable-line react-hooks/exhaustive-deps

  const shuffle = () => set({ seed: Math.floor(Math.random() * 1e9) });
  // Space makes a new random palette, as long as no field is being typed in
  useEffect(() => {
    if (s.mode !== 'random') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || (e.target as Element)?.closest?.('input, textarea, button, select, [contenteditable]')) return;
      e.preventDefault();
      shuffle();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const openImage = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'));
    if (!f) return;
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    if (pixels) URL.revokeObjectURL(pixels.url);
    setPixels({ url: URL.createObjectURL(f), data: c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data });
    set({ mode: 'picture' });
  };

  const lock = (i: number) => {
    const locks = Array.from({ length: s.count }, (_, j) => s.locks[j] ?? null);
    locks[i] = locks[i] ? null : toHex(items[i].color);
    set({ locks });
  };
  const code = exportPalette(items, s.format, s.name);

  return (
    <ToolLayout
      mainLabel="Palette"
      onFiles={openImage}
      overlayText="Drop a picture to take its colours"
      actions={
        <>
          <ResetBtn
            onClick={() => {
              reset();
              setPixels(null);
            }}
          />
          {s.mode === 'random' && (
            <button type="button" className="btn" onClick={shuffle}>
              New palette
            </button>
          )}
          <button type="button" className="btn" disabled={!items.length} onClick={async () => downloadBlob(await png(items), `${s.name || 'palette'}.png`)}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            Save PNG
          </button>
          <CopyBtn primary label="Copy code" text={() => code} />
        </>
      }
      panel={
        <>
          <Segmented label="Make it from" name="pg-mode" value={s.mode} columns={2} options={[{ value: 'harmony', label: 'A colour' }, { value: 'scale', label: 'Shades 50–950' }, { value: 'random', label: 'Random' }, { value: 'picture', label: 'A picture' }]} onChange={(mode) => set({ mode })} />
          {s.mode === 'harmony' && (
            <>
              <PickGrid label="Colour scheme" value={s.harmony} options={HARMONIES} onChange={(harmony) => set({ harmony })} />
              <Segmented label="Colour wheel" name="pg-wheel" value={s.wheel} options={[{ value: 'oklch', label: 'Even (OKLCH)' }, { value: 'hsl', label: 'Classic (HSL)' }]} onChange={(wheel) => set({ wheel })} />
            </>
          )}
          {s.mode === 'random' && <Slider label="Colours" value={s.count} min={3} max={8} onChange={(count) => set({ count, locks: s.locks.slice(0, count) })} />}
          {s.mode === 'picture' && <Slider label="Colours" value={s.k} min={2} max={10} onChange={(k) => set({ k })} />}
          <TextIn label="Name in code" value={s.name} onChange={(name) => set({ name })} placeholder="brand" />
        </>
      }
    >
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => openImage([...(e.target.files ?? [])])} />
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3">
        {(s.mode === 'harmony' || s.mode === 'scale') && (
          <section className="card p-3.5">
            <ColorIn label="Starting colour" value={s.base} onChange={(base) => set({ base })} />
          </section>
        )}
        {s.mode === 'picture' && (
          <section className="card flex items-center gap-3 p-3" data-picture>
            {pixels ? <img src={pixels.url} alt="" className="h-16 w-auto max-w-[160px] rounded-md object-cover" /> : <span className="text-[14px] text-ink2">Drop a picture here, or</span>}
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              {pixels ? 'Use another picture' : 'Open a picture'}
            </button>
          </section>
        )}
        {items.length > 0 && (
          <section className="card flex overflow-hidden" data-strip>
            {items.map((it, i) => {
              const hex = toHex(it.color);
              const ink = textOn(it.color);
              return (
                <div key={i} className="flex min-w-0 flex-1 flex-col justify-end gap-0.5 px-2.5 pt-24 pb-2.5" style={{ background: hex, color: ink }} data-swatch={i}>
                  {s.mode === 'random' && (
                    <button type="button" className="mb-auto self-start rounded-md p-1 opacity-80 hover:opacity-100" style={{ color: ink }} aria-pressed={it.locked} aria-label={it.locked ? `Unlock ${hex}` : `Keep ${hex}`} title={it.locked ? 'Kept: click to let it change' : 'Keep this colour'} onClick={() => lock(i)}>
                      <Icon d={it.locked ? lockIcon : openIcon} size={16} />
                    </button>
                  )}
                  <span className="text-[11px] font-medium opacity-80">{s.mode === 'scale' ? it.key : it.share !== undefined ? `${Math.round(it.share * 100)}%` : nearestName(it.color).name}</span>
                  <HexCopy text={hex} label={hex.toUpperCase()} />
                </div>
              );
            })}
          </section>
        )}
        {items.length > 0 && (
          <section className="card overflow-hidden" data-code>
            <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
              <div className="w-[320px] max-w-full">
                <Segmented label="Code" name="pg-format" hideLabel value={s.format} options={EXPORTS} onChange={(format) => set({ format })} />
              </div>
            </div>
            <pre className="m-0 max-h-[260px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-ink" data-out>
              {code}
            </pre>
          </section>
        )}
      </div>
    </ToolLayout>
  );
}
