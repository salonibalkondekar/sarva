import { asDate, cellNumber, columnType } from './types.ts';
export { cellNumber };
import { compareCells } from './ops.ts';
import type { Table } from '../../ui/data/CsvTool.tsx';

export type Kind = 'bar' | 'line' | 'pie' | 'scatter';
export type Agg = 'sum' | 'avg' | 'count' | 'min' | 'max';
export type Order = 'value' | 'label' | 'file';

export interface ChartSpec {
  kind: Kind;
  x: number;
  ys: number[];
  agg: Agg;
  order: Order;
}
export interface Series {
  name: string;
  values: (number | null)[];
}
export interface ChartData {
  kind: Kind;
  xName: string;
  yName: string;
  xType: 'text' | 'number' | 'date';
  labels: string[];
  /** Position on the x axis for lines over numbers or dates. */
  xs: number[] | null;
  series: Series[];
  points: { name: string; pts: { x: number; y: number; row: number }[] }[];
  /** Categories left out to keep the chart readable. */
  dropped: number;
  total: number;
}

export const AGG_NAME: Record<Agg, string> = { sum: 'Total', avg: 'Average', count: 'Count', min: 'Lowest', max: 'Highest' };

const dateNum = (v: string) => {
  const iso = asDate(v, 'dmy');
  return iso ? Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : `${iso}Z`) : null;
};

export function xTypeOf(t: Table, x: number): ChartData['xType'] {
  const k = columnType(t.rows.slice(0, 3000).map((r) => r[x] ?? ''));
  return k === 'integer' || k === 'number' ? 'number' : k === 'date' ? 'date' : 'text';
}

export const MAX_SERIES: Record<Kind, number> = { bar: 8, line: 8, pie: 1, scatter: 3 };
const MAX_CATS: Record<Kind, number> = { bar: 40, line: 2000, pie: 7, scatter: 0 };

/** Groups the rows by the x column and works out one value per group and series. */
export function chartData(t: Table, spec: ChartSpec): ChartData {
  const xType = xTypeOf(t, spec.x);
  const ys = spec.agg === 'count' && spec.kind !== 'scatter' ? [-1] : spec.ys.slice(0, MAX_SERIES[spec.kind]);
  const yName = spec.agg === 'count' && spec.kind !== 'scatter' ? 'Rows' : ys.map((c) => t.headers[c]).join(', ');
  const base = { kind: spec.kind, xName: t.headers[spec.x] ?? '', yName, xType, dropped: 0 };
  if (spec.kind === 'scatter') {
    const points = ys.map((c) => {
      const pts: { x: number; y: number; row: number }[] = [];
      t.rows.forEach((r, i) => {
        const x = xType === 'date' ? dateNum(r[spec.x] ?? '') : cellNumber(r[spec.x] ?? '');
        const y = cellNumber(r[c] ?? '');
        if (x !== null && y !== null) pts.push({ x, y, row: i });
      });
      return { name: t.headers[c], pts };
    });
    return { ...base, labels: [], xs: null, series: [], points, total: points.reduce((n, p) => n + p.pts.length, 0) };
  }
  interface Acc { sum: number; n: number; min: number; max: number }
  const groups = new Map<string, { label: string; key: number; first: number; acc: Acc[] }>();
  t.rows.forEach((r, i) => {
    const raw = (r[spec.x] ?? '').trim();
    const label = raw || '(empty)';
    let g = groups.get(label);
    if (!g) {
      const key = xType === 'number' ? cellNumber(raw) : xType === 'date' ? dateNum(raw) : null;
      g = { label, key: key ?? NaN, first: i, acc: ys.map(() => ({ sum: 0, n: 0, min: Infinity, max: -Infinity })) };
      groups.set(label, g);
    }
    ys.forEach((c, j) => {
      const a = g!.acc[j];
      if (c < 0) {
        a.n++;
        return;
      }
      const v = cellNumber(r[c] ?? '');
      if (v === null) return;
      a.sum += v;
      a.n++;
      a.min = Math.min(a.min, v);
      a.max = Math.max(a.max, v);
    });
  });
  const val = (a: Acc): number | null => (spec.agg === 'count' ? a.n : !a.n ? null : spec.agg === 'sum' ? a.sum : spec.agg === 'avg' ? a.sum / a.n : spec.agg === 'min' ? a.min : a.max);
  let gs = [...groups.values()];
  const numeric = xType !== 'text';
  if (spec.kind === 'line') gs.sort((a, b) => (numeric ? (isNaN(a.key) ? 1 : isNaN(b.key) ? -1 : a.key - b.key) : a.first - b.first));
  else if (spec.order === 'value') gs.sort((a, b) => (val(b.acc[0]) ?? -Infinity) - (val(a.acc[0]) ?? -Infinity));
  else if (spec.order === 'label') gs.sort((a, b) => (numeric && !isNaN(a.key) && !isNaN(b.key) ? a.key - b.key : compareCells(a.label, b.label)));
  const total = gs.length;
  let dropped = 0;
  const cap = MAX_CATS[spec.kind];
  let other: Acc[] | null = null;
  if (gs.length > cap) {
    dropped = gs.length - cap;
    if (spec.kind === 'pie') {
      // A pie must add up to the whole, so the smallest slices fold into one.
      const sorted = [...gs].sort((a, b) => (val(b.acc[0]) ?? 0) - (val(a.acc[0]) ?? 0));
      const keep = new Set(sorted.slice(0, cap - 1));
      other = ys.map((_, j) => sorted.slice(cap - 1).reduce<Acc>((o, g) => ({ sum: o.sum + g.acc[j].sum, n: o.n + g.acc[j].n, min: Math.min(o.min, g.acc[j].min), max: Math.max(o.max, g.acc[j].max) }), { sum: 0, n: 0, min: Infinity, max: -Infinity }));
      gs = gs.filter((g) => keep.has(g));
      dropped = 0;
    } else gs = gs.slice(0, cap);
  }
  const labels = gs.map((g) => g.label);
  const series = ys.map((c, j) => ({ name: c < 0 ? 'Rows' : t.headers[c], values: gs.map((g) => val(g.acc[j])) }));
  if (other) {
    labels.push(`Other (${total - gs.length})`);
    series.forEach((s, j) => s.values.push(val(other![j])));
  }
  const xs = spec.kind === 'line' && numeric && gs.every((g) => !isNaN(g.key)) ? gs.map((g) => g.key) : null;
  return { ...base, labels, xs, series, points: [], dropped, total };
}

