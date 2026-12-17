import { BASELINE, LINE_HEIGHT, type TextObj } from './types.ts';

// The editor shows text in Noto Sans, the same font that goes into the PDF,
// so what you see on screen is what you get in the file.
export const FAMILY = 'SarvaNoto';
const base = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}fonts/`;
let loading: Promise<void> | null = null;

export function loadEditorFonts(): Promise<void> {
  if (!loading) {
    const faces = [
      new FontFace(FAMILY, `url(${base}NotoSans-Regular.ttf)`, { weight: '400', style: 'normal' }),
      new FontFace(FAMILY, `url(${base}NotoSans-Bold.ttf)`, { weight: '700', style: 'normal' }),
      new FontFace(FAMILY, `url(${base}NotoSans-Italic.ttf)`, { weight: '400', style: 'italic' }),
      new FontFace(FAMILY, `url(${base}NotoSans-BoldItalic.ttf)`, { weight: '700', style: 'italic' }),
    ];
    loading = Promise.all(faces.map((f) => f.load().then((ff) => document.fonts.add(ff)))).then(() => undefined);
    loading.catch(() => (loading = null));
  }
  return loading;
}

let ctx: CanvasRenderingContext2D | null = null;
export function cssFont(o: Pick<TextObj, 'size' | 'bold' | 'italic'>, size = o.size) {
  return `${o.italic ? 'italic ' : ''}${o.bold ? 700 : 400} ${size}px ${FAMILY}, sans-serif`;
}

export function measureText(o: Pick<TextObj, 'text' | 'size' | 'bold' | 'italic'>): { w: number; h: number } {
  ctx ??= document.createElement('canvas').getContext('2d');
  const lines = o.text.split('\n');
  let w = 0;
  if (ctx) {
    ctx.font = cssFont(o, 100);
    for (const l of lines) w = Math.max(w, (ctx.measureText(l).width * o.size) / 100);
  }
  return { w: Math.max(w, o.size * 0.5), h: lines.length * o.size * LINE_HEIGHT };
}

export { BASELINE, LINE_HEIGHT };
