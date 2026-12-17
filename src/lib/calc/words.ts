// Numbers in English words, in the international system (million, billion) or the Indian system
// (lakh, crore). Whole numbers use BigInt, so long numbers keep every digit.

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];

export type System = 'intl' | 'indian';
export type Case = 'lower' | 'title' | 'upper' | 'sentence';

export const CASES: { value: Case; label: string }[] = [
  { value: 'sentence', label: 'Sentence' },
  { value: 'lower', label: 'lower' },
  { value: 'title', label: 'Title' },
  { value: 'upper', label: 'UPPER' },
];

export interface WordOptions {
  system?: System;
  /** "one hundred and five" (British, Indian) rather than "one hundred five" (US). */
  and?: boolean;
  /** "twenty-one" rather than "twenty one". */
  hyphen?: boolean;
}

function under100(n: number, o: WordOptions): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}${o.hyphen === false ? ' ' : '-'}${ONES[n % 10]}` : t;
}

function under1000(n: number, o: WordOptions, lead: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) parts.push(((h || !lead) && o.and ? 'and ' : '') + under100(r, o));
  return parts.join(' ');
}

/** A whole number (0 or more) in words. */
export function intWords(n: bigint, o: WordOptions = {}): string {
  if (n === 0n) return 'zero';
  if (o.system === 'indian') return indian(n, o, true);
  const groups: number[] = [];
  let x = n;
  while (x > 0n) {
    groups.push(Number(x % 1000n));
    x /= 1000n;
  }
  if (groups.length > SCALES.length) throw new RangeError('That number is too long to say in words.');
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    // "one thousand and five": the "and" goes before a last group under 100.
    const lead = i !== 0 || parts.length === 0;
    parts.push(`${under1000(g, o, lead)}${SCALES[i] ? ` ${SCALES[i]}` : ''}`);
  }
  return parts.join(' ');
}

function indian(n: bigint, o: WordOptions, first: boolean): string {
  if (n >= 10_000_000n) {
    const crore = n / 10_000_000n;
    const rest = n % 10_000_000n;
    return `${indian(crore, o, first)} crore${rest ? ` ${indian(rest, o, false)}` : ''}`;
  }
  const v = Number(n);
  const parts: string[] = [];
  const lakh = Math.floor(v / 100000);
  const thousand = Math.floor((v % 100000) / 1000);
  const rest = v % 1000;
  if (lakh) parts.push(`${under100(lakh, o)} lakh`);
  if (thousand) parts.push(`${under100(thousand, o)} thousand`);
  if (rest) parts.push(under1000(rest, o, first && parts.length === 0));
  return parts.join(' ');
}

const ORD: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
/** "twenty-one" → "twenty-first". */
export function ordinalWords(words: string): string {
  return words.replace(/([a-z]+)$/, (w) => ORD[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`));
}

export function ordinalSuffix(n: bigint): string {
  const h = n % 100n;
  const t = n % 10n;
  return `${n}${h >= 11n && h <= 13n ? 'th' : t === 1n ? 'st' : t === 2n ? 'nd' : t === 3n ? 'rd' : 'th'}`;
}

export function applyCase(s: string, c: Case): string {
  if (c === 'upper') return s.toUpperCase();
  if (c === 'title') return s.replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(And|Only)\b/g, (w) => (w === 'And' ? 'and' : w)).replace(/^and/, 'And');
  if (c === 'sentence') return s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}

export interface ParsedNum {
  neg: boolean;
  int: bigint;
  /** Digits after the point, as typed. */
  frac: string;
}

