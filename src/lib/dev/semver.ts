// Semantic Versioning 2.0.0: reading versions, ordering them, bumping them, and npm-style ranges.

export interface Ver {
  major: number;
  minor: number;
  patch: number;
  pre: (string | number)[];
  build: string[];
  raw: string;
}

const NUM = '0|[1-9]\\d*';
const PRE_ID = `(?:${NUM}|\\d*[a-zA-Z-][0-9a-zA-Z-]*)`;
const FULL = new RegExp(`^(${NUM})\\.(${NUM})\\.(${NUM})(?:-(${PRE_ID}(?:\\.${PRE_ID})*))?(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$`);

export interface Problem {
  version?: Ver;
  error?: string;
  /** Read after forgiving a leading v, =, or spaces. */
  cleaned?: string;
}

/** Strict reading, with a reason when it fails. */
export function parse(input: string): Problem {
  const raw = input.trim();
  const t = raw.replace(/^[=v]+\s*/i, '');
  const m = FULL.exec(t);
  if (m) {
    const v: Ver = { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)) : [], build: m[5] ? m[5].split('.') : [], raw: t };
    if ([v.major, v.minor, v.patch].some((n) => n > Number.MAX_SAFE_INTEGER)) return { error: 'A number is too large.' };
    return { version: v, cleaned: t !== raw ? t : undefined };
  }
  if (!t) return { error: 'Type a version, like 1.4.2.' };
  const core = t.split(/[-+]/)[0];
  const parts = core.split('.');
  if (parts.length < 3) return { error: `It needs three numbers, major.minor.patch: ${parts.length === 1 ? `${core}.0.0` : `${core}.0`}.` };
  if (parts.length > 3) return { error: 'It has more than three numbers. SemVer is exactly major.minor.patch.' };
  if (parts.some((p) => /^0\d/.test(p))) return { error: 'Numbers can’t have leading zeros (01 should be 1).' };
  if (parts.some((p) => !/^\d+$/.test(p))) return { error: 'major, minor and patch must be plain numbers.' };
  const pre = /-([^+]*)/.exec(t)?.[1];
  if (pre !== undefined) {
    if (!pre) return { error: 'There’s a - with nothing after it.' };
    if (pre.split('.').some((x) => !x)) return { error: 'The pre-release part has an empty piece between dots.' };
    if (pre.split('.').some((x) => /^0\d+$/.test(x))) return { error: 'Numeric pre-release pieces can’t have leading zeros (alpha.01).' };
    if (/[^0-9A-Za-z.-]/.test(pre)) return { error: 'The pre-release part may only use letters, digits, - and dots.' };
  }
  if (/\+.*[^0-9A-Za-z.-]/.test(t) || /\+$|\+\.|\.\.|\.$/.test(t)) return { error: 'The build part (after +) may only use letters, digits, - and dots.' };
  return { error: 'That isn’t a valid version.' };
}

