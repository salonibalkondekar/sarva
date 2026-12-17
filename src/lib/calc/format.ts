// Showing numbers: no float noise (0.1 + 0.2 shows 0.3), grouping in the reader's style, and
// scientific notation only for very large or very small values.

export type Grouping = 'auto' | 'intl' | 'indian' | 'none';

export interface NumFormat {
  /** Significant digits (default 12). */
  sig?: number;
  /** Most digits after the point, e.g. 2 for money. */
  places?: number;
  /** Always show this many digits after the point (money). */
  fixed?: number;
  grouping?: Grouping;
  sci?: 'auto' | 'always' | 'never';
}

const localeOf = (g: Grouping | undefined) => (g === 'indian' ? 'en-IN' : g === 'intl' ? 'en-US' : undefined);

/** Rounds to `sig` significant digits, removing binary noise. */
export function tidy(x: number, sig = 12): number {
  if (!Number.isFinite(x) || x === 0) return x;
  return Number(x.toPrecision(sig));
}

export function fmtNum(x: number, f: NumFormat = {}): string {
  if (Number.isNaN(x)) return '—';
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '−∞';
  const sig = f.sig ?? 12;
  const a = Math.abs(x);
  const sci = f.sci === 'always' || (f.sci !== 'never' && a !== 0 && (a >= 1e15 || a < 1e-6) && f.fixed === undefined);
  if (sci) {
    const [m, e] = tidy(x, sig).toExponential().split('e');
    const mant = Number(Number(m).toPrecision(Math.min(sig, 10)));
    return `${mant.toString().replace('-', '−')} × 10${sup(e.replace('+', ''))}`;
  }
  const v = f.fixed !== undefined ? x : tidy(x, sig);
  const opts: Intl.NumberFormatOptions = f.fixed !== undefined ? { minimumFractionDigits: f.fixed, maximumFractionDigits: f.fixed } : { maximumFractionDigits: Math.min(20, f.places ?? 20) };
  if (f.grouping === 'none') opts.useGrouping = false;
  return new Intl.NumberFormat(localeOf(f.grouping), opts).format(v).replace('-', '−');
}

/** The same value as plain text a spreadsheet or calculator can read back (no grouping, ASCII minus). */
export function plainNum(x: number, sig = 12): string {
  if (!Number.isFinite(x)) return String(x);
  const v = tidy(x, sig);
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e21 || a < 1e-6)) return v.toExponential().replace('e+', 'e');
  return v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (s: string) => [...s].map((c) => SUP[c] ?? c).join('');

export interface Currency {
  code: string;
  symbol: string;
  grouping: Grouping;
}

export const CURRENCIES: Currency[] = [
  { code: 'INR', symbol: '₹', grouping: 'indian' },
  { code: 'USD', symbol: '$', grouping: 'intl' },
  { code: 'EUR', symbol: '€', grouping: 'intl' },
  { code: 'GBP', symbol: '£', grouping: 'intl' },
  { code: 'AED', symbol: 'AED ', grouping: 'intl' },
];

export function money(x: number, c: Currency, places = 2): string {
  const neg = x < 0;
  const s = fmtNum(Math.abs(x), { fixed: places, grouping: c.grouping });
  return `${neg ? '−' : ''}${c.symbol}${s}`;
}
