// Text boxes drawn on a picture: layout, drawing, and draggable on-screen boxes.
// Used by Add Text to Image and Meme Generator.
import { useMemo, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { fontString, useDrag, wrapLines } from './shared.tsx';

export interface TBox {
  id: string;
  text: string;
  /** Position, 0–1 across and down the picture. */
  x: number;
  y: number;
  /** Which edge of the box y refers to. */
  anchor?: 'top' | 'center' | 'bottom';
  /** Font size, % of the picture width. */
  size: number;
  /** Widest a line may get before wrapping, % of the picture width. */
  width: number;
  font: string;
  bold: boolean;
  italic: boolean;
  color: string;
  /** Outline thickness, % of the font size (0 = none). */
  outline: number;
  outlineColor: string;
  shadow: boolean;
  bg: boolean;
  bgColor: string;
  bgOpacity?: number;
  rotation: number;
  align: 'left' | 'center' | 'right';
  upper?: boolean;
  /** Shrinks the text until it fits in this many lines. */
  fit?: number;
  lineHeight?: number;
}

type G = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface BoxLayout {
  px: number;
  lines: string[];
  lh: number;
  tw: number;
  bw: number;
  bh: number;
  cx: number;
  cy: number;
  pad: number;
  font: string;
}

export function layoutBox(g: G, b: TBox, W: number, H: number): BoxLayout {
  let px = Math.max(1, (b.size / 100) * W);
  const maxW = Math.max(px, (b.width / 100) * W);
  const text = b.upper ? b.text.toUpperCase() : b.text;
  let lines: string[];
  for (;;) {
    g.font = fontString({ font: b.font, size: px, bold: b.bold, italic: b.italic });
    lines = wrapLines(g, text, maxW);
    if (!b.fit || lines.length <= b.fit || px < W * 0.025) break;
    px *= 0.92;
  }
  const lh = px * (b.lineHeight ?? 1.2);
  const tw = Math.max(px * 0.3, ...lines.map((l) => g.measureText(l).width));
  const pad = b.bg ? px * 0.35 : px * (0.08 + b.outline / 100);
  const bw = tw + pad * 2;
  const bh = lines.length * lh + pad * 2;
  const cx = b.x * W;
  const cy = b.anchor === 'top' ? b.y * H + bh / 2 : b.anchor === 'bottom' ? b.y * H - bh / 2 : b.y * H;
  return { px, lines, lh, tw, bw, bh, cx, cy, pad, font: g.font };
}

export function drawBox(g: G, b: TBox, W: number, H: number): BoxLayout {
  const L = layoutBox(g, b, W, H);
  if (!b.text.trim()) return L;
  g.save();
  g.translate(L.cx, L.cy);
  g.rotate((b.rotation * Math.PI) / 180);
  if (b.bg) {
    g.save();
    g.globalAlpha = (b.bgOpacity ?? 100) / 100;
    g.fillStyle = b.bgColor;
    g.beginPath();
    g.roundRect(-L.bw / 2, -L.bh / 2, L.bw, L.bh, L.px * 0.2);
    g.fill();
    g.restore();
  }
  g.font = L.font;
  g.textBaseline = 'middle';
  g.textAlign = b.align;
  const ax = b.align === 'left' ? -L.tw / 2 : b.align === 'right' ? L.tw / 2 : 0;
  const y0 = -L.bh / 2 + L.pad + L.lh / 2;
  const shadow = () => {
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = L.px * 0.12;
    g.shadowOffsetX = L.px * 0.04;
    g.shadowOffsetY = L.px * 0.05;
  };
  L.lines.forEach((ln, i) => {
    const y = y0 + i * L.lh;
    if (b.outline > 0) {
      g.save();
      if (b.shadow) shadow();
      g.lineJoin = 'round';
      g.miterLimit = 2;
      g.lineWidth = (L.px * b.outline * 2) / 100;
      g.strokeStyle = b.outlineColor;
      g.strokeText(ln, ax, y);
      g.restore();
    }
    g.save();
    if (b.shadow && b.outline <= 0) shadow();
    g.fillStyle = b.color;
    g.fillText(ln, ax, y);
    g.restore();
  });
  g.restore();
  return L;
}

let scratch: OffscreenCanvasRenderingContext2D | null = null;

/** Boxes over the preview that can be picked and dragged. */
export function BoxOverlay({
  boxes,
  W,
  H,
  selected,
  version,
  onSelect,
  onChange,
}: {
  boxes: TBox[];
  W: number;
  H: number;
  selected: string | null;
  /** Changes when the preview is redrawn (so fonts are measured after loading). */
  version: unknown;
  onSelect: (id: string) => void;
  onChange: (id: string, patch: Partial<TBox>) => void;
}) {
  const layouts = useMemo(() => {
    scratch ??= new OffscreenCanvas(8, 8).getContext('2d')!;
    return boxes.map((b) => layoutBox(scratch!, b, W, H));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxes, W, H, version]);
  const drag = useDrag((dx, dy, start) => {
    const s = start as { id: string; x: number; y: number };
    onChange(s.id, { x: clamp(s.x + dx), y: clamp(s.y + dy) });
  });
  const key = (b: TBox) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onChange(b.id, { x: clamp(b.x + d[0]), y: clamp(b.y + d[1]) });
  };
  return (
    <>
      {boxes.map((b, i) => {
        const L = layouts[i];
        if (!L || !b.text.trim()) return null;
        const on = b.id === selected;
        return (
          <div
            key={b.id}
            data-handle
            data-box={b.id}
            role="button"
            tabIndex={0}
            aria-label={`Text box: ${b.text.slice(0, 40)}`}
            aria-pressed={on}
            className={`absolute cursor-move rounded-sm outline-offset-0 ${on ? 'outline-2 outline-dashed outline-[var(--accent)]' : 'hover:outline-1 hover:outline-dashed hover:outline-white/70'}`}
            style={{
              left: `${((L.cx - L.bw / 2) / W) * 100}%`,
              top: `${((L.cy - L.bh / 2) / H) * 100}%`,
              width: `${(L.bw / W) * 100}%`,
              height: `${(L.bh / H) * 100}%`,
              transform: `rotate(${b.rotation}deg)`,
              boxShadow: on ? '0 0 0 1px rgba(0,0,0,0.35)' : undefined,
            }}
            onFocus={() => onSelect(b.id)}
            onKeyDown={key(b)}
            {...(() => {
              const h = drag({ id: b.id, x: b.x, y: b.y });
              return {
                onPointerDown: (e: RPointerEvent<HTMLElement>) => {
                  onSelect(b.id);
                  h.onPointerDown(e);
                },
                onPointerMove: h.onPointerMove,
                onPointerUp: h.onPointerUp,
              };
            })()}
          />
        );
      })}
    </>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export const newId = () => Math.random().toString(36).slice(2, 9);