/** Reads "−1,23,456.70" or "1e6" into exact parts. */
export function parseExact(text: string): ParsedNum | undefined {
  let s = text.trim().replace(/[\s,_']/g, '').replace(/^−/, '-');
  if (!s) return undefined;
  const e = /^([-+]?)(\d*)(?:\.(\d*))?e([-+]?\d+)$/i.exec(s);
  if (e) {
    const digits = (e[2] || '0') + (e[3] ?? '');
    const point = (e[2] || '0').length + Number(e[4]);
    if (point > 400 || point < -400) return undefined;
    const padded = point > digits.length ? digits.padEnd(point, '0') : point < 0 ? '0'.repeat(-point) + digits : digits;
    const at = Math.max(point, 0);
    s = `${e[1]}${padded.slice(0, at) || '0'}.${padded.slice(at)}`;
  }
  const m = /^([-+]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[2] && !m[3])) return undefined;
  return { neg: m[1] === '-', int: BigInt(m[2] || '0'), frac: (m[3] ?? '').replace(/0+$/, '') };
}

/** Full words for a number with optional decimals: "minus twelve point zero five". */
export function numberWords(p: ParsedNum, o: WordOptions = {}): string {
  let w = intWords(p.int, o);
  if (p.frac) w += ` point ${[...p.frac].map((d) => ONES[Number(d)]).join(' ')}`;
  return (p.neg && (p.int !== 0n || p.frac) ? 'minus ' : '') + w;
}

export interface Money {
  code: string;
  symbol: string;
  main: [string, string];
  sub: [string, string];
  system: System;
  and: boolean;
}

export const MONEY: Money[] = [
  { code: 'INR', symbol: '₹', main: ['rupee', 'rupees'], sub: ['paisa', 'paise'], system: 'indian', and: false },
  { code: 'USD', symbol: '$', main: ['dollar', 'dollars'], sub: ['cent', 'cents'], system: 'intl', and: false },
  { code: 'EUR', symbol: '€', main: ['euro', 'euros'], sub: ['cent', 'cents'], system: 'intl', and: false },
  { code: 'GBP', symbol: '£', main: ['pound', 'pounds'], sub: ['penny', 'pence'], system: 'intl', and: true },
  { code: 'AED', symbol: 'AED', main: ['dirham', 'dirhams'], sub: ['fils', 'fils'], system: 'intl', and: false },
];

export type MoneyStyle = 'words' | 'cheque';

/** Splits an amount into whole units and hundredths, rounding half up. */
export function splitAmount(p: ParsedNum): { main: bigint; sub: number; rounded: boolean } {
  const f = (p.frac + '000').slice(0, 3);
  let sub = Number(f.slice(0, 2));
  let main = p.int;
  const rounded = p.frac.length > 2;
  if (Number(f[2]) >= 5) sub += 1;
  if (sub === 100) {
    main += 1n;
    sub = 0;
  }
  return { main, sub, rounded };
}

/**
 * The amount in words.
 *  words:  "rupees one lakh twenty thousand and fifty paise only" (INR puts the currency first, as cheques do)
 *  cheque: "one thousand two hundred thirty-four and 56/100 dollars"
 */
export function amountWords(p: ParsedNum, m: Money, style: MoneyStyle, only: boolean, systemOverride?: System): string {
  const { main, sub } = splitAmount(p);
  const o: WordOptions = { system: systemOverride ?? m.system, and: m.and };
  const mainW = intWords(main, o);
  const unit = main === 1n ? m.main[0] : m.main[1];
  let s: string;
  if (style === 'cheque') {
    s = `${mainW} and ${String(sub).padStart(2, '0')}/100 ${m.main[1]}`;
  } else if (m.code === 'INR') {
    s = `${unit} ${mainW}${sub ? ` and ${intWords(BigInt(sub), o)} ${sub === 1 ? m.sub[0] : m.sub[1]}` : ''}`;
  } else {
    s = `${mainW} ${unit}${sub ? ` and ${intWords(BigInt(sub), o)} ${sub === 1 ? m.sub[0] : m.sub[1]}` : ''}`;
  }
  if (p.neg && (main || sub)) s = `minus ${s}`;
  return only ? `${s} only` : s;
}

/** Figures for the cheque box: "1,23,456.78". */
export function amountFigures(p: ParsedNum, system: System): string {
  const { main, sub } = splitAmount(p);
  const digits = main.toString();
  let grouped: string;
  if (system === 'indian' && digits.length > 3) {
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${last3}`;
  } else grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${p.neg ? '−' : ''}${grouped}.${String(sub).padStart(2, '0')}`;
}
