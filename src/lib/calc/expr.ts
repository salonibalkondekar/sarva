// A small, safe maths reader: no eval, only numbers, operators, brackets, constants and known functions.
// Shared by number fields (so "12*3" or "1,250" works anywhere) and the scientific calculator.

export interface ExprOptions {
  /** 1,234,567 reads as one number. Off in the calculator, where commas separate function arguments. */
  grouping?: boolean;
  angle?: 'deg' | 'rad' | 'grad';
  /** The previous answer, for "ans". */
  ans?: number;
  vars?: Record<string, number>;
}

export class ExprError extends Error {
  expected = true;
  at: number;
  constructor(message: string, at = -1) {
    super(message);
    this.at = at;
  }
}

type Tok = { t: 'num'; v: number; at: number } | { t: 'id'; v: string; at: number } | { t: 'op'; v: string; at: number };

const OPS = ['**', '×', '÷', '−', '+', '-', '*', '/', '^', '%', '(', ')', ',', '!', '√', 'π', '²', '³', '·'];

function lex(src: string, grouping: boolean): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const num = grouping ? /^(?:\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i : /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c) || c === '_') {
      i++;
      continue;
    }
    const rest = src.slice(i);
    const m = num.exec(rest);
    if (m) {
      out.push({ t: 'num', v: Number(m[0].replace(/,/g, '')), at: i });
      i += m[0].length;
      continue;
    }
    const id = /^[a-zA-Zα-ωΑ-Ω][a-zA-Z0-9α-ω]*/.exec(rest);
    if (id) {
      out.push({ t: 'id', v: id[0], at: i });
      i += id[0].length;
      continue;
    }
    const op = OPS.find((o) => rest.startsWith(o));
    if (!op) throw new ExprError(`“${c}” isn’t something I can calculate with.`, i);
    const norm = op === '**' ? '^' : op === '×' || op === '·' ? '*' : op === '÷' ? '/' : op === '−' ? '-' : op;
    if (op === 'π') out.push({ t: 'id', v: 'pi', at: i });
    else if (op === '²' || op === '³') out.push({ t: 'op', v: '^', at: i }, { t: 'num', v: op === '²' ? 2 : 3, at: i });
    else out.push({ t: 'op', v: norm, at: i });
    i += op.length;
  }
  return out;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isFinite(n)) throw new ExprError('Factorial needs a number that is 0 or more.');
  if (Number.isInteger(n)) {
    if (n > 170) return Infinity;
    let r = 1;
    for (let k = 2; k <= n; k++) r *= k;
    return r;
  }
  return gamma(n + 1);
}

/** Lanczos approximation, good to about 15 digits. */
export function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}

const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, π: Math.PI };

/** Rounds away float noise near whole numbers in trig: sin(180°) is 0, not 1.2e-16. */
const clean = (x: number) => (Math.abs(x) < 1e-15 ? 0 : Math.abs(x - Math.round(x)) < 1e-15 ? Math.round(x) : x);

function fns(angle: ExprOptions['angle']): Record<string, (...a: number[]) => number> {
  const k = angle === 'deg' ? Math.PI / 180 : angle === 'grad' ? Math.PI / 200 : 1;
  return {
    sin: (x) => clean(Math.sin(x * k)),
    cos: (x) => clean(Math.cos(x * k)),
    tan: (x) => {
      const c = Math.cos(x * k);
      if (Math.abs(c) < 1e-15) throw new ExprError('tan is undefined there.');
      return clean(Math.sin(x * k) / c);
    },
    asin: (x) => Math.asin(x) / k,
    acos: (x) => Math.acos(x) / k,
    atan: (x) => Math.atan(x) / k,
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    asinh: Math.asinh,
    acosh: Math.acosh,
    atanh: Math.atanh,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    root: (x, n) => (x < 0 && n % 2 === 1 ? -((-x) ** (1 / n)) : x ** (1 / n)),
    ln: Math.log,
    log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)),
    log10: Math.log10,
    log2: Math.log2,
    exp: Math.exp,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
    sign: Math.sign,
    min: Math.min,
    max: Math.max,
    mod: (a, b) => ((a % b) + b) % b,
    fact: factorial,
    gamma,
    nCr: (n, r) => Math.round(factorial(n) / (factorial(r) * factorial(n - r))),
    nPr: (n, r) => Math.round(factorial(n) / factorial(n - r)),
    hypot: Math.hypot,
  };
}

