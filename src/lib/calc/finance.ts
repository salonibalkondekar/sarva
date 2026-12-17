// Money maths. Monthly steps throughout, so lump sums, monthly deposits and loans all share one clock.

export interface YearRow {
  year: number;
  /** Everything paid in so far (start amount + deposits). */
  paid: number;
  /** Growth so far. */
  growth: number;
  balance: number;
}

/** Monthly rate that matches `n` compoundings a year at nominal annual rate r (0.08 = 8%). */
export const monthlyRate = (r: number, n: number) => (n === 12 ? r / 12 : (1 + r / n) ** (n / 12) - 1);

/**
 * A start amount growing at r with n compoundings a year, plus an optional deposit every month
 * (at the end of each month, the usual convention for savings).
 */
export function compound(start: number, r: number, years: number, n: number, monthly = 0, stepUp = 0): YearRow[] {
  const i = monthlyRate(r, n);
  const months = Math.round(years * 12);
  const rows: YearRow[] = [];
  let bal = start;
  let paid = start;
  let dep = monthly;
  for (let m = 1; m <= months; m++) {
    bal = bal * (1 + i) + dep;
    paid += dep;
    if (m % 12 === 0 || m === months) {
      rows.push({ year: m / 12, paid, growth: bal - paid, balance: bal });
      if (m % 12 === 0) dep *= 1 + stepUp;
    }
  }
  return rows;
}

/**
 * SIP: a fixed amount at the start of every month (annuity due), monthly rate r/12,
 * matching how Indian fund houses and AMFI calculators show it. stepUp raises the amount each year.
 */
export function sip(monthly: number, r: number, years: number, stepUp = 0): YearRow[] {
  const i = r / 12;
  const months = Math.round(years * 12);
  const rows: YearRow[] = [];
  let bal = 0;
  let paid = 0;
  let dep = monthly;
  for (let m = 1; m <= months; m++) {
    bal = (bal + dep) * (1 + i);
    paid += dep;
    if (m % 12 === 0 || m === months) {
      rows.push({ year: m / 12, paid, growth: bal - paid, balance: bal });
      if (m % 12 === 0) dep *= 1 + stepUp;
    }
  }
  return rows;
}

/** Monthly payment for a loan (EMI). */
export function payment(principal: number, r: number, months: number): number {
  const i = r / 12;
  if (months <= 0) return NaN;
  if (i === 0) return principal / months;
  const f = (1 + i) ** months;
  return (principal * i * f) / (f - 1);
}

export interface PayRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  extra: number;
  balance: number;
}

/** The full schedule, with an optional extra payment every month that goes straight to the balance. */
export function amortize(principal: number, r: number, months: number, extra = 0): { rows: PayRow[]; emi: number; interest: number } {
  const emi = payment(principal, r, months);
  const i = r / 12;
  const rows: PayRow[] = [];
  let bal = principal;
  let interest = 0;
  for (let m = 1; m <= months && bal > 0.005; m++) {
    const int = bal * i;
    let princ = Math.min(emi - int, bal);
    let ex = Math.min(extra, bal - princ);
    if (ex < 0) ex = 0;
    bal -= princ + ex;
    if (bal < 0.005) bal = 0;
    interest += int;
    rows.push({ month: m, payment: int + princ, principal: princ, interest: int, extra: ex, balance: bal });
    princ = 0;
  }
  return { rows, emi, interest };
}

/** Per-year totals of a schedule. */
export function byYear(rows: PayRow[]): { year: number; principal: number; interest: number; extra: number; balance: number }[] {
  const out: { year: number; principal: number; interest: number; extra: number; balance: number }[] = [];
  for (const r of rows) {
    const y = Math.ceil(r.month / 12);
    let row = out[y - 1];
    if (!row) row = out[y - 1] = { year: y, principal: 0, interest: 0, extra: 0, balance: 0 };
    row.principal += r.principal;
    row.interest += r.interest;
    row.extra += r.extra;
    row.balance = r.balance;
  }
  return out;
}

export const cagr = (start: number, end: number, years: number) => (end / start) ** (1 / years) - 1;

/** Monthly saving (end of month) to reach `goal` from `now` in `months` at annual return r. */
export function savingFor(goal: number, now: number, r: number, months: number): number {
  const i = r / 12;
  if (months <= 0) return NaN;
  const grown = now * (1 + i) ** months;
  if (i === 0) return (goal - grown) / months;
  return ((goal - grown) * i) / ((1 + i) ** months - 1);
}
