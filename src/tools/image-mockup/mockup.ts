// Draws screenshots inside simple, original device and window frames, then
// places them on a background. Everything is sized relative to the picture,
// so the small preview and the full-size export look the same.

export type Frame = 'none' | 'browser' | 'mac' | 'windows' | 'phone' | 'laptop';
export type Aspect = 'auto' | '16:9' | '1:1' | '4:5' | '9:16' | '1.91:1' | '4:3';
export type BgKind = 'none' | 'solid' | 'gradient' | 'blur';

export interface MockOpts {
  frame: Frame;
  theme: 'light' | 'dark';
  url: string;
  title: string;
  tabs: boolean;
  /** Corner radius, in px for a 1200 px wide picture. */
  radius: number;
  orientation: 'portrait' | 'landscape';
  device: string;
  notch: 'none' | 'notch' | 'island' | 'hole';
  fit: 'fit' | 'fill';
  bg: BgKind;
  color: string;
  gradient: number;
  /** Space around, % of the framed picture's longer side. */
  padding: number;
  /** 0–100 */
  shadow: number;
  aspect: Aspect;
  /** Size of the picture inside a fixed aspect, %. */
  scale: number;
  /** Export size multiplier. */
  res: number;
}

export const defaults: MockOpts = {
  frame: 'none', theme: 'light', url: 'example.com', title: 'Untitled', tabs: false, radius: 14,
  orientation: 'portrait', device: '#1d1f23', notch: 'island', fit: 'fill',
  bg: 'gradient', color: '#e7ecf3', gradient: 0, padding: 8, shadow: 45, aspect: 'auto', scale: 88, res: 2,
};

export const GRADIENTS: { name: string; stops: string[]; angle: number }[] = [
  { name: 'Sea', stops: ['#0f766e', '#22d3ee'], angle: 135 },
  { name: 'Dusk', stops: ['#7c3aed', '#f472b6'], angle: 135 },
  { name: 'Sunrise', stops: ['#f97316', '#facc15'], angle: 135 },
  { name: 'Night', stops: ['#0f172a', '#334155'], angle: 160 },
  { name: 'Mint', stops: ['#d1fae5', '#a7f3d0', '#6ee7b7'], angle: 120 },
  { name: 'Sky', stops: ['#dbeafe', '#bfdbfe', '#93c5fd'], angle: 180 },
  { name: 'Peach', stops: ['#fde2e4', '#fbc4ab'], angle: 135 },
  { name: 'Mono', stops: ['#f4f4f5', '#d4d4d8'], angle: 180 },
];

type Src = CanvasImageSource & { width: number; height: number };
type G = OffscreenCanvasRenderingContext2D;