/* ---------- drawing ---------- */

// Categorical hues in a fixed order, stepped for each surface (checked for colour-blind separation).
const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};
const INK = {
  light: { surface: '#ffffff', ink: '#191919', ink2: '#666666', grid: '#e7e7e7', axis: '#c2c2c2' },
  dark: { surface: '#191c1f', ink: '#efefef', ink2: '#9c9c9c', grid: '#303030', axis: '#474747' },
};
export const seriesColor = (i: number, dark: boolean) => SERIES[dark ? 'dark' : 'light'][i % 8];

export interface DrawOpts {
  width: number;
  dark: boolean;
  transparent: boolean;
  title: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = 'system-ui, -apple-system, &quot;Segoe UI&quot;, Roboto, sans-serif';
/** Rough text width for layout (system sans, ~0.56em per character). */
const tw = (s: string, size: number) => [...s].length * size * 0.56;
const clip = (s: string, size: number, max: number) => {
  if (tw(s, size) <= max) return s;
  const n = Math.max(1, Math.floor(max / (size * 0.56)) - 1);
  return `${[...s].slice(0, n).join('')}…`;
};

export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (lo === hi) [lo, hi] = lo === 0 ? [0, 1] : [Math.min(0, lo), Math.max(0, hi)];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  if (out[out.length - 1] < hi) out.push(+(out[out.length - 1] + step).toPrecision(12));
  return out;
}
export function fmtValue(n: number | null): string {
  if (n === null) return '–';
  return n.toLocaleString('en', { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 });
}
const tickFmt = (ticks: number[]) => {
  const big = Math.max(...ticks.map(Math.abs)) >= 10000;
  const f = big ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }) : new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
  return (v: number) => f.format(v);
};
const dateLabel = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The chart as a standalone SVG: the same text is shown on screen and saved. */
export function drawChart(d: ChartData, o: DrawOpts): { svg: string; height: number } {
  const c = INK[o.dark ? 'dark' : 'light'];
  const col = (i: number) => seriesColor(i, o.dark);
  const W = o.width;
  const parts: string[] = [];
  let top = 16;
  if (o.title) {
    parts.push(`<text x="16" y="${top + 14}" font-size="15" font-weight="600" fill="${c.ink}">${esc(clip(o.title, 15, W - 32))}</text>`);
    top += 30;
  }
  const names = d.kind === 'scatter' ? d.points.map((p) => p.name) : d.kind === 'pie' ? [] : d.series.map((s) => s.name);
  if (names.length > 1) {
    // Legend: a swatch beside each name, in series order; text stays in the text ink.
    let x = 16;
    let y = top + 10;
    names.forEach((n, i) => {
      const label = clip(n, 12, 180);
      const w = 14 + tw(label, 12) + 16;
      if (x + w > W - 16 && x > 16) [x, y] = [16, y + 20];
      parts.push(`<g data-legend="${esc(n)}"><rect x="${x}" y="${y - 5}" width="10" height="10" rx="2" fill="${col(i)}"/><text x="${x + 14}" y="${y + 4}" font-size="12" fill="${c.ink2}">${esc(label)}</text></g>`);
      x += w;
    });
    top = y + 20;
  }
  let height = 0;
  if (d.kind === 'bar') height = drawBars(d, o, parts, top, c, col);
  else if (d.kind === 'line') height = drawLines(d, o, parts, top, c, col);
  else if (d.kind === 'pie') height = drawPie(d, o, parts, top, c, col);
  else height = drawScatter(d, o, parts, top, c, col);
  const bg = o.transparent ? '' : `<rect width="100%" height="100%" fill="${c.surface}"/>`;
  const style = `<style>.hit .xh{opacity:0}.hit:hover .xh{opacity:1}.mk{transition:opacity .1s}.hit:hover .mk,.mk:hover{opacity:.8}</style>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" font-family="${FONT}" role="img" aria-label="${esc(o.title || `${d.yName} by ${d.xName}`)}">${style}${bg}${parts.join('')}</svg>`, height };
}

