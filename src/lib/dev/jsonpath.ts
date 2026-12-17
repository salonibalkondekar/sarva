// JSONPath (RFC 9535, plus the common older forms): $.a.b, ['k'], [0], [-1], [*], ..x,
// slices [1:5:2], unions [0,2,'k'], filters [?(@.price < 10 && @.tags)], =~ /regex/,
// and the functions length(), count(), match(), search(), value().

export type Seg = string | number;
export interface Hit {
  path: Seg[];
  value: unknown;
}

type Sel =
  | { k: 'name'; v: string }
  | { k: 'index'; v: number }
  | { k: 'all' }
  | { k: 'slice'; a: number | null; b: number | null; s: number | null }
  | { k: 'filter'; e: Expr };
interface Step {
  deep: boolean;
  sels: Sel[];
}
type Expr =
  | { k: 'or' | 'and'; a: Expr; b: Expr }
  | { k: 'not'; a: Expr }
  | { k: 'cmp'; op: string; a: Expr; b: Expr }
  | { k: 'path'; root: '@' | '$'; steps: Step[] }
  | { k: 'lit'; v: unknown }
  | { k: 're'; v: RegExp }
  | { k: 'fn'; name: string; args: Expr[] };

export class PathError extends Error {
  at: number;
  constructor(at: number, msg: string) {
    super(msg);
    this.at = at;
  }
}

class P {
  i = 0;
  constructor(public s: string) {}
  ws() {
    while (/\s/.test(this.s[this.i] ?? '')) this.i++;
  }
  peek(t: string) {
    this.ws();
    return this.s.startsWith(t, this.i);
  }
  eat(t: string) {
    if (this.peek(t)) {
      this.i += t.length;
      return true;
    }
    return false;
  }
  need(t: string) {
    if (!this.eat(t)) throw new PathError(this.i, `Expected “${t}” at position ${this.i + 1}${this.s[this.i] ? `, found “${this.s[this.i]}”` : ''}`);
  }
  name(): string {
    const m = /^[A-Za-z_$\u0080-￿][\w$\-\u0080-￿]*/.exec(this.s.slice(this.i));
    if (!m) throw new PathError(this.i, `Expected a key name at position ${this.i + 1}`);
    this.i += m[0].length;
    return m[0];
  }
  str(): string {
    const q = this.s[this.i];
    let j = this.i + 1;
    let out = '';
    while (j < this.s.length && this.s[j] !== q) {
      if (this.s[j] === '\\') {
        const n = this.s[j + 1];
        out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'u' ? String.fromCharCode(parseInt(this.s.slice(j + 2, j + 6), 16)) : n;
        j += n === 'u' ? 6 : 2;
      } else out += this.s[j++];
    }
    if (this.s[j] !== q) throw new PathError(this.i, 'A quote is not closed');
    this.i = j + 1;
    return out;
  }
  int(): number | null {
    this.ws();
    const m = /^-?\d+/.exec(this.s.slice(this.i));
    if (!m) return null;
    this.i += m[0].length;
    return Number(m[0]);
  }

  steps(): Step[] {
    const out: Step[] = [];
    for (;;) {
      this.ws();
      if (this.s.startsWith('..', this.i)) {
        this.i += 2;
        if (this.eat('*')) out.push({ deep: true, sels: [{ k: 'all' }] });
        else if (this.peek('[')) out.push({ deep: true, sels: this.bracket() });
        else out.push({ deep: true, sels: [{ k: 'name', v: this.name() }] });
      } else if (this.s[this.i] === '.') {
        this.i++;
        if (this.eat('*')) out.push({ deep: false, sels: [{ k: 'all' }] });
        else out.push({ deep: false, sels: [{ k: 'name', v: this.name() }] });
      } else if (this.s[this.i] === '[') out.push({ deep: false, sels: this.bracket() });
      else return out;
    }
  }
  bracket(): Sel[] {
    this.need('[');
    const sels: Sel[] = [];
    do {
      this.ws();
      const c = this.s[this.i];
      if (c === "'" || c === '"') sels.push({ k: 'name', v: this.str() });
      else if (c === '*') {
        this.i++;
        sels.push({ k: 'all' });
      } else if (c === '?') {
        this.i++;
        sels.push({ k: 'filter', e: this.or() });
      } else {
        const a = this.int();
        if (this.eat(':')) {
          const b = this.int();
          const s = this.eat(':') ? this.int() : null;
          if (s === 0) throw new PathError(this.i, 'A slice step can’t be 0');
          sels.push({ k: 'slice', a, b, s });
        } else if (a !== null) sels.push({ k: 'index', v: a });
        else throw new PathError(this.i, `“[${this.s.slice(this.i, this.i + 6)}” isn't understood: use ['key'], [0], [*], [1:3] or [?(…)]`);
      }
    } while (this.eat(','));
    this.need(']');
    return sels;
  }

