// QR codes drawn our way: colours, rounded dots, a quiet margin and an optional logo in the middle.
import { encode } from 'uqr';

export type Ecc = 'L' | 'M' | 'Q' | 'H';

export interface Matrix {
  size: number;
  version: number;
  data: boolean[][];
}

/** The module grid, or an error when the text is too long for any QR code. */
export function qrMatrix(text: string, ecc: Ecc): { m?: Matrix; error?: string } {
  try {
    const r = encode(text, { ecc, border: 0 });
    return { m: { size: r.size, version: r.version, data: r.data } };
  } catch {
    return { error: 'Too much to fit in one QR code. Shorten it, or pick a lower error correction.' };
  }
}

/** Bytes the text takes in a QR code (UTF-8). */
export const qrBytes = (text: string) => new TextEncoder().encode(text).length;

export interface QrStyle {
  fg: string;
  bg: string;
  margin: number; // modules
  round: boolean;
  /** A data: URL for a picture in the middle (keep ECC at H). */
  logo?: string;
  logoSize?: number; // share of the width, 0–0.3
}

/** An SVG of the code. Finder squares stay square-ish so every reader finds them. */
export function qrSvg(m: Matrix, s: QrStyle, px = 8): string {
  const n = m.size;
  const full = (n + s.margin * 2) * px;
  const at = (i: number) => (i + s.margin) * px;
  const inFinder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const logoMods = s.logo ? Math.ceil(n * (s.logoSize ?? 0.22)) | 1 : 0;
  const lo = Math.floor((n - logoMods) / 2);
  const hidden = (r: number, c: number) => logoMods > 0 && r >= lo - 1 && r <= lo + logoMods && c >= lo - 1 && c <= lo + logoMods;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!m.data[r][c] || inFinder(r, c) || hidden(r, c)) continue;
      if (s.round) parts.push(`<circle cx="${at(c) + px / 2}" cy="${at(r) + px / 2}" r="${px * 0.46}"/>`);
      else parts.push(`<rect x="${at(c)}" y="${at(r)}" width="${px}" height="${px}"/>`);
    }
  }
  // Finder patterns: 7×7 ring and 3×3 centre.
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const x = at(c);
    const y = at(r);
    const rad = s.round ? px * 1.6 : 0;
    const rad2 = s.round ? px * 0.9 : 0;
    parts.push(`<path fill-rule="evenodd" d="${roundRect(x, y, 7 * px, 7 * px, rad)} ${roundRect(x + px, y + px, 5 * px, 5 * px, Math.max(0, rad - px * 0.6))}"/>`);
    parts.push(`<path d="${roundRect(x + 2 * px, y + 2 * px, 3 * px, 3 * px, rad2)}"/>`);
  }
  let logo = '';
  if (s.logo && logoMods) {
    const x = at(lo);
    const w = logoMods * px;
    logo = `<rect x="${x - px * 0.5}" y="${x - px * 0.5}" width="${w + px}" height="${w + px}" rx="${px}" fill="${s.bg}"/><image href="${s.logo}" x="${x}" y="${x}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${full}" height="${full}" viewBox="0 0 ${full} ${full}"><rect width="100%" height="100%" fill="${s.bg}"/><g fill="${s.fg}">${parts.join('')}</g>${logo}</svg>`;
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  if (r <= 0) return `M${x} ${y}h${w}v${h}h${-w}z`;
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

/** Draw an SVG string to a PNG of the given width. */
export async function svgToPng(svg: string, width: number): Promise<Blob> {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    img.src = url;
    await img.decode();
    const ratio = img.naturalHeight / img.naturalWidth || 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(width * ratio);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('PNG failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Contrast between two hex colours (WCAG ratio). Low contrast codes may not scan. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.replace('#', '');
    const v = h.length === 3 ? h.split('').map((c) => c + c) : [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)];
    const [r, g, bl] = v.map((x) => {
      const c = parseInt(x, 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
