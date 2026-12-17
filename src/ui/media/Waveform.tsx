import { useEffect, useRef, useState } from 'react';
import { peaks } from '../../lib/media/dsp.ts';

/** Reads a theme colour, and redraws when Day/Night changes. */
export function useThemeColors(names: string[]): Record<string, string> {
  const [cols, setCols] = useState<Record<string, string>>({});
  useEffect(() => {
    const read = () => {
      const cs = getComputedStyle(document.documentElement);
      setCols(Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(`--${n}`).trim() || '#888'])));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => mo.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return cols;
}

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el);
    setW(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

interface Props {
  buffer: AudioBuffer;
  height?: number;
  label: string;
  /** Selected range in seconds; dragging on the wave changes it. */
  selection?: [number, number] | null;
  onSelect?: (sel: [number, number]) => void;
  /** Shaded ranges in seconds, e.g. silence that will be cut. */
  regions?: [number, number][];
  playhead?: number | null;
  onSeek?: (sec: number) => void;
  /** Visible window in seconds, for zooming. */
  view?: [number, number];
  dim?: boolean;
}

/** A sound's waveform. Click to move the play position; drag to select if allowed. */
export default function Waveform({ buffer, height = 120, label, selection, onSelect, regions, playhead, onSeek, view, dim }: Props) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const col = useThemeColors(['accent-strong', 'accent', 'border', 'muted', 'danger', 'text']);
  const dur = buffer.duration;
  const [v0, v1] = view ?? [0, dur];
  const span = Math.max(1e-6, v1 - v0);
  const drag = useRef<{ mode: 'new' | 'a' | 'b'; anchor: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !width) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const x = (t: number) => ((t - v0) / span) * width;
    if (regions) {
      g.fillStyle = col.danger ?? '#c33';
      g.globalAlpha = 0.14;
      for (const [a, b] of regions) g.fillRect(x(a), 0, Math.max(1, x(b) - x(a)), height);
      g.globalAlpha = 1;
    }
    if (selection) {
      g.fillStyle = col.accent ?? '#2a9';
      g.globalAlpha = 0.18;
      g.fillRect(x(selection[0]), 0, x(selection[1]) - x(selection[0]), height);
      g.globalAlpha = 1;
    }
    const chs = buffer.numberOfChannels;
    const rows = Math.min(2, chs);
    const sr = buffer.sampleRate;
    for (let r = 0; r < rows; r += 1) {
      const p = peaks(buffer.getChannelData(r), width, Math.max(0, v0 * sr), Math.min(buffer.length, v1 * sr));
      const top = (height / rows) * r;
      const h = height / rows;
      const mid = top + h / 2;
      g.strokeStyle = col.border ?? '#ccc';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, mid + 0.5);
      g.lineTo(width, mid + 0.5);
      g.stroke();
      g.fillStyle = dim ? (col.muted ?? '#999') : (col['accent-strong'] ?? '#087');
      for (let i = 0; i < width; i += 1) {
        const lo = p[i * 2];
        const hi = p[i * 2 + 1];
        const y1 = mid - hi * (h / 2 - 2);
        const y2 = mid - lo * (h / 2 - 2);
        g.fillRect(i, y1, 1, Math.max(1, y2 - y1));
      }
    }
    if (selection) {
      g.fillStyle = col['accent-strong'] ?? '#087';
      for (const t of selection) g.fillRect(Math.round(x(t)) - 1, 0, 2, height);
    }
    if (playhead != null && playhead >= v0 && playhead <= v1) {
      g.fillStyle = col.text ?? '#000';
      g.fillRect(Math.round(x(playhead)), 0, 1.5, height);
    }
  }, [buffer, width, height, selection, regions, playhead, v0, span, col, dim]);

  const timeAt = (clientX: number) => {
    const r = canvas.current!.getBoundingClientRect();
    return Math.max(0, Math.min(dur, v0 + ((clientX - r.left) / r.width) * span));
  };

  const onDown = (e: React.PointerEvent) => {
    const t = timeAt(e.clientX);
    if (onSelect) {
      const px = (sec: number) => ((sec - v0) / span) * width;
      const xNow = px(t);
      if (selection && Math.abs(px(selection[0]) - xNow) < 8) drag.current = { mode: 'a', anchor: selection[1] };
      else if (selection && Math.abs(px(selection[1]) - xNow) < 8) drag.current = { mode: 'b', anchor: selection[0] };
      else drag.current = { mode: 'new', anchor: t };
      (e.target as Element).setPointerCapture(e.pointerId);
    }
    onSeek?.(t);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !onSelect) return;
    const t = timeAt(e.clientX);
    const a = drag.current.anchor;
    if (drag.current.mode === 'new' && Math.abs(t - a) < span / 500) return;
    onSelect(t < a ? [t, a] : [a, t]);
  };
  const onUp = () => {
    drag.current = null;
  };

  return (
    <div ref={wrap} className="relative w-full">
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={`block w-full touch-none rounded-lg bg-surface2 ${onSelect || onSeek ? 'cursor-crosshair' : ''}`}
        style={{ height }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
    </div>
  );
}
