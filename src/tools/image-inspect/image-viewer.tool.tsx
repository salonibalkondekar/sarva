import { useCallback, useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { formatBytes } from '../../lib/format.ts';
import { useBitmaps } from '../image-combine/common.tsx';
import { hex, type RGB } from './colour.ts';

interface View { z: number; x: number; y: number; r: number }

export default function ImageViewer() {
  const imgs = useImages();
  const bitmaps = useBitmaps(imgs.items);
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);
  const [idx, setIdx] = useState(0);
  const [view, setView] = useState<View>({ z: 1, x: 0, y: 0, r: 0 });
  const [fitZ, setFitZ] = useState(1);
  const [pixel, setPixel] = useState<{ x: number; y: number; c: RGB; a: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<CanvasRenderingContext2D | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);

  const item = imgs.items[Math.min(idx, imgs.items.length - 1)];
  const bmp = item ? bitmaps.get(item.id) : undefined;

  const fit = useCallback(
    (r = view.r) => {
      const el = box.current;
      if (!el || !bmp) return;
      const turned = r % 180 !== 0;
      const w = turned ? bmp.height : bmp.width;
      const h = turned ? bmp.width : bmp.height;
      const z = Math.min(1, (el.clientWidth - 24) / w, (el.clientHeight - 24) / h);
      setFitZ(z);
      setView({ z, x: el.clientWidth / 2, y: el.clientHeight / 2, r });
    },
    [bmp, view.r],
  );

  // Draw the picture when it changes, and fit it.
  useEffect(() => {
    const c = cv.current;
    if (!c || !bmp) return;
    c.width = bmp.width;
    c.height = bmp.height;
    ctx.current = c.getContext('2d', { willReadFrequently: true });
    ctx.current!.drawImage(bmp, 0, 0);
    fit(0);
    setPixel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bmp]);

  useEffect(() => {
    if (idx >= imgs.items.length && imgs.items.length) setIdx(imgs.items.length - 1);
  }, [idx, imgs.items.length]);

  const zoomAt = (factor: number, cx?: number, cy?: number) =>
    setView((v) => {
      const el = box.current!;
      const px = cx ?? el.clientWidth / 2;
      const py = cy ?? el.clientHeight / 2;
      const z = Math.min(32, Math.max(0.02, v.z * factor));
      const k = z / v.z;
      return { ...v, z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });

  const go = (d: number) => setIdx((i) => (imgs.items.length ? (i + d + imgs.items.length) % imgs.items.length : 0));
  const rotate = () => fit((view.r + 90) % 360);
  const actual = () => setView((v) => ({ ...v, z: 1, x: box.current!.clientWidth / 2, y: box.current!.clientHeight / 2 }));
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k: Record<string, () => void> = { ArrowRight: () => go(1), ArrowLeft: () => go(-1), '+': () => zoomAt(1.25), '=': () => zoomAt(1.25), '-': () => zoomAt(0.8), '0': () => fit(), '1': actual, r: rotate, f: full };
      if (k[e.key]) {
        e.preventDefault();
        k[e.key]();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  useEffect(() => {
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop images to view them" hint="JPG, PNG, WebP, HEIC, TIFF, SVG and more. Zoom in to the pixel." accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const tf = bmp ? `translate(${view.x}px, ${view.y}px) scale(${view.z}) rotate(${view.r}deg) translate(${-bmp.width / 2}px, ${-bmp.height / 2}px)` : '';

  const sample = (clientX: number, clientY: number) => {
    if (!bmp || !ctx.current || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const p = new DOMMatrix(tf).inverse().transformPoint(new DOMPoint(clientX - r.left, clientY - r.top));
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= bmp.width || y >= bmp.height) return setPixel(null);
    const d = ctx.current.getImageData(x, y, 1, 1).data;
    setPixel({ x, y, c: [d[0], d[1], d[2]], a: d[3] });
  };

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    sample(e.clientX, e.clientY);
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const r = box.current!.getBoundingClientRect();
      const f = (pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d / view.z;
      zoomAt(f, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    } else if (pointers.current.size === 1) {
      setView((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const tool = (label: string, d: string, onClick: () => void, key?: string) => (
    <button type="button" className="btn btn-ghost h-9 px-2.5" aria-label={label} title={key ? `${label} (${key})` : label} onClick={onClick}>
      <Icon d={d} />
    </button>
  );

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to add images"
      mainLabel="Viewer"
      actions={<AddButton label="Add images" onClick={intake.open} />}
      panelTitle="This image"
      panel={
        item && (
          <>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]" data-info>
              <dt className="text-ink2">File</dt>
              <dd className="m-0 min-w-0 truncate font-medium" title={item.file.name}>{item.file.name}</dd>
              <dt className="text-ink2">Format</dt>
              <dd className="m-0">{IN_LABEL[item.format]}{item.animated ? ', animated' : ''}</dd>
              <dt className="text-ink2">Size</dt>
              <dd className="m-0 tabular-nums" data-dims>{item.width} × {item.height} px</dd>
              <dt className="text-ink2">File size</dt>
              <dd className="m-0 tabular-nums">{formatBytes(item.file.size)}</dd>
              <dt className="text-ink2">Zoom</dt>
              <dd className="m-0 tabular-nums" data-zoom>{Math.round(view.z * 100)}%</dd>
            </dl>
            <div className="flex min-h-[52px] items-center gap-3 rounded-lg border border-line p-2.5 text-[13px]" data-pixel>
              {pixel ? (
                <>
                  <span className="h-8 w-8 flex-none rounded border border-line" style={{ background: hex(pixel.c), opacity: pixel.a / 255 }} />
                  <span className="tabular-nums">
                    <strong className="font-mono">{hex(pixel.c)}</strong>{pixel.a < 255 ? ` · ${Math.round((pixel.a / 255) * 100)}% opaque` : ''}
                    <span className="block text-xs text-muted">x {pixel.x}, y {pixel.y}</span>
                  </span>
                </>
              ) : (
                <span className="text-muted">Point at the picture to read a pixel.</span>
              )}
            </div>
          </>
        )
      }
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-1">
        {tool('Previous image', icons.left, () => go(-1), '←')}
        <span className="min-w-[56px] text-center text-sm tabular-nums text-ink2" data-position>{Math.min(idx, imgs.items.length - 1) + 1} / {imgs.items.length}</span>
        {tool('Next image', icons.right, () => go(1), '→')}
        <span className="mx-1 h-5 w-px bg-line" />
        {tool('Zoom out', icons.zoomOut, () => zoomAt(0.8), '−')}
        {tool('Zoom in', icons.zoomIn, () => zoomAt(1.25), '+')}
        <button type="button" className={`btn btn-ghost h-9 px-2.5 ${Math.abs(view.z - fitZ) < 1e-3 ? 'text-accent-strong' : ''}`} title="Fit (0)" onClick={() => fit()}>Fit</button>
        <button type="button" className={`btn btn-ghost h-9 px-2.5 ${view.z === 1 ? 'text-accent-strong' : ''}`} title="Actual size (1)" onClick={actual}>100%</button>
        {tool('Rotate view', icons.rotate, rotate, 'R')}
        {tool('Full screen', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', full, 'F')}
        <span className="ml-auto" />
        {item && tool(`Remove ${item.file.name}`, icons.trash, () => imgs.remove(item.id))}
      </div>
      <div
        ref={box}
        className="relative min-h-[360px] flex-1 touch-none overflow-hidden rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px]"
        style={{ cursor: pointers.current.size ? 'grabbing' : 'grab' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setPixel(null)}
        onDoubleClick={(e) => {
          const r = box.current!.getBoundingClientRect();
          if (view.z < 1) zoomAt(1 / view.z, e.clientX - r.left, e.clientY - r.top);
          else fit();
        }}
      >
        <canvas ref={cv} aria-label={item ? item.file.name : 'Image'} role="img" className="absolute left-0 top-0 origin-top-left" style={{ transform: tf, imageRendering: view.z >= 2 ? 'pixelated' : 'auto', visibility: bmp ? 'visible' : 'hidden' }} />
        {item && !bmp && <p className="absolute inset-0 m-0 flex items-center justify-center text-sm text-muted">{item.state === 'error' ? item.error : 'Opening…'}</p>}
      </div>
      {imgs.items.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="All images">
          {imgs.items.map((it, i) => (
            <div key={it.id} role="listitem" className="flex-none">
              <button
                type="button"
                aria-label={`Show ${it.file.name}`}
                aria-current={i === idx}
                className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border-2 bg-surface2 ${i === idx ? 'border-accent-strong' : 'border-transparent'}`}
                onClick={() => setIdx(i)}
              >
                {it.thumb && <img src={it.thumb} alt="" className="max-h-full max-w-full" />}
              </button>
            </div>
          ))}
        </div>
      )}
    </ToolLayout>
  );
}