  or(): Expr {
    let a = this.and();
    while (this.eat('||')) a = { k: 'or', a, b: this.and() };
    return a;
  }
  and(): Expr {
    let a = this.not();
    while (this.eat('&&')) a = { k: 'and', a, b: this.not() };
    return a;
  }
  not(): Expr {
    if (this.peek('!') && !this.peek('!=')) {
      this.i++;
      return { k: 'not', a: this.not() };
    }
    return this.cmp();
  }
  cmp(): Expr {
    const a = this.atom();
    for (const op of ['==', '!=', '<=', '>=', '=~', '<', '>']) if (this.eat(op)) return { k: 'cmp', op, a, b: this.atom() };
    return a;
  }
  atom(): Expr {
    this.ws();
    const c = this.s[this.i];
    if (c === '(') {
      this.i++;
      const e = this.or();
      this.need(')');
      return e;
    }
    if (c === '@' || c === '$') {
      this.i++;
      return { k: 'path', root: c, steps: this.steps() };
    }
    if (c === "'" || c === '"') return { k: 'lit', v: this.str() };
    if (c === '/') {
      const m = /^\/((?:\\.|[^/\\])+)\/([a-z]*)/.exec(this.s.slice(this.i));
      if (!m) throw new PathError(this.i, 'A /regex/ is not closed');
      this.i += m[0].length;
      try {
        return { k: 're', v: new RegExp(m[1], m[2].replace(/g/g, '')) };
      } catch (e) {
        throw new PathError(this.i, `Regex: ${(e as Error).message}`);
      }
    }
    const num = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(this.s.slice(this.i));
    if (num) {
      this.i += num[0].length;
      return { k: 'lit', v: Number(num[0]) };
    }
    for (const [w, v] of [['true', true], ['false', false], ['null', null]] as const)
      if (this.s.startsWith(w, this.i) && !/\w/.test(this.s[this.i + w.length] ?? '')) {
        this.i += w.length;
        return { k: 'lit', v };
      }
    const fn = /^([a-z_]+)\s*\(/.exec(this.s.slice(this.i));
    if (fn) {
      this.i += fn[0].length;
      const args: Expr[] = [];
      if (!this.eat(')')) {
        do args.push(this.or());
        while (this.eat(','));
        this.need(')');
      }
      if (!['length', 'count', 'match', 'search', 'value'].includes(fn[1])) throw new PathError(this.i, `No function called ${fn[1]}(); there are length, count, match, search and value`);
      return { k: 'fn', name: fn[1], args };
    }
    throw new PathError(this.i, `Unexpected “${c ?? 'end'}” at position ${this.i + 1}`);
  }
}

export function parsePath(src: string): Step[] {
  const p = new P(src.trim());
  if (!p.eat('$')) {
    // Allow "store.book" and ".store" without the $.
    if (p.s[0] !== '.' && p.s[0] !== '[') p.s = `.${p.s}`;
  }
  const steps = p.steps();
  p.ws();
  if (p.i < p.s.length) throw new PathError(p.i, `Unexpected “${p.s[p.i]}” at position ${p.i + 1}`);
  return steps;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const NOTHING = Symbol('nothing');

function children(h: Hit): Hit[] {
  if (Array.isArray(h.value)) return h.value.map((v, i) => ({ path: [...h.path, i], value: v }));
  if (isObj(h.value)) return Object.entries(h.value).map(([k, v]) => ({ path: [...h.path, k], value: v }));
  return [];
}
/** The node and everything inside it, in document order. */
function descendants(h: Hit, out: Hit[] = []): Hit[] {
  out.push(h);
  for (const c of children(h)) descendants(c, out);
  return out;
}

function select(h: Hit, sel: Sel, root: unknown): Hit[] {
  const v = h.value;
  switch (sel.k) {
    case 'name':
      return isObj(v) && Object.prototype.hasOwnProperty.call(v, sel.v) ? [{ path: [...h.path, sel.v], value: v[sel.v] }] : [];
    case 'index': {
      if (!Array.isArray(v)) return [];
      const i = sel.v < 0 ? v.length + sel.v : sel.v;
      return i >= 0 && i < v.length ? [{ path: [...h.path, i], value: v[i] }] : [];
    }
    case 'all':
      return children(h);
    case 'slice': {
      if (!Array.isArray(v)) return [];
      const n = v.length;
      const s = sel.s ?? 1;
      const norm = (x: number) => (x < 0 ? Math.max(n + x, s > 0 ? 0 : -1) : Math.min(x, s > 0 ? n : n - 1));
      const a = sel.a === null ? (s > 0 ? 0 : n - 1) : norm(sel.a);
      const b = sel.b === null ? (s > 0 ? n : -1) : norm(sel.b);
      const out: Hit[] = [];
      for (let i = a; s > 0 ? i < b : i > b; i += s) out.push({ path: [...h.path, i], value: v[i] });
      return out;
    }
    case 'filter':
      return children(h).filter((c) => truthy(evalExpr(sel.e, c.value, root)));
  }
}

export function run(steps: Step[], from: Hit, root: unknown): Hit[] {
  let cur = [from];
  for (const st of steps) {
    const next: Hit[] = [];
    for (const h of cur) {
      const bases = st.deep ? descendants(h) : [h];
      for (const b of bases) for (const sel of st.sels) next.push(...select(b, sel, root));
      if (next.length > 100000) throw new PathError(0, 'Over 100,000 matches; narrow the path');
    }
    cur = next;
  }
  return cur;
}

type Val = unknown | typeof NOTHING | { nodes: Hit[] };
const isNodes = (x: Val): x is { nodes: Hit[] } => !!x && typeof x === 'object' && 'nodes' in (x as object);
const one = (x: Val): unknown => (isNodes(x) ? (x.nodes.length === 1 ? x.nodes[0].value : NOTHING) : x);
const truthy = (x: Val) => (isNodes(x) ? x.nodes.length > 0 : x !== NOTHING && x !== false && x !== null && x !== undefined);

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function evalExpr(e: Expr, cur: unknown, root: unknown): Val {
  switch (e.k) {
    case 'or':
      return truthy(evalExpr(e.a, cur, root)) || truthy(evalExpr(e.b, cur, root));
    case 'and':
      return truthy(evalExpr(e.a, cur, root)) && truthy(evalExpr(e.b, cur, root));
    case 'not':
      return !truthy(evalExpr(e.a, cur, root));
    case 'lit':
      return e.v;
    case 're':
      return e.v;
    case 'path':
      return { nodes: run(e.steps, { path: [], value: e.root === '@' ? cur : root }, root) };
    case 'fn': {
      const args = e.args.map((a) => evalExpr(a, cur, root));
      if (e.name === 'count') return isNodes(args[0]) ? args[0].nodes.length : NOTHING;
      if (e.name === 'value') return one(args[0]);
      const x = one(args[0]);
      if (e.name === 'length') return typeof x === 'string' ? [...x].length : Array.isArray(x) ? x.length : isObj(x) ? Object.keys(x).length : NOTHING;
      const pat = one(args[1]);
      if (typeof x !== 'string' || (typeof pat !== 'string' && !(pat instanceof RegExp))) return false;
      const re = pat instanceof RegExp ? pat : new RegExp(e.name === 'match' ? `^(?:${pat})$` : pat, 'u');
      return re.test(x);
    }
    case 'cmp': {
      const a = one(evalExpr(e.a, cur, root));
      const b = one(evalExpr(e.b, cur, root));
      if (e.op === '=~') return typeof a === 'string' && b instanceof RegExp ? b.test(a) : typeof a === 'string' && typeof b === 'string' ? new RegExp(b).test(a) : false;
      if (e.op === '==') return a === NOTHING || b === NOTHING ? a === b : same(a, b);
      if (e.op === '!=') return a === NOTHING || b === NOTHING ? a !== b : !same(a, b);
      if (a === NOTHING || b === NOTHING) return false;
      const both = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');
      if (!both) return e.op.includes('=') && same(a, b);
      const x = a as number | string;
      const y = b as number | string;
      return e.op === '<' ? x < y : e.op === '<=' ? x <= y : e.op === '>' ? x > y : x >= y;
    }
  }
}

export function query(data: unknown, path: string): Hit[] {
  return run(parsePath(path), { path: [], value: data }, data);
}

/** $.store.book[0]['odd key'] */
export function pathString(p: Seg[]): string {
  return '$' + p.map((s) => (typeof s === 'number' ? `[${s}]` : /^[A-Za-z_$][\w$]*$/.test(s) ? `.${s}` : `['${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`)).join('');
}

/** A few paths worth trying for this data. */
export function suggest(data: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown, p: string, depth: number) => {
    if (out.size >= 6 || depth > 4) return;
    if (Array.isArray(v) && v.length) {
      out.add(`${p}[*]`);
      const first = v.find(isObj);
      if (first) {
        const numKey = Object.keys(first).find((k) => typeof first[k] === 'number');
        if (numKey && /^[A-Za-z_$][\w$]*$/.test(numKey)) {
          const vals = v.map((x) => (isObj(x) ? x[numKey] : undefined)).filter((x): x is number => typeof x === 'number');
          const mid = vals.sort((a, b) => a - b)[Math.floor(vals.length / 2)];
          out.add(`${p}[?(@.${numKey} > ${mid})]`);
        }
        const strKey = Object.keys(first).find((k) => typeof first[k] === 'string');
        if (strKey && /^[A-Za-z_$][\w$]*$/.test(strKey)) out.add(`$..${strKey}`);
      }
      walk(v[0], `${p}[0]`, depth + 1);
    } else if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (!/^[A-Za-z_$][\w$]*$/.test(k)) continue;
        if (Array.isArray(x) || isObj(x)) walk(x, `${p}.${k}`, depth + 1);
        if (out.size >= 6) break;
      }
    }
  };
  walk(data, '$', 0);
  if (out.size < 6) out.add('$..*');
  return [...out].slice(0, 6);
}