export const fmt = (v: Pick<Ver, 'major' | 'minor' | 'patch' | 'pre' | 'build'>, withBuild = true) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? `-${v.pre.join('.')}` : ''}${withBuild && v.build.length ? `+${v.build.join('.')}` : ''}`;

/** Precedence: numbers, then a release beats its pre-releases, then pre-release pieces in turn. Build is ignored. */
export function compare(a: Ver, b: Ver): number {
  for (const k of ['major', 'minor', 'patch'] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
    if (typeof x === 'number') return -1;
    if (typeof y === 'number') return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Why a comes before or after b, in words. */
export function whyOrder(a: Ver, b: Ver): string {
  const c = compare(a, b);
  if (c === 0) return a.build.join('.') !== b.build.join('.') ? 'They rank the same: build metadata (after +) doesn’t count.' : 'They are the same version.';
  for (const k of ['major', 'minor', 'patch'] as const) if (a[k] !== b[k]) return `The ${k} numbers differ (${a[k]} vs ${b[k]}).`;
  if (!a.pre.length || !b.pre.length) return 'A release outranks its own pre-releases.';
  for (let i = 0; ; i++) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined || y === undefined) return 'Same pre-release pieces so far; the one with more pieces is newer.';
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return `Pre-release piece ${i + 1} differs: ${x} vs ${y}, compared as numbers.`;
    if (typeof x === 'number' || typeof y === 'number') return `Pre-release piece ${i + 1}: a number (${typeof x === 'number' ? x : y}) ranks below text (${typeof x === 'number' ? y : x}).`;
    return `Pre-release piece ${i + 1} differs: “${x}” vs “${y}”, compared letter by letter (ASCII).`;
  }
}

export type Bump = 'major' | 'minor' | 'patch' | 'premajor' | 'preminor' | 'prepatch' | 'prerelease' | 'release';

export function bump(v: Ver, how: Bump, id = ''): Ver {
  const n: Ver = { ...v, pre: [...v.pre], build: [] };
  const start = id ? [id, 0] : [0];
  switch (how) {
    case 'major':
      if (!(v.pre.length && v.minor === 0 && v.patch === 0)) n.major++;
      n.minor = 0;
      n.patch = 0;
      n.pre = [];
      break;
    case 'minor':
      if (!(v.pre.length && v.patch === 0)) n.minor++;
      n.patch = 0;
      n.pre = [];
      break;
    case 'patch':
      if (!v.pre.length) n.patch++;
      n.pre = [];
      break;
    case 'release':
      n.pre = [];
      break;
    case 'premajor':
      n.major++;
      n.minor = 0;
      n.patch = 0;
      n.pre = start;
      break;
    case 'preminor':
      n.minor++;
      n.patch = 0;
      n.pre = start;
      break;
    case 'prepatch':
      n.patch++;
      n.pre = start;
      break;
    case 'prerelease':
      if (!v.pre.length) {
        n.patch++;
        n.pre = start;
      } else if (id && v.pre[0] !== id) n.pre = [id, 0];
      else {
        let i = n.pre.length - 1;
        while (i >= 0 && typeof n.pre[i] !== 'number') i--;
        if (i < 0) n.pre.push(0);
        else n.pre[i] = (n.pre[i] as number) + 1;
      }
      break;
  }
  n.raw = fmt(n);
  return n;
}

// ---- Ranges (npm's flavour)

type Op = '<' | '<=' | '>' | '>=' | '=';
interface Cmp {
  op: Op;
  v: Ver;
}
export interface Range {
  /** OR of AND-sets. */
  sets: Cmp[][];
  raw: string;
}

const PART = '(?:x|X|\\*|' + NUM + ')';
const PARTIAL = new RegExp(`^v?(${PART})(?:\\.(${PART})(?:\\.(${PART})(?:-([0-9A-Za-z.-]+))?(?:\\+[0-9A-Za-z.-]+)?)?)?$`);

const V = (major: number, minor: number, patch: number, pre: (string | number)[] = []): Ver => ({ major, minor, patch, pre, build: [], raw: fmt({ major, minor, patch, pre, build: [] }) });
const wild = (s?: string) => s === undefined || s === 'x' || s === 'X' || s === '*';

function partial(t: string) {
  const m = PARTIAL.exec(t);
  if (!m) throw new Error(`Can’t read “${t}” in the range.`);
  const [maj, min, pat] = [m[1], m[2], m[3]];
  return { maj: wild(maj) ? undefined : Number(maj), min: wild(min) ? undefined : Number(min), pat: wild(pat) ? undefined : Number(pat), pre: m[4] ? m[4].split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)) : [] };
}

/** One comparator expression (no spaces inside) to plain comparators. */
function expand(tok: string): Cmp[] {
  const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.+)$/.exec(tok)!;
  const op = m[1] ?? '';
  const p = partial(m[2]);
  const { maj, min, pat, pre } = p;
  if (maj === undefined) return op === '<' || op === '>' ? [{ op: '<', v: V(0, 0, 0, [0]) }] : [];
  if (op === '^') {
    if (min === undefined) return [{ op: '>=', v: V(maj, 0, 0) }, { op: '<', v: V(maj + 1, 0, 0, [0]) }];
    if (pat === undefined) return maj > 0 ? [{ op: '>=', v: V(maj, min, 0) }, { op: '<', v: V(maj + 1, 0, 0, [0]) }] : [{ op: '>=', v: V(0, min, 0) }, { op: '<', v: V(0, min + 1, 0, [0]) }];
    const lo = V(maj, min, pat, pre);
    const hi = maj > 0 ? V(maj + 1, 0, 0, [0]) : min > 0 ? V(0, min + 1, 0, [0]) : V(0, 0, pat + 1, [0]);
    return [{ op: '>=', v: lo }, { op: '<', v: hi }];
  }
  if (op === '~' || op === '~>') {
    if (min === undefined) return [{ op: '>=', v: V(maj, 0, 0) }, { op: '<', v: V(maj + 1, 0, 0, [0]) }];
    return [{ op: '>=', v: V(maj, min, pat ?? 0, pat === undefined ? [] : pre) }, { op: '<', v: V(maj, min + 1, 0, [0]) }];
  }
  if (min === undefined || pat === undefined) {
    // x-ranges: 1.x, 1.2.x, >1.2, <=1
    const lo = V(maj, min ?? 0, 0);
    const hi = min === undefined ? V(maj + 1, 0, 0, [0]) : V(maj, min + 1, 0, [0]);
    switch (op) {
      case '>':
        return [{ op: '>=', v: hi }];
      case '>=':
        return [{ op: '>=', v: lo }];
      case '<':
        return [{ op: '<', v: V(lo.major, lo.minor, 0, [0]) }];
      case '<=':
        return [{ op: '<', v: hi }];
      default:
        return [{ op: '>=', v: lo }, { op: '<', v: hi }];
    }
  }
  return [{ op: (op || '=') as Op, v: V(maj, min, pat, pre) }];
}

export function parseRange(text: string): Range {
  const raw = text.trim();
  const sets = (raw || '*').split('||').map((part) => {
    let t = part.trim();
    const hy = /^(\S+)\s+-\s+(\S+)$/.exec(t);
    if (hy) {
      const a = partial(hy[1]);
      const b = partial(hy[2]);
      const out: Cmp[] = [];
      if (a.maj !== undefined) out.push({ op: '>=', v: V(a.maj, a.min ?? 0, a.pat ?? 0, a.pat === undefined ? [] : a.pre) });
      if (b.maj !== undefined) out.push(b.min === undefined ? { op: '<', v: V(b.maj + 1, 0, 0, [0]) } : b.pat === undefined ? { op: '<', v: V(b.maj, b.min + 1, 0, [0]) } : { op: '<=', v: V(b.maj, b.min, b.pat, b.pre) });
      return out;
    }
    t = t.replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, '$1');
    if (!t || t === '*' || t === 'x' || t === 'X' || t === 'latest') return [];
    return t.split(/\s+/).flatMap(expand);
  });
  return { sets, raw };
}

function cmpOk(c: Cmp, v: Ver): boolean {
  const r = compare(v, c.v);
  switch (c.op) {
    case '<':
      return r < 0;
    case '<=':
      return r <= 0;
    case '>':
      return r > 0;
    case '>=':
      return r >= 0;
    case '=':
      return r === 0;
  }
}

/** npm rule: a pre-release only matches if some comparator in the set names the same major.minor.patch with a pre-release. */
export function satisfies(v: Ver, r: Range, includePre = false): boolean {
  return r.sets.some((set) => {
    if (!set.every((c) => cmpOk(c, v))) return false;
    if (!v.pre.length || includePre) return true;
    return set.some((c) => c.v.pre.length && !(c.v.pre.length === 1 && c.v.pre[0] === 0 && c.op === '<') && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch);
  });
}

const show = (v: Ver) => (v.pre.length === 1 && v.pre[0] === 0 ? fmt({ ...v, pre: [] }) : fmt(v));
const WORD: Record<Op, string> = { '>=': 'at least', '>': 'above', '<': 'below', '<=': 'up to', '=': 'exactly' };

/** The range as comparators, e.g. ">=1.2.3 <2.0.0-0", and in words. */
export function describeRange(r: Range): { comparators: string; words: string } {
  if (r.sets.every((s) => !s.length)) return { comparators: '*', words: 'any version' };
  const comparators = r.sets.map((s) => (s.length ? s.map((c) => `${c.op === '=' ? '' : c.op}${fmt(c.v)}`).join(' ') : '*')).join(' || ');
  const words = r.sets
    .map((s) => (s.length ? s.map((c) => `${WORD[c.op]} ${show(c.v)}`).join(', ') : 'any version'))
    .join('; or ');
  return { comparators, words: words.charAt(0).toUpperCase() + words.slice(1) };
}

export function sortVersions(list: Ver[], desc = false): Ver[] {
  return [...list].sort((a, b) => (desc ? -1 : 1) * compare(a, b));
}
