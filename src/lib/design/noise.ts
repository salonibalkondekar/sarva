// Film-grain noise made by SVG's feTurbulence: as a CSS background, or drawn on a canvas.

export interface Noise {
  /** Grain size: higher is finer. 0.2–1.5 */
  freq: number;
  octaves: number;
  /** 0–1 */
  opacity: number;
  /** Grey grain, or coloured. */
  mono: boolean;
  /** Size of one tile, px. */
  tile: number;
  /** Soft cloudy grain, or sharper turbulence. */
  type?: 'fractalNoise' | 'turbulence';
  /** Changes the pattern without changing its look. */
  seed?: number;
}

export const NOISE: Noise = { freq: 0.8, octaves: 3, opacity: 0.35, mono: true, tile: 200 };

export function noiseSvg(n: Noise): string {
  const matrix = n.mono ? `<feColorMatrix type='saturate' values='0'/>` : '';
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${n.tile}' height='${n.tile}'><filter id='n'><feTurbulence type='${n.type ?? 'fractalNoise'}' baseFrequency='${+n.freq.toFixed(3)}' numOctaves='${n.octaves}'${n.seed ? ` seed='${n.seed}'` : ''} stitchTiles='stitch'/>${matrix}</filter><rect width='100%' height='100%' filter='url(#n)' opacity='${+n.opacity.toFixed(3)}'/></svg>`;
}

/** A CSS url() holding the SVG. Only the characters CSS and data URLs need are escaped. */
export function noiseUrl(n: Noise): string {
  const s = noiseSvg(n).replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'");
  return `url("data:image/svg+xml,${s}")`;
}

/** Tile the noise over a canvas. */
export function paintNoise(ctx: CanvasRenderingContext2D, n: Noise, w: number, h: number): Promise<void> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const p = ctx.createPattern(img, 'repeat');
      if (!p) return rej(new Error('The grain couldn’t be drawn.'));
      ctx.save();
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      res();
    };
    img.onerror = () => rej(new Error('The grain couldn’t be drawn.'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(noiseSvg(n))}`;
  });
}
