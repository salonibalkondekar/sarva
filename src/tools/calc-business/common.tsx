import type { ReactNode } from 'react';
import { fmtNum } from '../../lib/calc/format.ts';

export { useMoney, pct, ok } from '../calc-finance/common.tsx';

/** "4.25×" */
export const times = (v: number, places = 2) => (Number.isFinite(v) ? `${fmtNum(v, { places })}×` : '—');
export const num = (v: number, places = 0) => (Number.isFinite(v) ? fmtNum(v, { places }) : '—');
/** Any non-negative finite number. */
export const pos = (...xs: number[]) => xs.every((x) => Number.isFinite(x) && x >= 0);

/** A short line under the answer when the inputs can't give one. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p className="card m-0 p-3.5 text-[13.5px] text-danger" role="alert" data-problem>
      {children}
    </p>
  );
}

/** Normal distribution: P(Z ≤ z). */
export function normCdf(z: number): number {
  // Abramowitz and Stegun 7.1.26, accurate to about 1e-7.
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
