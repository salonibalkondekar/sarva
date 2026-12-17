// Generated backgrounds (waves, peaks, blobs, rings, glow, bands) and seamless SVG pattern tiles.
// Everything is drawn as SVG from cleaned colours, so the output is safe to show and save.

import { rd, toHex, tryParse } from './color.ts';
import { blobPath } from './css.ts';
import { seeded } from './extract.ts';

/** Colours are re-written as hex, so nothing else can get into the SVG. */
export const hex = (c: string, fallback = '#000000') => {
  const p = tryParse(c);
  return p ? toHex({ ...p, a: 1 }) : fallback;
};
const alphaOf = (c: string) => tryParse(c)?.a ?? 1;
const fillAttr = (c: string) => {
  const a = alphaOf(c);
  return `fill="${hex(c)}"${a < 1 ? ` fill-opacity="${rd(a, 3)}"` : ''}`;
};

/** A smooth line through points (Catmull-Rom as cubic Béziers). */
function smooth(pts: [number, number][]): string {
  let d = `M${rd(pts[0][0], 1)},${rd(pts[0][1], 1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${rd(c1[0], 1)},${rd(c1[1], 1)} ${rd(c2[0], 1)},${rd(c2[1], 1)} ${rd(p2[0], 1)},${rd(p2[1], 1)}`;
  }
  return d;
}

// ---------- backgrounds

export type BgKind = 'waves' | 'peaks' | 'blobs' | 'rings' | 'glow' | 'bands';
export const BG_KINDS: { value: BgKind; label: string }[] = [
  { value: 'waves', label: 'Waves' },
  { value: 'peaks', label: 'Peaks' },
  { value: 'blobs', label: 'Blobs' },
  { value: 'rings', label: 'Rings' },
  { value: 'glow', label: 'Glow' },
  { value: 'bands', label: 'Bands' },
];

export interface Background {
  kind: BgKind;
  /** First is the base; the rest are drawn on top. */
  colors: string[];
  seed: number;
  /** 1–10: more waves, blobs or rings. */
  amount: number;
  /** 0–100: how wild the shapes are. */
  wildness: number;
  /** Waves and peaks: rise from the bottom or hang from the top. */
  flip: boolean;
}

