// Places several images on one canvas: in a row, a column or a grid.
export type Arrange = 'row' | 'column' | 'grid';
export type Match = 'none' | 'largest' | 'smallest';
export type Align = 'start' | 'center' | 'end';

export interface LayoutOpts {
  arrange: Arrange;
  columns: number;
  gap: number;
  padding: number;
  match: Match;
  align: Align;
  /** Grid cells: show whole image (contain) or fill the cell (cover). */
  fit: 'contain' | 'cover';
}

export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  /** For cover: the cell to clip to. */
  cell?: { x: number; y: number; w: number; h: number };
}

const off = (free: number, a: Align) => (a === 'start' ? 0 : a === 'end' ? free : free / 2);

export function layout(sizes: { width: number; height: number }[], o: LayoutOpts): { width: number; height: number; places: Place[] } {
  const gap = Math.max(0, o.gap);
  const pad = Math.max(0, o.padding);
  if (!sizes.length) return { width: 1, height: 1, places: [] };
  const pick = (vals: number[]) => (o.match === 'smallest' ? Math.min(...vals) : Math.max(...vals));

  if (o.arrange === 'column' || o.arrange === 'row') {
    const vertical = o.arrange === 'column';
    // Scale every image to the shared cross size when matching.
    const cross = pick(sizes.map((s) => (vertical ? s.width : s.height)));
    const dims = sizes.map((s) => {
      if (o.match === 'none') return { w: s.width, h: s.height };
      const k = cross / (vertical ? s.width : s.height);
      return { w: Math.round(s.width * k), h: Math.round(s.height * k) };
    });
    const maxCross = Math.max(...dims.map((d) => (vertical ? d.w : d.h)));
    const places: Place[] = [];
    let at = pad;
    for (const d of dims) {
      const free = maxCross - (vertical ? d.w : d.h);
      places.push(vertical ? { x: pad + off(free, o.align), y: at, w: d.w, h: d.h } : { x: at, y: pad + off(free, o.align), w: d.w, h: d.h });
      at += (vertical ? d.h : d.w) + gap;
    }
    const along = at - gap + pad;
    return vertical ? { width: maxCross + pad * 2, height: along, places } : { width: along, height: maxCross + pad * 2, places };
  }

  const cols = Math.max(1, Math.min(sizes.length, Math.round(o.columns)));
  const rows = Math.ceil(sizes.length / cols);
  const cw = pick(sizes.map((s) => s.width));
  const ch = pick(sizes.map((s) => s.height));
  const places = sizes.map((s, i) => {
    const cx = pad + (i % cols) * (cw + gap);
    const cy = pad + Math.floor(i / cols) * (ch + gap);
    const k = o.fit === 'cover' ? Math.max(cw / s.width, ch / s.height) : Math.min(cw / s.width, ch / s.height);
    const w = Math.round(s.width * k);
    const h = Math.round(s.height * k);
    return { x: cx + off(cw - w, o.align), y: cy + off(ch - h, o.align), w, h, cell: o.fit === 'cover' ? { x: cx, y: cy, w: cw, h: ch } : undefined };
  });
  return { width: pad * 2 + cols * cw + (cols - 1) * gap, height: pad * 2 + rows * ch + (rows - 1) * gap, places };
}

/** Draws images at their places, scaled by `scale` for previews. */
export function drawLayout(bitmaps: ImageBitmap[], o: LayoutOpts, background: string | null, scale: number): OffscreenCanvas {
  const L = layout(bitmaps, o);
  const c = new OffscreenCanvas(Math.max(1, Math.round(L.width * scale)), Math.max(1, Math.round(L.height * scale)));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  if (background) {
    g.fillStyle = background;
    g.fillRect(0, 0, c.width, c.height);
  }
  L.places.forEach((p, i) => {
    g.save();
    if (p.cell) {
      g.beginPath();
      g.rect(p.cell.x * scale, p.cell.y * scale, p.cell.w * scale, p.cell.h * scale);
      g.clip();
    }
    g.drawImage(bitmaps[i], p.x * scale, p.y * scale, p.w * scale, p.h * scale);
    g.restore();
  });
  return c;
}