type Ink = (typeof INK)['light'];

function drawBars(d: ChartData, o: DrawOpts, p: string[], top: number, c: Ink, col: (i: number) => string): number {
  const n = d.labels.length;
  const k = d.series.length;
  const thick = k === 1 ? 20 : Math.max(6, Math.min(14, Math.floor(36 / k)));
  const band = k * thick + (k - 1) * 2 + 12;
  const all = d.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const fmt = tickFmt(ticks);
  const labelW = Math.min(200, Math.max(40, ...d.labels.map((l) => tw(l, 12))) + 8);
  const tipRoom = k === 1 ? Math.max(...all.map((v) => tw(fmtValue(v), 12))) + 12 : 8;
  const left = 16 + labelW;
  const right = W(o) - 16 - tipRoom;
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const sx = (v: number) => left + ((v - lo) / (hi - lo || 1)) * (right - left);
  const plotTop = top + 6;
  const plotH = n * band;
  for (const t of ticks) {
    const x = sx(t);
    p.push(`<line x1="${x}" x2="${x}" y1="${plotTop}" y2="${plotTop + plotH}" stroke="${t === 0 ? c.axis : c.grid}" stroke-width="1"/>`);
    p.push(`<text x="${x}" y="${plotTop + plotH + 16}" font-size="11" fill="${c.ink2}" text-anchor="middle" style="font-variant-numeric:tabular-nums">${esc(fmt(t))}</text>`);
  }
  const zero = sx(0);
  d.labels.forEach((label, i) => {
    const y0 = plotTop + i * band + 6;
    p.push(`<text x="${left - 8}" y="${y0 + (band - 12) / 2 + 4}" font-size="12" fill="${c.ink}" text-anchor="end">${esc(clip(label, 12, labelW - 8))}</text>`);
    d.series.forEach((s, j) => {
      const v = s.values[i];
      if (v === null) return;
      const y = y0 + j * (thick + 2);
      const x1 = sx(v);
      const len = Math.abs(x1 - zero);
      const r = Math.min(4, thick / 2, len);
      const dir = v >= 0 ? 1 : -1;
      // Rounded at the value end, square at the baseline.
      const path = len < 0.5 ? '' : `M${zero} ${y}H${x1 - dir * r}A${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${x1} ${y + r}V${y + thick - r}A${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${x1 - dir * r} ${y + thick}H${zero}Z`;
      const tip = `${label}\n${s.name}: ${fmtValue(v)}`;
      p.push(`<g class="hit" data-tip="${esc(tip)}"><rect x="${left - labelW}" y="${y - 1}" width="${right - left + labelW + tipRoom}" height="${thick + 2}" fill="transparent"/>${path ? `<path class="mk" d="${path}" fill="${col(j)}"/>` : ''}</g>`);
      if (k === 1) p.push(`<text x="${v >= 0 ? x1 + 6 : x1 - 6}" y="${y + thick / 2 + 4}" font-size="12" fill="${c.ink2}" text-anchor="${v >= 0 ? 'start' : 'end'}" style="font-variant-numeric:tabular-nums" pointer-events="none">${esc(fmtValue(v))}</text>`);
    });
  });
  return plotTop + plotH + 30;
}
const W = (o: DrawOpts) => o.width;

