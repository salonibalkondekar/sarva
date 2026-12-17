// Drawing square icons at any size, and packing favicon / app icon sets.
import { encodeCanvas } from '../../lib/image/convert.ts';
import type { OutFile } from '../../lib/zip.ts';

type Src = CanvasImageSource & { width: number; height: number };

export type Shape = 'square' | 'rounded' | 'circle';

export interface IconOpts {
  fit: 'fit' | 'fill';
  /** Empty space around the art, % of the icon size. */
  padding: number;
  /** null = transparent */
  bg: string | null;
  shape: Shape;
}

export function shapePath(g: OffscreenCanvasRenderingContext2D, size: number, shape: Shape) {
  g.beginPath();
  if (shape === 'circle') g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  else if (shape === 'rounded') g.roundRect(0, 0, size, size, size * 0.22);
  else g.rect(0, 0, size, size);
}

/** An icon of the given size: background shape plus the art placed inside. */
export function drawIcon(src: Src, o: IconOpts, size: number): OffscreenCanvas {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d')!;
  g.save();
  shapePath(g, size, o.shape);
  g.clip();
  if (o.bg) {
    g.fillStyle = o.bg;
    g.fillRect(0, 0, size, size);
  }
  const inner = size * (1 - (2 * o.padding) / 100);
  const s = o.fit === 'fill' ? Math.max(inner / src.width, inner / src.height) : Math.min(inner / src.width, inner / src.height);
  const w = src.width * s;
  const h = src.height * s;
  g.imageSmoothingQuality = 'high';
  if (o.fit === 'fill') {
    g.beginPath();
    g.rect((size - inner) / 2, (size - inner) / 2, inner, inner);
    g.clip();
  }
  g.drawImage(src, (size - w) / 2, (size - h) / 2, w, h);
  g.restore();
  return c;
}

/** Letters or emoji drawn as large as they fit in a square, as the art for drawIcon. */
export function textArt(text: string, opts: { color: string; font: string; weight: number }, size = 1024): OffscreenCanvas {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d')!;
  const t = text.trim() || 'A';
  g.fillStyle = opts.color;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let px = size;
  const fontOf = (p: number) => `${opts.weight} ${p}px ${opts.font}`;
  g.font = fontOf(px);
  // Shrink until the real ink box fits.
  for (let i = 0; i < 30; i += 1) {
    const m = g.measureText(t);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (w <= size * 0.98 && h <= size * 0.98) break;
    px *= 0.92;
    g.font = fontOf(px);
  }
  const m = g.measureText(t);
  const x = size / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
  const y = size / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillText(t, x, y);
  return c;
}

export const png = async (c: OffscreenCanvas) => encodeCanvas(c, 'png');

export interface SiteInfo {
  name: string;
  short: string;
  theme: string;
  background: string;
}

/** favicon.ico, PNG sizes, apple-touch-icon, web manifest and the HTML to paste. */
export async function faviconSet(draw: (size: number) => OffscreenCanvas, site: SiteInfo, touchBg: string | null, progress?: (m: string) => void): Promise<OutFile[]> {
  const files: OutFile[] = [];
  progress?.('Making favicon.ico…');
  files.push({ name: 'favicon.ico', blob: await encodeCanvas(draw(256), 'ico', { icoSizes: [16, 32, 48] }) });
  for (const [name, size] of [['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['android-chrome-192x192.png', 192], ['android-chrome-512x512.png', 512]] as const) {
    progress?.(`Making ${name}…`);
    files.push({ name, blob: await png(draw(size)) });
  }
  // Apple ignores transparency and shows black, so give it a background.
  const touch = new OffscreenCanvas(180, 180);
  const tg = touch.getContext('2d')!;
  tg.fillStyle = touchBg ?? '#ffffff';
  tg.fillRect(0, 0, 180, 180);
  tg.drawImage(draw(180), 0, 0);
  files.push({ name: 'apple-touch-icon.png', blob: await png(touch) });
  const manifest = {
    name: site.name,
    short_name: site.short || site.name,
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    theme_color: site.theme,
    background_color: site.background,
    display: 'standalone',
  };
  files.push({ name: 'site.webmanifest', blob: new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/manifest+json' }) });
  files.push({ name: 'favicon-html.txt', blob: new Blob([faviconHtml(site)], { type: 'text/plain' }) });
  return files;
}

export function faviconHtml(site: SiteInfo): string {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${site.theme}">`,
  ].join('\n');
}
