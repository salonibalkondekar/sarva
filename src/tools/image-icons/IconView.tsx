import { useEffect, useRef } from 'react';

/** Shows an OffscreenCanvas at a CSS size (drawn at 2× for sharp screens). */
export function IconCanvas({ draw, size, css, label, className = '' }: { draw: (px: number) => OffscreenCanvas; size?: number; css: number; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const px = size ?? Math.round(css * Math.min(2, window.devicePixelRatio || 1));
    const src = draw(px);
    el.width = src.width;
    el.height = src.height;
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, el.width, el.height);
    g.drawImage(src, 0, 0);
  }, [draw, size, css]);
  return <canvas ref={ref} aria-label={label} className={className} style={{ width: css, height: css }} />;
}

export const checker = 'bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:16px_16px]';
