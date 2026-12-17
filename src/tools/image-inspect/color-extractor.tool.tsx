import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner } from '../../ui/run.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { baseName } from '../../lib/format.ts';
import { useBitmaps } from '../image-combine/common.tsx';
import { copyText, hex, hslText, inkOn, rgbText, type RGB } from './colour.ts';

type Fmt = 'hex' | 'rgb' | 'hsl';
const fmtOf = (f: Fmt, c: RGB) => (f === 'hex' ? hex(c) : f === 'rgb' ? rgbText(c) : hslText(c));
const LOUPE = 11; // pixels across
const LOUPE_PX = 132;

export default function ColorExtractor() {
  const imgs = useImages({ single: true });
  const bitmaps = useBitmaps(imgs.items);
  const item = imgs.items[0];
  const bmp = item ? bitmaps.get(item.id) : undefined;
  const runner = useRunner();
  const intake = useFileIntake(imgs.add, !!item);
  const [colours, setColours] = useState<RGB[]>([]);
  const [fmt, setFmt] = useState<Fmt>('hex');
  const [avg, setAvg] = useState(1);
  const [hover, setHover] = useState<{ c: RGB; x: number; y: number; px: number; py: number } | null>(null);
  const [copied, setCopied] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<CanvasRenderingContext2D | null>(null);

  useEffect(() => {
    const c = cv.current;
    if (!c || !bmp) return;
    c.width = bmp.width;
    c.height = bmp.height;
    ctx.current = c.getContext('2d', { willReadFrequently: true });
    ctx.current!.clearRect(0, 0, c.width, c.height);
    ctx.current!.drawImage(bmp, 0, 0);
    setHover(null);
  }, [bmp]);

  // Draw the magnifier after it mounts or moves.
  useEffect(() => {
    const l = loupe.current?.getContext('2d');
    if (!l || !hover || !cv.current) return;
    l.imageSmoothingEnabled = false;
    l.clearRect(0, 0, LOUPE_PX, LOUPE_PX);
    const h = Math.floor(LOUPE / 2);
    l.drawImage(cv.current, hover.x - h, hover.y - h, LOUPE, LOUPE, 0, 0, LOUPE_PX, LOUPE_PX);
    const cell = LOUPE_PX / LOUPE;
    l.strokeStyle = '#fff';
    l.lineWidth = 2;
    l.strokeRect(h * cell, h * cell, cell, cell);
    l.strokeStyle = '#000';
    l.lineWidth = 1;
    l.strokeRect(h * cell - 1.5, h * cell - 1.5, cell + 3, cell + 3);
  }, [hover]);

  const at = (e: React.PointerEvent | React.MouseEvent) => {
    const c = cv.current!;
    const r = c.getBoundingClientRect();
    const x = Math.min(c.width - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * c.width)));
    const y = Math.min(c.height - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * c.height)));
    return { x, y, px: e.clientX - r.left, py: e.clientY - r.top };
  };

  const colourAt = (x: number, y: number): RGB => {
    const h = Math.floor(avg / 2);
    const x0 = Math.max(0, x - h), y0 = Math.max(0, y - h);
    const w = Math.min(cv.current!.width - x0, avg), hh = Math.min(cv.current!.height - y0, avg);
    const d = ctx.current!.getImageData(x0, y0, w, hh).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      r += d[i] * a; g += d[i + 1] * a; b += d[i + 2] * a; n += a;
    }
    return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [0, 0, 0];
  };

  const onMove = (e: React.PointerEvent) => {
    if (!ctx.current) return;
    const p = at(e);
    setHover({ c: colourAt(p.x, p.y), ...p });
  };

  const pick = (e: React.MouseEvent) => {
    if (!ctx.current) return;
    const p = at(e);
    const c = colourAt(p.x, p.y);
    setColours((list) => (list.some((x) => hex(x) === hex(c)) ? list : [...list, c]));
  };

  const flash = async (key: string, text: string) => {
    if (await copyText(text)) {
      setCopied(key);
      setTimeout(() => setCopied(''), 1200);
    }
  };

  if (!item) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" multiple={false} title="Drop an image to pick colours" hint="Click anywhere on it to get the colour as HEX, RGB or HSL." accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const list = colours.map((c) => fmtOf(fmt, c)).join('\n');

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to use this image"
      mainLabel="Image"
      actions={
        <>
          <AddButton label="Other image" onClick={intake.open} />
          <PrimaryButton
            label="Save colours"
            disabled={!colours.length}
            onClick={() =>
              runner.run(async () => ({
                name: `${baseName(item.file.name)} colours.txt`,
                blob: new Blob([colours.map((c) => `${hex(c)}\t${rgbText(c)}\t${hslText(c)}`).join('\n') + '\n'], { type: 'text/plain' }),
              }), { title: () => 'Colours saved' })
            }
          />
        </>
      }
      panelTitle="Picked colours"
      panel={
        <>
          <Segmented<Fmt> label="Show as" name="fmt" value={fmt} onChange={setFmt} options={[{ value: 'hex', label: 'HEX' }, { value: 'rgb', label: 'RGB' }, { value: 'hsl', label: 'HSL' }]} />
          <Segmented<number> label="Sample" name="avg" value={avg} onChange={setAvg} options={[{ value: 1, label: '1 px' }, { value: 3, label: '3 × 3' }, { value: 5, label: '5 × 5' }]} />
          {colours.length ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-colours>
              {colours.map((c, i) => {
                const t = fmtOf(fmt, c);
                return (
                  <li key={hex(c)} className="flex items-center gap-2" data-colour={hex(c)}>
                    <span className="h-8 w-8 flex-none rounded-md border border-line" style={{ background: hex(c) }} />
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{t}</span>
                    <button type="button" className="icon-quiet h-7 w-7" aria-label={`Copy ${t}`} title="Copy" onClick={() => flash(`c${i}`, t)}>
                      <Icon d={copied === `c${i}` ? icons.check : icons.copy} size={14} />
                    </button>
                    <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${hex(c)}`} title="Remove" onClick={() => setColours((l) => l.filter((_, j) => j !== i))}>
                      <Icon d={icons.x} size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0 text-[13px] text-muted">Click the picture to add a colour.</p>
          )}
          {colours.length > 0 && (
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost flex-1" onClick={() => flash('all', list)}>{copied === 'all' ? 'Copied' : 'Copy all'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setColours([])}>Clear</button>
            </div>
          )}
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} multiple={false} />
      <div className="flex min-h-[44px] flex-wrap items-center gap-3 text-sm" data-hover>
        {hover ? (
          <>
            <span className="h-7 w-7 rounded-md border border-line" style={{ background: hex(hover.c) }} />
            <span className="font-mono">{fmtOf(fmt, hover.c)}</span>
            <span className="text-xs text-muted tabular-nums">x {hover.x}, y {hover.y}</span>
          </>
        ) : (
          <span className="text-muted">{item.file.name} · {item.width} × {item.height} px</span>
        )}
      </div>
      <div className="relative flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-3">
        {!bmp && <p className="m-0 text-sm text-muted">{item.state === 'error' ? item.error : 'Opening…'}</p>}
        <div className="relative max-h-full max-w-full" style={{ display: bmp ? 'block' : 'none' }}>
          <canvas
            ref={cv}
            aria-label="Click to pick a colour"
            className="block max-h-[70vh] max-w-full cursor-crosshair"
            style={{ imageRendering: bmp && bmp.width < 400 ? 'pixelated' : 'auto', minWidth: bmp && bmp.width < 200 ? 200 : undefined, height: 'auto' }}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            onClick={pick}
          />
          {hover && (
            <div className="pointer-events-none absolute z-10 overflow-hidden rounded-full border-2 border-white shadow-lg" style={{ width: LOUPE_PX, height: LOUPE_PX, left: hover.px + 18, top: hover.py < LOUPE_PX + 24 ? hover.py + 18 : hover.py - LOUPE_PX - 18, transform: hover.px + 18 + LOUPE_PX > (cv.current?.clientWidth ?? 0) ? `translateX(${-LOUPE_PX - 36}px)` : undefined }}>
              <canvas ref={loupe} width={LOUPE_PX} height={LOUPE_PX} className="block" />
              <span className="absolute inset-x-0 bottom-0 py-0.5 text-center font-mono text-[11px]" style={{ background: hex(hover.c), color: inkOn(hover.c) }}>{hex(hover.c)}</span>
            </div>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
