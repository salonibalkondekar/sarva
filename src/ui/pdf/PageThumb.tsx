import { useEffect, useRef, useState } from 'react';
import type { PdfJsDoc } from '../../lib/pdfjs.ts';
import { thumbUrl } from './thumbs.ts';

/** A picture of one PDF page, drawn when it scrolls into view. */
export default function PageThumb({ doc, page, rotate = 0, width = 160, className = '' }: { doc: PdfJsDoc; page: number; rotate?: number; width?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    let live = true;
    const px = Math.round(width * Math.min(2, window.devicePixelRatio || 1));
    thumbUrl(doc, page, px, rotate).then((u) => live && setUrl(u)).catch(() => {});
    return () => {
      live = false;
    };
  }, [seen, doc, page, rotate, width]);

  return (
    <div ref={ref} className={`flex items-center justify-center ${className}`}>
      {url ? (
        <img src={url} alt={`Page ${page}`} draggable={false} className="max-h-full max-w-full rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]" />
      ) : (
        <div className="h-[85%] w-[65%] animate-pulse rounded-[3px] bg-surface2" />
      )}
    </div>
  );
}
