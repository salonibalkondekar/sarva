import { useEffect, useId, useRef, useState } from 'react';

// A stacked bar chart for money over time: one bar per year, two or three parts each.
// Thin bars, 2px surface gap between parts, 4px rounded top, recessive grid, hover tooltip, legend.
// Colours follow the validated data palette (slot order, light and dark steps).

export interface Series {
  name: string;
  /** Palette slot 1–3. */
  slot: 1 | 2 | 3;
}

const STYLE = `
.viz { --s1:#257de0; --s2:#f47230; --s3:#00b894; --grid: var(--border); }
:root[data-theme="dark"] .viz { --s1:#338ced; --s2:#e76624; --s3:#00a888; }
`;

/** Top of the axis: four equal steps of a round size (60K, 120K, 180K, 240K). */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10]) if (m * p >= raw) return m * p * 4;
  return 40 * p;
}

export function StackChart({ title, series, data, fmt, short }: { title: string; series: Series[]; data: { label: string; values: number[] }[]; fmt: (v: number) => string; short: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  // Draw at the real width so text stays 11px on a phone instead of shrinking with the picture.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!data.length) return null;
  const H = W < 480 ? 200 : 220;
  const L = 56;
  const B = 24;
  const T = 8;
  const max = niceMax(Math.max(...data.map((d) => d.values.reduce((a, b) => a + Math.max(0, b), 0))));
  const slot = (W - L - 8) / data.length;
  const bw = Math.max(3, Math.min(28, slot * 0.62));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const every = Math.ceil(data.length / Math.max(4, Math.floor((W - L) / 44)));
  const h = hover !== null ? data[hover] : null;
  return (
    <section className="card viz p-3.5" data-chart>
      <style>{STYLE}</style>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="m-0 mr-auto text-[13px] font-semibold" id={id}>{title}</h2>
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5 text-[12px] text-ink2">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: `var(--s${s.slot})` }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="relative" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-labelledby={id} onMouseLeave={() => setHover(null)}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={W - 4} y1={y(max * f)} y2={y(max * f)} stroke="var(--grid)" strokeWidth={1} />
              <text x={L - 8} y={y(max * f) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{short(max * f)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = L + i * slot + (slot - bw) / 2;
            let acc = 0;
            const parts = d.values.map((v, k) => {
              const y0 = y(acc);
              acc += Math.max(0, v);
              const y1 = y(acc);
              return { k, y0, y1 };
            });
            const top = [...parts].reverse().find((p) => p.y0 - p.y1 > 0.5)?.k;
            return (
              <g key={i} opacity={hover === null || hover === i ? 1 : 0.55}>
                {parts.map(({ k, y0, y1 }) => {
                  const hgt = y0 - y1 - (k > 0 ? 2 : 0);
                  if (hgt <= 0.5) return null;
                  const r = k === top ? Math.min(4, bw / 2, hgt) : 0;
                  const yb = y0 - (k > 0 ? 2 : 0);
                  const path = `M${x},${yb} V${yb - hgt + r} Q${x},${yb - hgt} ${x + r},${yb - hgt} H${x + bw - r} Q${x + bw},${yb - hgt} ${x + bw},${yb - hgt + r} V${yb} Z`;
                  return <path key={k} d={path} fill={`var(--s${series[k].slot})`} />;
                })}
                <rect x={L + i * slot} y={T} width={slot} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} />
                {i % every === 0 && (
                  <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--muted)">{d.label}</text>
                )}
              </g>
            );
          })}
        </svg>
        {h && hover !== null && (
          <div className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] shadow-md" style={{ left: `${Math.min(70, ((L + hover * slot) / W) * 100)}%` }} data-tip>
            <p className="m-0 mb-1 font-semibold">{h.label}</p>
            {series.map((s, k) => (
              <p key={s.name} className="m-0 flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-sm" style={{ background: `var(--s${s.slot})` }} />
                <span className="text-ink2">{s.name}</span>
                <span className="ml-auto pl-3 font-medium tabular-nums">{fmt(h.values[k])}</span>
              </p>
            ))}
            <p className="m-0 mt-1 flex border-t border-line pt-1 font-semibold">Total<span className="ml-auto tabular-nums">{fmt(h.values.reduce((a, b) => a + b, 0))}</span></p>
          </div>
        )}
      </div>
    </section>
  );
}
