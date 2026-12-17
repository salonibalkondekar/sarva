// Draws coloured code onto a canvas: the preview and the exported PNG are the same pixels.
import type { Colored } from './highlight.ts';

export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BACKGROUNDS: { id: string; name: string; stops: string[] }[] = [
  { id: 'lagoon', name: 'Lagoon', stops: ['#0f766e', '#22d3ee'] },
  { id: 'dusk', name: 'Dusk', stops: ['#4f46e5', '#ec4899'] },
  { id: 'ember', name: 'Ember', stops: ['#f97316', '#e11d48'] },
  { id: 'meadow', name: 'Meadow', stops: ['#84cc16', '#0d9488'] },
  { id: 'sky', name: 'Sky', stops: ['#38bdf8', '#818cf8'] },
  { id: 'sand', name: 'Sand', stops: ['#fde68a', '#fca5a5'] },
  { id: 'slate', name: 'Slate', stops: ['#1e293b', '#475569'] },
  { id: 'paper', name: 'Paper', stops: ['#f5f5f4', '#e7e5e4'] },
  { id: 'none', name: 'None', stops: [] },
];

export interface ImageOpts {
  fontSize: number;
  padding: number;
  background: string;
  window: 'mac' | 'win' | 'none';
  title: string;
  lineNumbers: boolean;
  /** 1-based line numbers to mark. */
  marked: Set<number>;
  scale: number;
}

/** "3-5, 8" → {3, 4, 5, 8}. */
export function parseLines(text: string, max: number): Set<number> {
  const out = new Set<number>();
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Math.min(max, Number(m[2] ?? m[1]));
    for (let i = a; i <= b && i - a < 10000; i++) if (i >= 1) out.add(i);
  }
  return out;
}

function alpha(color: string, a: number): string {
  const m = /^#([0-9a-f]{3,8})$/i.exec(color);
  if (!m) return color;
  let h = m[1];
  if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawCode(canvas: HTMLCanvasElement, c: Colored, o: ImageOpts): { width: number; height: number } {
  const ctx = canvas.getContext('2d')!;
  const fs = o.fontSize;
  const font = (style = '') => `${style}${fs}px ${MONO}`;
  ctx.font = font();
  const lineH = Math.round(fs * 1.65);
  const lines = c.lines.length ? c.lines : [[]];
  const widths = lines.map((l) => ctx.measureText(l.map((t) => t.content).join('')).width);
  const digits = String(lines.length).length;
  const charW = ctx.measureText('0').width;
  const gutter = o.lineNumbers ? Math.ceil((digits + 2) * charW) : 0;
  const inner = Math.round(fs * 1.6);
  const chrome = o.window === 'none' ? 0 : Math.round(fs * 2.6);
  const codeW = Math.max(...widths, 0);
  const cardW = Math.max(Math.ceil(gutter + codeW + inner * 2), 280);
  const cardH = Math.ceil(chrome + lines.length * lineH + inner * (chrome ? 1.6 : 2));
  const bg = BACKGROUNDS.find((b) => b.id === o.background) ?? BACKGROUNDS[0];
  const pad = o.padding;
  const W = cardW + pad * 2;
  const H = cardH + pad * 2;
  canvas.width = Math.round(W * o.scale);
  canvas.height = Math.round(H * o.scale);
  ctx.setTransform(o.scale, 0, 0, o.scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (bg.stops.length) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    bg.stops.forEach((s, i) => g.addColorStop(i / (bg.stops.length - 1), s));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // the card, with a soft shadow when there's room for one
  ctx.save();
  if (bg.stops.length && pad >= 16) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = Math.min(48, pad);
    ctx.shadowOffsetY = Math.min(18, pad / 3);
  }
  const radius = pad ? 12 : 0;
  rounded(ctx, pad, pad, cardW, cardH, radius);
  ctx.fillStyle = c.bg;
  ctx.fill();
  ctx.restore();
  rounded(ctx, pad + 0.5, pad + 0.5, cardW - 1, cardH - 1, radius);
  ctx.strokeStyle = alpha(c.fg, 0.1);
  ctx.lineWidth = 1;
  ctx.stroke();

  if (o.window !== 'none') {
    const cy = pad + chrome / 2;
    if (o.window === 'mac') {
      ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
        ctx.beginPath();
        ctx.arc(pad + inner + i * fs * 1.25, cy, fs * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      });
    } else {
      ctx.strokeStyle = alpha(c.fg, 0.55);
      ctx.lineWidth = 1.2;
      const s = fs * 0.4;
      const x0 = pad + cardW - inner;
      ctx.beginPath();
      // close ×
      ctx.moveTo(x0 - s, cy - s);
      ctx.lineTo(x0 + s, cy + s);
      ctx.moveTo(x0 + s, cy - s);
      ctx.lineTo(x0 - s, cy + s);
      // minimise –
      ctx.moveTo(x0 - fs * 4.4 - s, cy);
      ctx.lineTo(x0 - fs * 4.4 + s, cy);
      ctx.stroke();
      // maximise □
      ctx.strokeRect(x0 - fs * 2.2 - s, cy - s, s * 2, s * 2);
    }
    if (o.title.trim()) {
      ctx.font = `${Math.round(fs * 0.92)}px ${SANS}`;
      ctx.fillStyle = alpha(c.fg, 0.6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.title.trim(), pad + cardW / 2, cy, cardW - fs * 12);
      ctx.textAlign = 'left';
    }
  }

  const top = pad + chrome + (chrome ? inner * 0.6 : inner);
  const left = pad + inner;
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = top + i * lineH + lineH / 2;
    if (o.marked.has(i + 1)) {
      ctx.fillStyle = alpha(c.fg, 0.09);
      ctx.fillRect(pad, y - lineH / 2, cardW, lineH);
      ctx.fillStyle = alpha(c.fg, 0.5);
      ctx.fillRect(pad, y - lineH / 2, 3, lineH);
    }
    if (o.lineNumbers) {
      ctx.font = font();
      ctx.fillStyle = alpha(c.fg, o.marked.has(i + 1) ? 0.7 : 0.35);
      ctx.textAlign = 'right';
      ctx.fillText(String(i + 1), left + gutter - charW * 1.5, y);
      ctx.textAlign = 'left';
    }
    let x = left + gutter;
    for (const t of line) {
      const fsBits = t.fontStyle ?? 0;
      ctx.font = font(`${fsBits & 1 ? 'italic ' : ''}${fsBits & 2 ? 'bold ' : ''}`);
      ctx.fillStyle = t.color ?? c.fg;
      ctx.fillText(t.content, x, y);
      x += ctx.measureText(t.content).width;
    }
  });
  return { width: W, height: H };
}
