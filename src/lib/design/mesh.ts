// Mesh gradients: soft colour points layered as radial gradients over a background.

import { css, toHex, tryParse } from './color.ts';
import { paint, type Grad } from './gradient.ts';

export interface MeshPoint {
  x: number;
  y: number;
  color: string;
  /** How far the colour reaches, % of the way to the farthest corner. */
  size: number;
}
export interface Mesh {
  bg: string;
  points: MeshPoint[];
}

const layer = (p: MeshPoint): Grad => ({
  type: 'radial',
  shape: 'ellipse',
  angle: 0,
  x: p.x,
  y: p.y,
  stops: [
    { color: p.color, pos: 0 },
    // the same colour, see-through: a canvas would otherwise fade towards black
    { color: toHex({ ...(tryParse(p.color) ?? { r: 0, g: 0, b: 0, a: 1 }), a: 0 }), pos: p.size },
  ],
  blend: 'srgb',
  repeat: false,
  size: 0,
});

const col = (t: string) => {
  const c = tryParse(t);
  return c ? (/^#/.test(t.trim()) ? t.trim().toLowerCase() : css(c)) : '#000000';
};

export function meshImages(m: Mesh): string[] {
  return m.points.map((p) => `radial-gradient(at ${+p.x.toFixed(1)}% ${+p.y.toFixed(1)}%, ${col(p.color)} 0px, transparent ${+p.size.toFixed(1)}%)`);
}

export function meshCss(m: Mesh, grain?: string): string {
  const imgs = meshImages(m);
  if (grain) imgs.unshift(grain);
  return `background-color: ${col(m.bg)};\nbackground-image:\n  ${imgs.join(',\n  ')};`;
}

/** Draws the mesh as CSS would: background first, then the last point up to the first. */
export function paintMesh(ctx: CanvasRenderingContext2D, m: Mesh, w: number, h: number): void {
  ctx.fillStyle = toHex(tryParse(m.bg) ?? { r: 1, g: 1, b: 1, a: 1 });
  ctx.fillRect(0, 0, w, h);
  for (const p of [...m.points].reverse()) paint(ctx, layer(p), w, h);
}

export const MESH_START: Mesh = {
  bg: '#f4e9ff',
  points: [
    { x: 12, y: 18, color: '#ff9a8b', size: 55 },
    { x: 85, y: 10, color: '#8ec5fc', size: 50 },
    { x: 70, y: 85, color: '#a18cd1', size: 55 },
    { x: 20, y: 90, color: '#fbc2eb', size: 50 },
  ],
};
