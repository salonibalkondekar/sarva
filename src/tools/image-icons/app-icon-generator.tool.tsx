import { useCallback, useEffect, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { Check, ColorField, Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { formatBytes } from '../../lib/format.ts';
import { drawIcon, png, type IconOpts } from './icons.ts';
import { checker, IconCanvas } from './IconView.tsx';

interface S {
  fit: 'fit' | 'fill';
  padding: number;
  bg: string;
  transparent: boolean;
  ios: boolean;
  android: boolean;
  web: boolean;
  /** How big the art is inside Android's adaptive icon and the web "maskable" icon, %. */
  safe: number;
  overlay: boolean;
}

const IOS: { size: number; scale: number; idiom: string }[] = [
  { size: 20, scale: 2, idiom: 'iphone' }, { size: 20, scale: 3, idiom: 'iphone' },
  { size: 29, scale: 2, idiom: 'iphone' }, { size: 29, scale: 3, idiom: 'iphone' },
  { size: 40, scale: 2, idiom: 'iphone' }, { size: 40, scale: 3, idiom: 'iphone' },
  { size: 60, scale: 2, idiom: 'iphone' }, { size: 60, scale: 3, idiom: 'iphone' },
  { size: 20, scale: 1, idiom: 'ipad' }, { size: 20, scale: 2, idiom: 'ipad' },
  { size: 29, scale: 1, idiom: 'ipad' }, { size: 29, scale: 2, idiom: 'ipad' },
  { size: 40, scale: 1, idiom: 'ipad' }, { size: 40, scale: 2, idiom: 'ipad' },
  { size: 76, scale: 1, idiom: 'ipad' }, { size: 76, scale: 2, idiom: 'ipad' },
  { size: 83.5, scale: 2, idiom: 'ipad' },
  { size: 1024, scale: 1, idiom: 'ios-marketing' },
];
const DENSITIES: [string, number][] = [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];

export default function AppIconGenerator() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  const runner = useRunner();
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [s, setS] = useState<S>({ fit: 'fit', padding: 8, bg: '#ffffff', transparent: false, ios: true, android: true, web: true, safe: 66, overlay: true });
  const set = (p: Partial<S>) => setS((v) => ({ ...v, ...p }));
  useResetOn(runner, [s, bitmap]);

  useEffect(() => {
    if (!item || item.state !== 'ready') return;
    let live = true;
    decodeImage(item.file).then((d) => (live ? setBitmap(d.frames[0].bitmap) : closeDecoded(d)));
    return () => {
      live = false;
    };
  }, [item]);

  const base: IconOpts = { fit: s.fit, padding: s.padding, bg: s.transparent ? null : s.bg, shape: 'square' };
  const opaque = useCallback((px: number) => (bitmap ? drawIcon(bitmap, { ...base, bg: s.bg }, px) : new OffscreenCanvas(1, 1)), [bitmap, s]);
  const square = useCallback((px: number) => (bitmap ? drawIcon(bitmap, base, px) : new OffscreenCanvas(1, 1)), [bitmap, s]);
  const round = useCallback((px: number) => (bitmap ? drawIcon(bitmap, { ...base, shape: 'circle' }, px) : new OffscreenCanvas(1, 1)), [bitmap, s]);
  // Adaptive / maskable: art shrunk into the safe middle, full-bleed background.
  const safePad = (100 - s.safe) / 2;
  const foreground = useCallback((px: number) => (bitmap ? drawIcon(bitmap, { fit: s.fit, padding: safePad + (s.padding * s.safe) / 100, bg: null, shape: 'square' }, px) : new OffscreenCanvas(1, 1)), [bitmap, s]);
  const maskable = useCallback((px: number) => (bitmap ? drawIcon(bitmap, { fit: s.fit, padding: safePad + (s.padding * s.safe) / 100, bg: s.bg, shape: 'square' }, px) : new OffscreenCanvas(1, 1)), [bitmap, s]);

  if (!item || item.state === 'error' || !bitmap) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop an image to make app icons" hint="One square picture, at least 1024 px, gives icons for iPhone, iPad, Android and the web." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }

  const save = () => {
    if (!s.ios && !s.android && !s.web) {
      runner.setError('Pick at least one platform.');
      return;
    }
    runner.run(
      async (progress) => {
        const files: OutFile[] = [];
        if (s.ios) {
          progress('Making iPhone and iPad icons…');
          const images = [];
          for (const e of IOS) {
            const px = Math.round(e.size * e.scale);
            const filename = `icon-${e.size}@${e.scale}x${e.idiom === 'ipad' ? '-ipad' : e.idiom === 'ios-marketing' ? '-marketing' : ''}.png`;
            files.push({ name: `ios/AppIcon.appiconset/${filename}`, blob: await png(opaque(px)) });
            images.push({ filename, idiom: e.idiom, scale: `${e.scale}x`, size: `${e.size}x${e.size}` });
          }
          files.push({ name: 'ios/AppIcon.appiconset/Contents.json', blob: new Blob([JSON.stringify({ images, info: { author: 'sarva', version: 1 } }, null, 2)], { type: 'application/json' }) });
        }
        if (s.android) {
          progress('Making Android icons…');
          for (const [d, k] of DENSITIES) {
            files.push({ name: `android/res/mipmap-${d}/ic_launcher.png`, blob: await png(square(Math.round(48 * k))) });
            files.push({ name: `android/res/mipmap-${d}/ic_launcher_round.png`, blob: await png(round(Math.round(48 * k))) });
            files.push({ name: `android/res/mipmap-${d}/ic_launcher_foreground.png`, blob: await png(foreground(Math.round(108 * k))) });
          }
          const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
          files.push({ name: 'android/res/mipmap-anydpi-v26/ic_launcher.xml', blob: new Blob([adaptive], { type: 'text/xml' }) });
          files.push({ name: 'android/res/mipmap-anydpi-v26/ic_launcher_round.xml', blob: new Blob([adaptive], { type: 'text/xml' }) });
          files.push({ name: 'android/res/values/ic_launcher_background.xml', blob: new Blob([`<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${s.bg}</color>\n</resources>\n`], { type: 'text/xml' }) });
          files.push({ name: 'android/playstore-icon.png', blob: await png(opaque(512)) });
        }
        if (s.web) {
          progress('Making web app icons…');
          files.push({ name: 'web/icon-192.png', blob: await png(square(192)) });
          files.push({ name: 'web/icon-512.png', blob: await png(square(512)) });
          files.push({ name: 'web/icon-maskable-192.png', blob: await png(maskable(192)) });
          files.push({ name: 'web/icon-maskable-512.png', blob: await png(maskable(512)) });
          const icons = [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ];
          files.push({ name: 'web/manifest-icons.json', blob: new Blob([JSON.stringify({ icons }, null, 2)], { type: 'application/json' }) });
        }
        return files;
      },
      { zipName: 'app-icons.zip', title: (f) => `App icons saved · ${f.length} files in a ZIP` },
    );
  };

  const card = (label: string, el: React.ReactNode) => (
    <div className="card flex flex-col items-center gap-2 p-3">
      {el}
      <span className="text-xs font-medium text-ink2">{label}</span>
    </div>
  );
  const overlay = (ratio: number, circle: boolean) =>
    s.overlay && (
      <span
        className={`pointer-events-none absolute border-2 border-dashed border-[#e11d48] ${circle ? 'rounded-full' : ''}`}
        style={{ width: `${ratio * 100}%`, height: `${ratio * 100}%`, left: `${((1 - ratio) / 2) * 100}%`, top: `${((1 - ratio) / 2) * 100}%` }}
      />
    );

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to use this image instead"
      mainLabel="Preview"
      actions={<PrimaryButton label="Download app icons" busy={!!runner.busy} onClick={save} />}
      panelTitle="App icons"
      panel={
        <>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Platforms</legend>
            <Check label="iPhone and iPad" checked={s.ios} onChange={(ios) => set({ ios })} />
            <Check label="Android" checked={s.android} onChange={(android) => set({ android })} />
            <Check label="Web app (PWA)" checked={s.web} onChange={(web) => set({ web })} />
          </fieldset>
          <Segmented label="Picture" name="fit" value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'fit', label: 'Show all' }, { value: 'fill', label: 'Fill square' }]} />
          <Slider label="Padding" value={s.padding} min={0} max={30} format={(v) => `${v}%`} onChange={(padding) => set({ padding })} />
          <ColorField label="Background" value={s.bg} onChange={(bg) => set({ bg })} />
          <Check label="Transparent where allowed" hint="iPhone icons always get the background colour." checked={s.transparent} onChange={(transparent) => set({ transparent })} />
          <Slider label="Size in adaptive icons" value={s.safe} min={50} max={80} format={(v) => `${v}%`} onChange={(safe) => set({ safe })} />
          <Check label="Show safe zones" checked={s.overlay} onChange={(overlay) => set({ overlay })} />
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{item.file.name}</strong>
          {IN_LABEL[item.format]} · {item.width}×{item.height} · {formatBytes(item.file.size)}
          {Math.min(item.width, item.height) < 1024 && ' · smaller than 1024 px, the biggest icons will be soft'}
        </p>
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
        {card('iPhone', <div className="overflow-hidden rounded-[22%]" style={{ width: 120, height: 120 }}><IconCanvas draw={opaque} css={120} label="iPhone icon" /></div>)}
        {card('Android round', <div className="overflow-hidden rounded-full" style={{ width: 120, height: 120 }}><IconCanvas draw={round} css={120} label="Android round icon" /></div>)}
        {card(
          'Android adaptive',
          <div className={`relative overflow-hidden rounded-[30%] ${checker}`} style={{ width: 120, height: 120 }}>
            <div className="absolute inset-0" style={{ background: s.bg }} />
            <div className="absolute inset-0"><IconCanvas draw={foreground} css={120} label="Android adaptive icon" /></div>
            {overlay(66 / 108, true)}
          </div>,
        )}
        {card(
          'Web maskable',
          <div className="relative overflow-hidden rounded-full" style={{ width: 120, height: 120 }}>
            <IconCanvas draw={maskable} css={120} label="Web maskable icon" />
            {overlay(0.8, true)}
          </div>,
        )}
        {card('Web', <div className={`rounded ${checker}`} style={{ width: 120, height: 120 }}><IconCanvas draw={square} css={120} label="Web icon" /></div>)}
      </div>
    </ToolLayout>
  );
}