export const FUNCTION_NAMES = Object.keys(fns('rad'));

/** Evaluates an expression. Throws ExprError with a plain message when it can't. */
export function evaluate(src: string, o: ExprOptions = {}): number {
  const toks = lex(src, !!o.grouping);
  if (!toks.length) throw new ExprError('Type a number or a sum.');
  const F = fns(o.angle ?? 'rad');
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek().v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError(v === ')' ? 'A bracket is not closed.' : `Expected “${v}”.`, peek()?.at ?? src.length);
    p++;
  };

  // expr := term (('+'|'-') term)*
  const expr = (): number => {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  // term := unary (('*'|'/'|implicit) unary)*
  const term = (): number => {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = toks[p++].v;
        const r = unary();
        if (op === '/' && r === 0) throw new ExprError('Can’t divide by zero.');
        v = op === '*' ? v * r : v / r;
      } else if (peek() && (peek().t === 'num' || peek().t === 'id' || isOp('(') || isOp('√'))) {
        v *= unary(); // 2pi, 3(4+1), 2√9
      } else return v;
    }
  };
  const unary = (): number => {
    if (isOp('-')) {
      p++;
      return -unary();
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  };
  // power := postfix ('^' unary)?   (right-assoc, and -2^2 = -4)
  const power = (): number => {
    const b = postfix();
    if (isOp('^')) {
      p++;
      return b ** unary();
    }
    return b;
  };
  const postfix = (): number => {
    let v = atom();
    for (;;) {
      if (isOp('!')) {
        p++;
        v = factorial(v);
      } else if (isOp('%')) {
        // 50% → 0.5; "200 + 10%" is handled as 10% of 200 below in term context is too clever; keep plain percent.
        p++;
        v = v / 100;
      } else return v;
    }
  };
  const atom = (): number => {
    const t = peek();
    if (!t) throw new ExprError('The sum ends too soon.', src.length);
    if (t.t === 'num') {
      p++;
      return t.v;
    }
    if (isOp('(')) {
      p++;
      const v = expr();
      expect(')');
      return v;
    }
    if (isOp('√')) {
      p++;
      return Math.sqrt(postfix());
    }
    if (t.t === 'id') {
      p++;
      const name = t.v;
      const lower = name.toLowerCase();
      if (lower === 'ans') return o.ans ?? 0;
      if (o.vars && name in o.vars) return o.vars[name];
      const fn = F[name] ?? F[lower];
      if (fn) {
        if (isOp('(')) {
          p++;
          const args = [expr()];
          while (isOp(',')) {
            p++;
            args.push(expr());
          }
          expect(')');
          return fn(...args);
        }
        // sin 30 / ln 2: one argument without brackets
        return fn(power());
      }
      if (lower in CONST) return CONST[lower];
      throw new ExprError(`I don’t know “${name}”.`, t.at);
    }
    throw new ExprError(`“${t.v}” is in the wrong place.`, t.at);
  };

  const v = expr();
  if (p < toks.length) throw new ExprError(toks[p].v === ')' ? 'There is a closing bracket too many.' : `“${toks[p].v}” is in the wrong place.`, toks[p].at);
  if (Number.isNaN(v)) throw new ExprError('That has no real answer.');
  return v;
}

/** For number fields: a plain number, a grouped number, or a small sum. Undefined if it isn't one. */
export function readNumber(text: string): number | undefined {
  const s = text.trim();
  if (!s) return undefined;
  const plain = s.replace(/,/g, '');
  if (/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(plain) && (!s.includes(',') || /^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s))) return Number(plain);
  try {
    const v = evaluate(s, { grouping: true });
    return Number.isFinite(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

const SUFFIX: Record<string, number> = { k: 1e3, thousand: 1e3, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

/** Money fields: also "5L", "2.5 lakh", "1cr", "10k", "1.2m". */
export function readAmount(text: string): number | undefined {
  const m = /^\s*([-+]?[\d,]*\.?\d+)\s*([a-z]+)\s*$/i.exec(text);
  if (m && SUFFIX[m[2].toLowerCase()] !== undefined) {
    const n = readNumber(m[1]);
    return n === undefined ? undefined : n * SUFFIX[m[2].toLowerCase()];
  }
  return readNumber(text.replace(/^\s*[₹$€£]\s*/, ''));
}