export function backgroundSvg(b: Background, w: number, h: number): string {
  const rnd = seeded(b.seed);
  const cols = b.colors.map((c) => c);
  const base = cols[0] ?? '#ffffff';
  const top = cols.slice(1).length ? cols.slice(1) : ['#888888'];
  const W = b.wildness / 100;
  const parts: string[] = [];
  let defs = '';
  const flipY = (y: number) => (b.flip ? h - y : y);
  switch (b.kind) {
    case 'waves':
    case 'peaks': {
      const n = top.length;
      const pointsAcross = 2 + b.amount;
      for (let i = 0; i < n; i++) {
        const baseY = h * (0.3 + (0.6 * (i + 1)) / (n + 1));
        const amp = ((h * 0.6) / (n + 1)) * (0.3 + 1.2 * W);
        const pts: [number, number][] = Array.from({ length: pointsAcross + 1 }, (_, k) => [(w * k) / pointsAcross, flipY(baseY + (rnd() * 2 - 1) * amp)]);
        const line = b.kind === 'waves' ? smooth(pts) : `M${pts.map((p) => `${rd(p[0], 1)},${rd(p[1], 1)}`).join('L')}`;
        const edge = b.flip ? 0 : h;
        parts.push(`<path ${fillAttr(top[i])} d="${line}L${w},${edge}L0,${edge}Z"/>`);
      }
      break;
    }
    case 'blobs': {
      const n = 2 + b.amount;
      for (let i = 0; i < n; i++) {
        const s = Math.min(w, h) * (0.25 + rnd() * 0.5);
        const x = rnd() * w, y = rnd() * h;
        parts.push(`<path ${fillAttr(top[i % top.length])} transform="translate(${rd(x - s / 2, 1)} ${rd(y - s / 2, 1)}) scale(${rd(s / 400, 4)})" d="${blobPath(Math.floor(rnd() * 1e9), 6, 30 + 60 * W)}"/>`);
      }
      break;
    }
    case 'rings': {
      const cx = rnd() < 0.5 ? w * (0.1 + 0.2 * rnd()) : w * (0.7 + 0.2 * rnd());
      const cy = h * (0.2 + 0.6 * rnd());
      const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
      const n = 3 + b.amount;
      for (let i = n; i >= 1; i--) {
        const r = (far * i) / n * (1 + (rnd() - 0.5) * 0.3 * W);
        parts.push(`<circle cx="${rd(cx, 1)}" cy="${rd(cy, 1)}" r="${rd(r, 1)}" ${fillAttr(top[i % top.length])}/>`);
      }
      break;
    }
    case 'glow': {
      const blur = rd(Math.min(w, h) * (0.08 + 0.1 * (1 - W)), 1);
      defs = `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur}"/></filter>`;
      const n = 2 + b.amount;
      const g: string[] = [];
      for (let i = 0; i < n; i++) g.push(`<circle cx="${rd(rnd() * w, 1)}" cy="${rd(rnd() * h, 1)}" r="${rd(Math.min(w, h) * (0.15 + rnd() * 0.3), 1)}" ${fillAttr(top[i % top.length])}/>`);
      parts.push(`<g filter="url(#soft)">${g.join('')}</g>`);
      break;
    }
    case 'bands': {
      const n = 3 + b.amount;
      const ang = 20 + rnd() * 50;
      const len = Math.hypot(w, h);
      const weights = Array.from({ length: n }, () => 0.5 + rnd() * W * 2);
      const sum = weights.reduce((a, x) => a + x, 0);
      let pos = -len / 2;
      const g: string[] = [];
      weights.forEach((wt, i) => {
        const bw = (wt / sum) * len;
        g.push(`<rect x="${rd(pos, 1)}" y="${rd(-len, 1)}" width="${rd(bw + 0.5, 1)}" height="${rd(len * 2, 1)}" ${fillAttr(i % 2 ? base : top[(i >> 1) % top.length])}/>`);
        pos += bw;
      });
      parts.push(`<g transform="translate(${rd(w / 2, 1)} ${rd(h / 2, 1)}) rotate(${rd(ang, 1)})">${g.join('')}</g>`);
      break;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}<rect width="${w}" height="${h}" ${fillAttr(base)}/>${parts.join('')}</svg>`;
}

// ---------- pattern tiles

export type TileKind = 'dots' | 'grid' | 'plus' | 'triangles' | 'hexagons' | 'waves' | 'zigzag' | 'rings' | 'diamonds' | 'bricks' | 'stars' | 'confetti';
export const TILE_KINDS: { value: TileKind; label: string }[] = [
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'plus', label: 'Plus' },
  { value: 'triangles', label: 'Triangles' },
  { value: 'hexagons', label: 'Honeycomb' },
  { value: 'waves', label: 'Waves' },
  { value: 'zigzag', label: 'Zigzag' },
  { value: 'rings', label: 'Rings' },
  { value: 'diamonds', label: 'Diamonds' },
  { value: 'bricks', label: 'Bricks' },
  { value: 'stars', label: 'Stars' },
  { value: 'confetti', label: 'Confetti' },
];

export interface Tile {
  kind: TileKind;
  fg: string;
  /** Second shape colour, used by confetti and triangles. */
  fg2: string;
  bg: string;
  /** See-through background. */
  clear: boolean;
  /** Tile width in px. */
  size: number;
  /** Line width in px. */
  stroke: number;
  /** 10–100: shape size inside the tile. */
  scale: number;
  seed: number;
}

/** One tile, which repeats without seams. */
export function tileSvg(t: Tile): { svg: string; w: number; h: number } {
  const S = t.size;
  const k = t.scale / 100;
  const fg = hex(t.fg);
  const fg2 = hex(t.fg2, fg);
  const sw = rd(t.stroke, 2);
  const stroke = (cap = 'round', join = 'round') => `fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linecap="${cap}" stroke-linejoin="${join}"`;
  const line = stroke();
  let w = S, h = S;
  const body: string[] = [];
  const r1 = (v: number) => rd(v, 2);
  switch (t.kind) {
    case 'dots': {
      const r = r1(S * 0.2 * k);
      for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) body.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fg}"/>`);
      break;
    }
    case 'grid':
      body.push(`<path d="M0,0H${S}M0,0V${S}" ${stroke('square')}/><path d="M0,${S}H${S}M${S},0V${S}" ${stroke('square')}/>`);
      break;
    case 'plus': {
      const a = r1((S * k) / 2);
      for (const [x, y] of [[S / 2, S / 2], [0, 0], [S, 0], [0, S], [S, S]]) body.push(`<path d="M${r1(x - a)},${y}H${r1(x + a)}M${x},${r1(y - a)}V${r1(y + a)}" ${line}/>`);
      break;
    }
    case 'triangles': {
      h = r1(S * 0.866);
      body.push(`<path d="M0,${h}L${S / 2},0L${S},${h}Z" fill="${fg}"/><path d="M${-S / 2},0L${S / 2},0L0,${h}Z" fill="${fg2}"/><path d="M${S / 2},0L${1.5 * S},0L${S},${h}Z" fill="${fg2}"/>`);
      break;
    }
    case 'hexagons': {
      const r = S / Math.sqrt(3);
      w = r1(S);
      h = r1(3 * r);
      const hexAt = (cx: number, cy: number) => `M${[...Array(6)].map((_, i) => {
        const a = ((-90 + 60 * i) * Math.PI) / 180;
        return `${r1(cx + r * k * Math.cos(a))},${r1(cy + r * k * Math.sin(a))}`;
      }).join('L')}Z`;
      body.push(`<path d="${[[S / 2, r], [0, 2.5 * r], [S, 2.5 * r], [0, -0.5 * r], [S, -0.5 * r]].map(([x, y]) => hexAt(x, y)).join('')}" ${line}/>`);
      break;
    }
    case 'waves': {
      h = r1(S / 2);
      const a = r1(h * 0.9 * k);
      body.push(`<path d="M0,${h / 2}Q${S / 4},${r1(h / 2 - a)} ${S / 2},${h / 2}T${S},${h / 2}" ${line}/>`);
      break;
    }
    case 'zigzag': {
      h = r1(S / 2);
      const a = r1((h / 2) * k);
      body.push(`<path d="M0,${r1(h / 2 + a)}L${S / 2},${r1(h / 2 - a)}L${S},${r1(h / 2 + a)}" ${stroke('square', 'miter')}/>`);
      break;
    }
    case 'rings': {
      const r = r1((S / 2) * k);
      for (const [x, y] of [[S / 2, S / 2], [0, 0], [S, 0], [0, S], [S, S]]) body.push(`<circle cx="${x}" cy="${y}" r="${r}" ${line}/>`);
      break;
    }
    case 'diamonds': {
      const a = r1((S / 2) * k);
      body.push(`<path d="M${S / 2},${r1(S / 2 - a)}L${r1(S / 2 + a)},${S / 2}L${S / 2},${r1(S / 2 + a)}L${r1(S / 2 - a)},${S / 2}Z" fill="${fg}"/>`);
      break;
    }
    case 'bricks':
      body.push(`<path d="M0,0H${S}M0,${S / 2}H${S}M0,${S}H${S}M0,0V${S / 2}M${S},0V${S / 2}M${S / 2},${S / 2}V${S}" ${stroke('square')}/>`);
      break;
    case 'stars': {
      const star = (cx: number, cy: number, R: number) => `M${[...Array(10)].map((_, i) => {
        const a = ((-90 + 36 * i) * Math.PI) / 180;
        const rr = i % 2 ? R * 0.42 : R;
        return `${r1(cx + rr * Math.cos(a))},${r1(cy + rr * Math.sin(a))}`;
      }).join('L')}Z`;
      const R = S * 0.3 * k;
      body.push(`<path d="${star(S / 2, S / 2, R)}${[[0, 0], [S, 0], [0, S], [S, S]].map(([x, y]) => star(x, y, R * 0.6)).join('')}" fill="${fg}"/>`);
      break;
    }
    case 'confetti': {
      const rnd = seeded(t.seed);
      const n = 10;
      for (let i = 0; i < n; i++) {
        const x = rnd() * S, y = rnd() * S;
        const c = i % 2 ? fg2 : fg;
        const len = S * (0.06 + 0.08 * k);
        const rot = Math.round(rnd() * 180);
        const shape = rnd();
        // copies on the far edges keep the tile seamless
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
          const X = x + dx, Y = y + dy;
          if (X < -len * 2 || X > S + len * 2 || Y < -len * 2 || Y > S + len * 2) continue;
          if (shape < 0.4) body.push(`<rect x="${r1(X - len / 2)}" y="${r1(Y - len / 5)}" width="${r1(len)}" height="${r1(len / 2.5)}" rx="${r1(len / 6)}" fill="${c}" transform="rotate(${rot} ${r1(X)} ${r1(Y)})"/>`);
          else if (shape < 0.7) body.push(`<circle cx="${r1(X)}" cy="${r1(Y)}" r="${r1(len / 3)}" fill="${c}"/>`);
          else body.push(`<path d="M${r1(X - len / 2)},${r1(Y)}q${r1(len / 4)},${r1(-len / 3)} ${r1(len / 2)},0t${r1(len / 2)},0" fill="none" stroke="${c}" stroke-width="${r1(Math.max(1, len / 5))}" stroke-linecap="round" transform="rotate(${rot} ${r1(X)} ${r1(Y)})"/>`);
        }
      }
      break;
    }
  }
  const back = t.clear ? '' : `<rect width="${w}" height="${h}" fill="${hex(t.bg, '#ffffff')}"/>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${back}${body.join('')}</svg>`, w, h };
}

/** A whole picture filled with the tile, for saving at a set size. */
export function tiledSvg(t: Tile, W: number, H: number): string {
  const { svg, w, h } = tileSvg(t);
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><pattern id="p" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${inner}</pattern></defs><rect width="${W}" height="${H}" fill="url(#p)"/></svg>`;
}

/** SVG as a CSS url(), escaping only what CSS and data URLs need. */
export const svgUrl = (svg: string) => `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
