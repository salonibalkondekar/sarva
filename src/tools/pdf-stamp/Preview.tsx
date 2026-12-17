import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PdfJsDoc } from '../../lib/pdfjs.ts';
import { thumbUrl } from '../../ui/pdf/thumbs.ts';
import { Icon, icons } from '../../ui/fields.tsx';
import { stampOrigin, type TextStamp } from './stamp.ts';

// The same Noto Sans the PDF uses, so the preview matches the result.
const FONT = 'SarvaNoto';
let fontReady: Promise<void> | null = null;
function loadFont(): Promise<void> {
  if (!fontReady) {
    const base = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}fonts/`;
    const faces = [new FontFace(FONT, `url(${base}NotoSans-Regular.ttf)`, { weight: '400' }), new FontFace(FONT, `url(${base}NotoSans-Bold.ttf)`, { weight: '700' })];
    fontReady = Promise.all(faces.map((f) => f.load().then((ff) => void document.fonts.add(ff)))).then(() => {}).catch(() => {});
  }
  return fontReady;
}

let ctx2d: CanvasRenderingContext2D | null = null;
export function measure(text: string, size: number, bold?: boolean): number {
  ctx2d ??= document.createElement('canvas').getContext('2d');
  if (!ctx2d) return text.length * size * 0.55;
  ctx2d.font = `${bold ? 700 : 400} ${size}px ${FONT}, sans-serif`;
  return ctx2d.measureText(text).width;
}

export const fontCss = (size: number, bold?: boolean) => ({ fontFamily: `${FONT}, sans-serif`, fontSize: size, fontWeight: bold ? 700 : 400, lineHeight: 1, whiteSpace: 'pre' as const });
/** Distance from the top of a line-height:1 box to the baseline, for Noto Sans. */
export const BASELINE = 0.888;

interface Props {
  doc: PdfJsDoc;
  pages: number;
  /** Overlay content, drawn in page points (1 CSS px = 1 pt) on the visible page. */
  overlay: (index: number, vw: number, vh: number) => ReactNode;
  /** Pages the stamp goes on, to say so under the preview. */
  stamped?: (index: number) => boolean;
  initial?: number;
  /** Shown page, when the parent wants to control it. */
  index?: number;
  onIndex?: (i: number) => void;
}

/** One page of the PDF with the stamp drawn over it, as it will look. */
export default function StampPreview({ doc, pages, overlay, stamped, initial = 0, index: shown, onIndex }: Props) {
  const [own, setOwn] = useState(Math.min(initial, pages - 1));
  const index = shown ?? own;
  const setIndex = (i: number) => (onIndex ? onIndex(i) : setOwn(i));
  const [size, setSize] = useState<{ vw: number; vh: number } | null>(null);
  const [url, setUrl] = useState('');
  const [box, setBox] = useState(0);
  const [, setFontTick] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadFont().then(() => setFontTick((t) => t + 1));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    setUrl('');
    doc.getPage(index + 1).then((p) => {
      const vp = p.getViewport({ scale: 1 });
      if (live) setSize({ vw: vp.width, vh: vp.height });
    });
    thumbUrl(doc, index + 1, 900).then((u) => live && setUrl(u)).catch(() => {});
    return () => {
      live = false;
    };
  }, [doc, index]);

  const maxH = typeof window === 'undefined' ? 700 : Math.max(320, window.innerHeight - 230);
  const scale = size && box ? Math.min(box / size.vw, maxH / size.vh) : 0;
  const on = stamped ? stamped(index) : true;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2 text-[13px] text-ink2">
        <span className="font-medium">Preview</span>
        <button type="button" className="icon-quiet h-7 w-7" aria-label="Previous page" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon d={icons.left} size={14} /></button>
        <span className="tabular-nums" data-preview-page={index + 1}>Page {index + 1} of {pages}</span>
        <button type="button" className="icon-quiet h-7 w-7" aria-label="Next page" disabled={index >= pages - 1} onClick={() => setIndex(index + 1)}><Icon d={icons.right} size={14} /></button>
        {!on && <span className="text-muted">· not stamped</span>}
      </div>
      <div ref={ref} className="flex w-full justify-center">
        {size && scale > 0 && (
          <div className="relative overflow-hidden rounded-[3px] bg-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]" style={{ width: size.vw * scale, height: size.vh * scale }}>
            {url && <img src={url} alt={`Page ${index + 1}`} className="absolute inset-0 h-full w-full" draggable={false} />}
            {on && (
              <div data-overlay className="pointer-events-none absolute left-0 top-0" style={{ width: size.vw, height: size.vh, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
                {overlay(index, size.vw, size.vh)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A text stamp positioned exactly as drawTextStamp will draw it. */
export function TextStampView({ s, vw, vh }: { s: TextStamp; vw: number; vh: number }) {
  if (!s.text.trim()) return null;
  const w = measure(s.text, s.size, s.bold);
  const o = stampOrigin(vw, vh, s.spot, w, s.size, s.margin);
  return (
    <span className="absolute" style={{ ...fontCss(s.size, s.bold), left: o.x, top: vh - o.y - BASELINE * s.size, color: s.color, opacity: s.opacity ?? 1 }}>
      {s.text}
    </span>
  );
}