const canvas = (w: number, h: number) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
const font = (px: number, weight = 500) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif`;

function rr(g: G, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Draws src into the box, contained or covering. */
function place(g: G, src: Src, x: number, y: number, w: number, h: number, fit: 'fit' | 'fill') {
  const s = fit === 'fill' ? Math.max(w / src.width, h / src.height) : Math.min(w / src.width, h / src.height);
  const dw = src.width * s;
  const dh = src.height * s;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  g.restore();
}

function scaled(src: Src, res: number): Src {
  if (res === 1) return src;
  const c = canvas(src.width * res, src.height * res);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Just the frame with the picture in it, transparent outside. */
export function drawFrame(src: Src, o: MockOpts): OffscreenCanvas {
  const W = src.width;
  const H = src.height;
  const k = W / 1200;
  const dark = o.theme === 'dark';
  const r = o.radius * k;

  if (o.frame === 'browser') {
    const tabH = o.tabs ? 38 * k : 0;
    const barH = 52 * k;
    const c = canvas(W, H + tabH + barH);
    const g = c.getContext('2d')!;
    rr(g, 0, 0, W, c.height, r);
    g.save();
    g.clip();
    g.fillStyle = dark ? '#1f2023' : '#dfe3e8';
    g.fillRect(0, 0, W, tabH + barH);
    const dotsY = o.tabs ? tabH / 2 + 2 * k : tabH + barH / 2;
    ['#f87171', '#fbbf24', '#34d399'].forEach((col, i) => {
      g.beginPath();
      g.arc(22 * k + i * 20 * k, dotsY, 6 * k, 0, Math.PI * 2);
      g.fillStyle = dark ? '#5b5f66' : col;
      g.fill();
    });
    if (o.tabs) {
      g.fillStyle = dark ? '#35373c' : '#ffffff';
      rr(g, 90 * k, 7 * k, 230 * k, tabH - 7 * k, [9 * k, 9 * k, 0, 0]);
      g.fill();
      g.fillStyle = dark ? '#e5e7eb' : '#1f2937';
      g.font = font(13 * k);
      g.textBaseline = 'middle';
      g.fillText(clip(g, o.title, 190 * k), 106 * k, 7 * k + (tabH - 7 * k) / 2);
      g.fillStyle = dark ? '#35373c' : '#ffffff';
      g.fillRect(0, tabH, W, barH);
    }
    const ax = o.tabs ? 24 * k : 92 * k;
    g.fillStyle = dark ? '#18191b' : o.tabs ? '#eef1f4' : '#ffffff';
    rr(g, ax, tabH + 11 * k, W - ax - 24 * k, barH - 22 * k, 15 * k);
    g.fill();
    g.fillStyle = dark ? '#9ca3af' : '#4b5563';
    g.font = font(14 * k, 400);
    g.textBaseline = 'middle';
    // Simple padlock
    const lx = ax + 16 * k;
    const ly = tabH + barH / 2;
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 1.6 * k;
    g.beginPath();
    g.arc(lx + 4 * k, ly - 2 * k, 3 * k, Math.PI, 0);
    g.stroke();
    g.fillRect(lx, ly - 2 * k, 8 * k, 7 * k);
    g.fillText(clip(g, o.url, W - ax - 90 * k), lx + 16 * k, ly + 0.5 * k);
    g.drawImage(src, 0, tabH + barH, W, H);
    g.restore();
    return c;
  }

  if (o.frame === 'mac') {
    const barH = 44 * k;
    const c = canvas(W, H + barH);
    const g = c.getContext('2d')!;
    rr(g, 0, 0, W, c.height, Math.max(r, 10 * k));
    g.save();
    g.clip();
    g.fillStyle = dark ? '#2b2c30' : '#ececed';
    g.fillRect(0, 0, W, barH);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
      g.beginPath();
      g.arc(22 * k + i * 21 * k, barH / 2, 6.5 * k, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
    });
    if (o.title) {
      g.fillStyle = dark ? '#d1d5db' : '#3f3f46';
      g.font = font(14 * k, 600);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(clip(g, o.title, W - 200 * k), W / 2, barH / 2);
      g.textAlign = 'start';
    }
    g.fillStyle = dark ? '#18181b' : '#d4d4d8';
    g.fillRect(0, barH - Math.max(1, k), W, Math.max(1, k));
    g.drawImage(src, 0, barH, W, H);
    g.restore();
    return c;
  }

  if (o.frame === 'windows') {
    const barH = 40 * k;
    const c = canvas(W, H + barH);
    const g = c.getContext('2d')!;
    rr(g, 0, 0, W, c.height, Math.max(Math.min(r, 10 * k), 6 * k));
    g.save();
    g.clip();
    g.fillStyle = dark ? '#202020' : '#f3f3f3';
    g.fillRect(0, 0, W, barH);
    g.fillStyle = dark ? '#e5e5e5' : '#1f1f1f';
    g.font = font(13 * k, 400);
    g.textBaseline = 'middle';
    // Small app square
    g.fillStyle = '#0f766e';
    rr(g, 14 * k, barH / 2 - 7 * k, 14 * k, 14 * k, 3 * k);
    g.fill();
    g.fillStyle = dark ? '#e5e5e5' : '#1f1f1f';
    g.fillText(clip(g, o.title, W - 220 * k), 38 * k, barH / 2);
    g.strokeStyle = dark ? '#e5e5e5' : '#1f1f1f';
    g.lineWidth = 1.1 * k;
    const bw = 46 * k;
    const cx = (i: number) => W - bw * (3 - i) + bw / 2;
    const cy = barH / 2;
    const s = 5 * k;
    g.beginPath();
    g.moveTo(cx(0) - s, cy);
    g.lineTo(cx(0) + s, cy);
    g.stroke();
    g.strokeRect(cx(1) - s, cy - s, s * 2, s * 2);
    g.beginPath();
    g.moveTo(cx(2) - s, cy - s);
    g.lineTo(cx(2) + s, cy + s);
    g.moveTo(cx(2) + s, cy - s);
    g.lineTo(cx(2) - s, cy + s);
    g.stroke();
    g.drawImage(src, 0, barH, W, H);
    g.restore();
    return c;
  }

  if (o.frame === 'phone') {
    const land = o.orientation === 'landscape';
    const SW = W;
    const SH = land ? (W * 9) / 19.5 : (W * 19.5) / 9;
    const short = Math.min(SW, SH);
    const b = short * 0.045;
    const sr = short * 0.12;
    const btn = short * 0.014;
    const c = canvas(SW + 2 * b + (land ? 0 : 2 * btn), SH + 2 * b + (land ? 2 * btn : 0));
    const g = c.getContext('2d')!;
    const ox = land ? 0 : btn;
    const oy = land ? btn : 0;
    // Side buttons
    g.fillStyle = shade(o.device, -12);
    const long = land ? SW + 2 * b : SH + 2 * b;
    const sideBtn = (at: number, len: number, side: 0 | 1) => {
      if (land) g.fillRect(ox + at * long, side ? oy + SH + 2 * b - 1 : 0, len * long, btn + 1);
      else g.fillRect(side ? ox + SW + 2 * b - 1 : 0, oy + at * long, btn + 1, len * long);
    };
    sideBtn(0.2, 0.05, 0);
    sideBtn(0.28, 0.09, 0);
    sideBtn(0.39, 0.09, 0);
    sideBtn(0.3, 0.13, 1);
    // Body
    g.fillStyle = o.device;
    rr(g, ox, oy, SW + 2 * b, SH + 2 * b, sr + b);
    g.fill();
    g.strokeStyle = shade(o.device, 22);
    g.lineWidth = Math.max(1, short * 0.004);
    rr(g, ox + g.lineWidth / 2, oy + g.lineWidth / 2, SW + 2 * b - g.lineWidth, SH + 2 * b - g.lineWidth, sr + b);
    g.stroke();
    // Screen
    g.save();
    rr(g, ox + b, oy + b, SW, SH, sr);
    g.clip();
    g.fillStyle = '#000';
    g.fillRect(ox + b, oy + b, SW, SH);
    place(g, src, ox + b, oy + b, SW, SH, o.fit);
    g.restore();
    // Camera cut-out
    g.fillStyle = '#000';
    const sx = ox + b;
    const sy = oy + b;
    if (o.notch === 'island') {
      const w = short * 0.3;
      const h = short * 0.085;
      if (land) rr(g, sx + short * 0.04, sy + (SH - w) / 2, h, w, h / 2);
      else rr(g, sx + (SW - w) / 2, sy + short * 0.04, w, h, h / 2);
      g.fill();
    } else if (o.notch === 'notch') {
      const w = short * 0.46;
      const h = short * 0.07;
      if (land) rr(g, sx - 1, sy + (SH - w) / 2, h + 1, w, [0, h * 0.6, h * 0.6, 0]);
      else rr(g, sx + (SW - w) / 2, sy - 1, w, h + 1, [0, 0, h * 0.6, h * 0.6]);
      g.fill();
    } else if (o.notch === 'hole') {
      g.beginPath();
      if (land) g.arc(sx + short * 0.07, sy + SH / 2, short * 0.032, 0, Math.PI * 2);
      else g.arc(sx + SW / 2, sy + short * 0.07, short * 0.032, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  if (o.frame === 'laptop') {
    const SW = W;
    const SH = (W * 10) / 16;
    const b = W * 0.028;
    const top = b * 1.25;
    const lidW = SW + 2 * b;
    const lidH = SH + b + top;
    const baseW = lidW * 1.16;
    const baseH = W * 0.032;
    const c = canvas(baseW, lidH + baseH);
    const g = c.getContext('2d')!;
    const lx = (baseW - lidW) / 2;
    // Lid
    g.fillStyle = shade(o.device, 18);
    rr(g, lx, 0, lidW, lidH, [W * 0.03, W * 0.03, W * 0.006, W * 0.006]);
    g.fill();
    g.fillStyle = '#0b0b0d';
    rr(g, lx + W * 0.004, W * 0.004, lidW - W * 0.008, lidH - W * 0.004, [W * 0.027, W * 0.027, 0, 0]);
    g.fill();
    // Camera dot
    g.fillStyle = '#26282c';
    g.beginPath();
    g.arc(baseW / 2, top / 2, W * 0.004, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.beginPath();
    g.rect(lx + b, top, SW, SH);
    g.clip();
    g.fillStyle = '#000';
    g.fillRect(lx + b, top, SW, SH);
    place(g, src, lx + b, top, SW, SH, o.fit);
    g.restore();
    // Base
    const grad = g.createLinearGradient(0, lidH, 0, lidH + baseH);
    grad.addColorStop(0, shade(o.device, 25));
    grad.addColorStop(0.55, o.device);
    grad.addColorStop(1, shade(o.device, -25));
    g.fillStyle = grad;
    rr(g, 0, lidH, baseW, baseH, [0, 0, baseH * 0.9, baseH * 0.9]);
    g.fill();
    g.fillStyle = shade(o.device, -18);
    rr(g, baseW / 2 - W * 0.08, lidH, W * 0.16, baseH * 0.35, [0, 0, baseH * 0.3, baseH * 0.3]);
    g.fill();
    return c;
  }

  // No frame: rounded corners only.
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  rr(g, 0, 0, W, H, r);
  g.save();
  g.clip();
  g.drawImage(src, 0, 0, W, H);
  g.restore();
  return c;
}

function clip(g: G, text: string, max: number): string {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/** Lighter (+) or darker (−) version of a hex colour. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amount / 100) * (amount > 0 ? 255 - v : v))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const RATIO: Record<Exclude<Aspect, 'auto'>, number> = { '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '1.91:1': 1.91, '4:3': 4 / 3 };

/** The finished picture: frame, background, padding and shadow. */
export function renderMockup(src: Src, o: MockOpts, res = 1): OffscreenCanvas {
  const big = scaled(src, res);
  const framed = drawFrame(big, o);
  const w = framed.width;
  const h = framed.height;
  const pad = (o.padding / 100) * Math.max(w, h);
  let CW = w + 2 * pad;
  let CH = h + 2 * pad;
  let s = 1;
  if (o.aspect !== 'auto') {
    const r = RATIO[o.aspect];
    if (CW / CH > r) CH = CW / r;
    else CW = CH * r;
    s = Math.min((CW - 2 * pad) / w, (CH - 2 * pad) / h) * (o.scale / 100);
  }
  const c = canvas(CW, CH);
  const g = c.getContext('2d')!;
  if (o.bg === 'solid') {
    g.fillStyle = o.color;
    g.fillRect(0, 0, c.width, c.height);
  } else if (o.bg === 'gradient') {
    const gr = GRADIENTS[o.gradient] ?? GRADIENTS[0];
    const a = (gr.angle * Math.PI) / 180;
    const len = (Math.abs(c.width * Math.sin(a)) + Math.abs(c.height * Math.cos(a))) / 2;
    const cx = c.width / 2;
    const cy = c.height / 2;
    const lg = g.createLinearGradient(cx - Math.sin(a) * len, cy + Math.cos(a) * len, cx + Math.sin(a) * len, cy - Math.cos(a) * len);
    gr.stops.forEach((st, i) => lg.addColorStop(i / (gr.stops.length - 1), st));
    g.fillStyle = lg;
    g.fillRect(0, 0, c.width, c.height);
  } else if (o.bg === 'blur') {
    // The picture itself, blurred and enlarged, behind it.
    const small = canvas(Math.max(8, c.width / 24), Math.max(8, c.height / 24));
    place(small.getContext('2d')!, big, 0, 0, small.width, small.height, 'fill');
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 0, c.width, c.height);
  }
  const dw = w * s;
  const dh = h * s;
  const x = (c.width - dw) / 2;
  const y = (c.height - dh) / 2;
  if (o.shadow > 0) {
    g.save();
    g.shadowColor = `rgba(0,0,0,${0.12 + o.shadow * 0.0035})`;
    g.shadowBlur = (o.shadow / 100) * 0.07 * Math.max(dw, dh);
    g.shadowOffsetY = g.shadowBlur * 0.35;
    g.drawImage(framed, x, y, dw, dh);
    g.restore();
  } else {
    g.drawImage(framed, x, y, dw, dh);
  }
  return c;
}