function drawLines(d: ChartData, o: DrawOpts, p: string[], top: number, c: Ink, col: (i: number) => string): number {
  const n = d.labels.length;
  const H = 300;
  const all = d.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(...all, 0));
  const fmt = tickFmt(ticks);
  const left = 16 + Math.max(...ticks.map((t) => tw(fmt(t), 11))) + 8;
  const k = d.series.length;
  // Name at the end of each line when there are few lines and they don't crowd each other.
  const ends = d.series.map((s, j) => ({ j, v: [...s.values].reverse().find((v) => v !== null) ?? null }));
  const right0 = o.width - 16;
  const plotTop = top + 8;
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const sy = (v: number) => plotTop + H - ((v - lo) / (hi - lo || 1)) * H;
  const endYs = ends.filter((e) => e.v !== null).map((e) => sy(e.v!)).sort((a, b) => a - b);
  const direct = k >= 2 && k <= 4 && endYs.every((y, i) => !i || y - endYs[i - 1] >= 14);
  const right = right0 - (direct ? Math.min(140, Math.max(...d.series.map((s) => tw(s.name, 12))) + 14) : 0);
  const xs = d.xs;
  const x0 = xs ? Math.min(...xs) : 0;
  const x1 = xs ? Math.max(...xs) : Math.max(1, n - 1);
  const sx = (i: number) => (n === 1 ? (left + right) / 2 : left + (((xs ? xs[i] : i) - x0) / (x1 - x0 || 1)) * (right - left));
  for (const t of ticks) {
    const y = sy(t);
    p.push(`<line x1="${left}" x2="${right}" y1="${y}" y2="${y}" stroke="${t === 0 ? c.axis : c.grid}" stroke-width="1"/>`);
    p.push(`<text x="${left - 8}" y="${y + 4}" font-size="11" fill="${c.ink2}" text-anchor="end" style="font-variant-numeric:tabular-nums">${esc(fmt(t))}</text>`);
  }
  // About six x labels, evenly spread.
  const want = Math.max(2, Math.min(n, Math.floor((right - left) / 110)));
  const seen = new Set<number>();
  for (let q = 0; q < want; q++) {
    const i = n === 1 ? 0 : Math.round((q / (want - 1)) * (n - 1));
    if (seen.has(i)) continue;
    seen.add(i);
    const label = d.xType === 'date' && xs ? dateLabel(xs[i]) : d.labels[i];
    const anchor = n === 1 ? 'middle' : q === 0 ? 'start' : q === want - 1 ? 'end' : 'middle';
    p.push(`<text x="${sx(i)}" y="${plotTop + H + 18}" font-size="11" fill="${c.ink2}" text-anchor="${anchor}">${esc(clip(label, 11, 120))}</text>`);
  }
  const dots = n <= 24;
  d.series.forEach((s, j) => {
    let path = '';
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      path += `${pen ? 'L' : 'M'}${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`;
      pen = true;
    });
    p.push(`<path d="${path}" fill="none" stroke="${col(j)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    s.values.forEach((v, i) => {
      const last = i === s.values.length - 1 || s.values.slice(i + 1).every((x) => x === null);
      if (v !== null && (dots || last)) p.push(`<circle cx="${sx(i)}" cy="${sy(v)}" r="4" fill="${col(j)}" stroke="${c.surface}" stroke-width="2"/>`);
    });
    if (direct && ends[j].v !== null) p.push(`<text x="${right + 10}" y="${sy(ends[j].v!) + 4}" font-size="12" fill="${c.ink}">${esc(clip(s.name, 12, 130))}</text>`);
  });
  if (k === 1 && ends[0].v !== null) {
    const i = s0last(d.series[0].values);
    p.push(`<text x="${Math.min(sx(i), right - 4)}" y="${sy(ends[0].v!) - 10}" font-size="12" fill="${c.ink2}" text-anchor="end" style="font-variant-numeric:tabular-nums">${esc(fmtValue(ends[0].v))}</text>`);
  }
  // Hover: a crosshair and every series' value at the nearest x.
  for (let i = 0; i < n; i++) {
    const a = i ? (sx(i - 1) + sx(i)) / 2 : left - 4;
    const b = i < n - 1 ? (sx(i) + sx(i + 1)) / 2 : right + 4;
    const label = d.xType === 'date' && xs ? dateLabel(xs[i]) : d.labels[i];
    const tip = [label, ...d.series.map((s) => `${s.name}: ${fmtValue(s.values[i])}`)].join('\n');
    p.push(`<g class="hit" data-tip="${esc(tip)}"><rect x="${a}" y="${plotTop}" width="${Math.max(1, b - a)}" height="${H}" fill="transparent"/><line class="xh" x1="${sx(i)}" x2="${sx(i)}" y1="${plotTop}" y2="${plotTop + H}" stroke="${c.ink2}" stroke-width="1" pointer-events="none"/></g>`);
  }
  return plotTop + H + 32;
}
const s0last = (vs: (number | null)[]) => {
  for (let i = vs.length - 1; i >= 0; i--) if (vs[i] !== null) return i;
  return 0;
};

function drawPie(d: ChartData, o: DrawOpts, p: string[], top: number, c: Ink, col: (i: number) => string): number {
  const vals = d.series[0]?.values.map((v) => Math.max(0, v ?? 0)) ?? [];
  const sum = vals.reduce((a, b) => a + b, 0);
  const R = 120;
  const r = R * 0.6;
  const narrow = o.width < 520;
  const cx = narrow ? o.width / 2 : 16 + R + 8;
  const cy = top + R + 8;
  let a = -Math.PI / 2;
  const pt = (ang: number, rad: number) => `${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  vals.forEach((v, i) => {
    if (!v || !sum) return;
    const da = (v / sum) * Math.PI * 2;
    const b = a + da;
    const large = da > Math.PI ? 1 : 0;
    const path = da >= Math.PI * 2 - 1e-6 ? `M${pt(a, R)}A${R} ${R} 0 1 1 ${pt(a + Math.PI, R)}A${R} ${R} 0 1 1 ${pt(a, R)}M${pt(a, r)}A${r} ${r} 0 1 0 ${pt(a + Math.PI, r)}A${r} ${r} 0 1 0 ${pt(a, r)}Z` : `M${pt(a, R)}A${R} ${R} 0 ${large} 1 ${pt(b, R)}L${pt(b, r)}A${r} ${r} 0 ${large} 0 ${pt(a, r)}Z`;
    const tip = `${d.labels[i]}\n${fmtValue(v)} · ${((v / sum) * 100).toFixed(1)}%`;
    p.push(`<g class="hit" data-tip="${esc(tip)}"><path class="mk" d="${path}" fill="${col(i)}" stroke="${c.surface}" stroke-width="2" stroke-linejoin="round" fill-rule="evenodd"/></g>`);
    a = b;
  });
  p.push(`<text x="${cx}" y="${cy + 2}" font-size="22" font-weight="600" fill="${c.ink}" text-anchor="middle">${esc(fmtValue(sum))}</text>`);
  p.push(`<text x="${cx}" y="${cy + 20}" font-size="11" fill="${c.ink2}" text-anchor="middle">${esc(clip(d.series[0]?.name === 'Rows' ? 'rows' : (d.series[0]?.name ?? ''), 11, r * 1.6))}</text>`);
  // Legend beside the ring (below it on narrow screens), largest first as drawn.
  const lx = narrow ? 24 : cx + R + 32;
  let ly = narrow ? cy + R + 28 : cy - (vals.length * 22) / 2 + 8;
  const maxW = Math.min(280, o.width - lx - 16);
  vals.forEach((v, i) => {
    const pct = sum ? `${((v / sum) * 100).toFixed(1)}%` : '';
    p.push(`<g data-legend="${esc(d.labels[i])}"><rect x="${lx}" y="${ly - 9}" width="10" height="10" rx="2" fill="${col(i)}"/><text x="${lx + 16}" y="${ly}" font-size="12" fill="${c.ink}">${esc(clip(d.labels[i], 12, maxW - 70))}</text><text x="${lx + maxW}" y="${ly}" font-size="12" fill="${c.ink2}" text-anchor="end" style="font-variant-numeric:tabular-nums">${pct}</text></g>`);
    ly += 22;
  });
  return Math.max(cy + R + 16, ly + (narrow ? 4 : 0));
}

function drawScatter(d: ChartData, o: DrawOpts, p: string[], top: number, c: Ink, col: (i: number) => string): number {
  const H = 320;
  const pts = d.points.flatMap((s) => s.pts);
  if (!pts.length) return top + 40;
  const date = d.xType === 'date';
  const xt = date ? null : niceTicks(Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.x)));
  const yt = niceTicks(Math.min(...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.y)));
  const fy = tickFmt(yt);
  const fx = xt ? tickFmt(xt) : dateLabel;
  const left = 16 + Math.max(...yt.map((t) => tw(fy(t), 11))) + 8;
  const right = o.width - 24;
  const plotTop = top + 8;
  const [xlo, xhi] = xt ? [xt[0], xt[xt.length - 1]] : [Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.x))];
  const sx = (v: number) => left + ((v - xlo) / (xhi - xlo || 1)) * (right - left);
  const sy = (v: number) => plotTop + H - ((v - yt[0]) / (yt[yt.length - 1] - yt[0] || 1)) * H;
  for (const t of yt) {
    p.push(`<line x1="${left}" x2="${right}" y1="${sy(t)}" y2="${sy(t)}" stroke="${t === 0 ? c.axis : c.grid}" stroke-width="1"/>`);
    p.push(`<text x="${left - 8}" y="${sy(t) + 4}" font-size="11" fill="${c.ink2}" text-anchor="end" style="font-variant-numeric:tabular-nums">${esc(fy(t))}</text>`);
  }
  const xticks = xt ?? Array.from({ length: 5 }, (_, i) => xlo + ((xhi - xlo) * i) / 4);
  xticks.forEach((t, i) => {
    p.push(`<line x1="${sx(t)}" x2="${sx(t)}" y1="${plotTop}" y2="${plotTop + H}" stroke="${c.grid}" stroke-width="1"/>`);
    p.push(`<text x="${sx(t)}" y="${plotTop + H + 18}" font-size="11" fill="${c.ink2}" text-anchor="${i === 0 ? 'start' : i === xticks.length - 1 ? 'end' : 'middle'}" style="font-variant-numeric:tabular-nums">${esc(fx(t))}</text>`);
  });
  p.push(`<text x="${right}" y="${plotTop + H + 34}" font-size="11" fill="${c.ink2}" text-anchor="end">${esc(d.xName)} →</text>`);
  d.points.forEach((s, j) => {
    // Very large files: an even sample keeps the picture and the page fast.
    const step = Math.max(1, Math.ceil(s.pts.length / 4000));
    for (let i = 0; i < s.pts.length; i += step) {
      const q = s.pts[i];
      const tip = `Line ${q.row + 2}\n${d.xName}: ${date ? dateLabel(q.x) : fmtValue(q.x)}\n${s.name}: ${fmtValue(q.y)}`;
      p.push(`<circle class="mk" data-tip="${esc(tip)}" cx="${sx(q.x).toFixed(1)}" cy="${sy(q.y).toFixed(1)}" r="4" fill="${col(j)}" fill-opacity="0.85" stroke="${c.surface}" stroke-width="2"/>`);
    }
  });
  return plotTop + H + 44;
}
