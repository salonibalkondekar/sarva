// Regular expressions: running them safely, escaping, explaining, and a shelf of common patterns.

import type { RxReq, RxRes } from './regex.worker.ts';
export type { RxMatch, RxRes } from './regex.worker.ts';

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (r: RxRes) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<RxRes>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  return worker;
}

export class RegexTimeout extends Error {}

/** Runs a regex off the page; gives up (and stops the work) after `ms`. */
export function runRegex(req: Omit<RxReq, 'id'>, ms = 2000): Promise<RxRes> {
  const id = ++seq;
  const w = getWorker();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      w.terminate();
      if (worker === w) worker = null;
      for (const [, r] of waiting) r({ id: -1, error: 'stopped' });
      waiting.clear();
      reject(new RegexTimeout('This pattern took too long, so it was stopped. It may be trying too many ways to match: look for nested repeats like (a+)+.'));
    }, ms);
    waiting.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
    w.postMessage({ ...req, id } satisfies RxReq);
  });
}

// ---- Escaping

export type EscTarget = 'js' | 'jsString' | 'python' | 'posix' | 'java';

/** Escapes text so a regex matches it literally. */
export function escapeRegex(text: string, to: EscTarget): string {
  switch (to) {
    case 'js':
      return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    case 'jsString':
      return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    case 'python':
      return text.replace(/[()[\]{}?*+\-|^$\\.&~# \t\n\r\v\f]/g, (c) => (c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '\\r' : `\\${c}`));
    case 'posix':
      return text.replace(/[.[\]{}()\\*+?^$|]/g, '\\$&');
    case 'java':
      return text.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }
}

/** Takes regex escapes off again (one level of backslashes). */
export function unescapeRegex(text: string, fromString: boolean): string {
  const t = fromString ? text.replace(/\\\\/g, '\u0000').replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\u0000/g, '\\') : text;
  return t.replace(/\\([^A-Za-z0-9])/g, '$1');
}

// ---- What a pattern means, piece by piece

export interface Piece {
  token: string;
  meaning: string;
  depth: number;
}

const CLASS: Record<string, string> = {
  d: 'a digit 0–9', D: 'anything but a digit', w: 'a letter, digit or _', W: 'anything but a letter, digit or _', s: 'a space, tab or line break', S: 'anything but a space',
  b: 'a word edge', B: 'not a word edge', n: 'a line break', t: 'a tab', r: 'a carriage return', f: 'a form feed', v: 'a vertical tab', '0': 'the NUL character',
};

function quant(q: string): string {
  const lazy = q.endsWith('?') && q.length > 1;
  const base = lazy ? q.slice(0, -1) : q;
  const m = /^\{(\d+)(,(\d*))?\}$/.exec(base);
  let s = base === '*' ? 'any number of times (0 or more)' : base === '+' ? 'one or more times' : base === '?' ? 'optional (0 or 1 time)' : m ? (m[2] === undefined ? `exactly ${m[1]} times` : m[3] === '' ? `${m[1]} or more times` : `${m[1]} to ${m[3]} times`) : q;
  if (lazy) s += ', as few as possible';
  return s;
}

export function explain(src: string): Piece[] {
  const out: Piece[] = [];
  let depth = 0;
  let group = 0;
  let i = 0;
  const push = (token: string, meaning: string) => out.push({ token, meaning, depth });
  while (i < src.length) {
    const c = src[i];
    const rest = src.slice(i);
    let m: RegExpExecArray | null;
    if (c === '\\') {
      const n = src[i + 1] ?? '';
      if ((m = /^\\u\{[0-9a-fA-F]+\}|^\\u[0-9a-fA-F]{4}|^\\x[0-9a-fA-F]{2}/.exec(rest))) push(m[0], `the character ${String.fromCodePoint(parseInt(m[0].replace(/\\[ux]\{?|\}/g, ''), 16))}`);
      else if ((m = /^\\[pP]\{([^}]+)\}/.exec(rest))) push(m[0], `${m[0][1] === 'P' ? 'not ' : ''}any character in Unicode group ${m[1]}`);
      else if ((m = /^\\k<([^>]+)>/.exec(rest))) push(m[0], `the same text group “${m[1]}” matched`);
      else if ((m = /^\\([1-9]\d*)/.exec(rest))) push(m[0], `the same text group ${m[1]} matched`);
      else if (CLASS[n]) push(`\\${n}`, CLASS[n]);
      else push(`\\${n}`, `a literal ${n === ' ' ? 'space' : `“${n}”`}`);
      i += m ? m[0].length : 2;
    } else if (c === '[') {
      let j = i + 1;
      if (src[j] === '^') j++;
      if (src[j] === ']') j++;
      while (j < src.length && src[j] !== ']') j += src[j] === '\\' ? 2 : 1;
      const set = src.slice(i, j + 1);
      const neg = set[1] === '^';
      const inner = set.slice(neg ? 2 : 1, -1).replace(/\\d/g, 'digits').replace(/\\w/g, 'word characters').replace(/\\s/g, 'spaces');
      push(set, `${neg ? 'any one character except' : 'one of'}: ${inner}`);
      i = j + 1;
    } else if (c === '(') {
      if ((m = /^\(\?<([A-Za-z_]\w*)>/.exec(rest))) {
        group += 1;
        push(m[0], `start of group ${group}, named “${m[1]}”`);
      } else if ((m = /^\(\?(:|=|!|<=|<!)/.exec(rest))) push(m[0], { ':': 'start of a group (not numbered)', '=': 'start of a check: followed by…', '!': 'start of a check: not followed by…', '<=': 'start of a check: comes after…', '<!': 'start of a check: does not come after…' }[m[1]]!);
      else {
        group += 1;
        m = /^\(/.exec(rest);
        push('(', `start of group ${group}`);
      }
      depth += 1;
      i += m![0].length;
    } else if (c === ')') {
      depth = Math.max(0, depth - 1);
      push(')', 'end of group');
      i += 1;
    } else if ((m = /^(\*|\+|\?|\{\d+(?:,\d*)?\})\??/.exec(rest))) {
      push(m[0], `…${quant(m[0])}`);
      i += m[0].length;
    } else if (c === '|') {
      push('|', 'or');
      i += 1;
    } else if (c === '^') {
      push('^', 'start of the text (or line, with m)');
      i += 1;
    } else if (c === '$') {
      push('$', 'end of the text (or line, with m)');
      i += 1;
    } else if (c === '.') {
      push('.', 'any character (but a line break, unless s)');
      i += 1;
    } else {
      let j = i;
      while (j < src.length && !/[\\[\]()|*+?{}^$.]/.test(src[j])) j++;
      // A repeat applies to the last letter only, so leave it separate.
      if (/^[*+?{]/.test(src[j] ?? '') && j - i > 1) j -= 1;
      const lit = src.slice(i, Math.max(j, i + 1));
      push(lit, `the text “${lit}”`);
      i += lit.length;
    }
  }
  return out;
}

export const FLAGS: { f: string; name: string }[] = [
  { f: 'g', name: 'every match' },
  { f: 'i', name: 'ignore case' },
  { f: 'm', name: '^ $ per line' },
  { f: 's', name: '. includes line breaks' },
  { f: 'u', name: 'Unicode' },
  { f: 'y', name: 'sticky' },
];

/** Reads /pattern/flags pasted whole, so either form works. */
export function splitLiteral(src: string): { pattern: string; flags?: string } {
  const m = /^\/([\s\S]+)\/([dgimsuvy]*)$/.exec(src.trim());
  return m ? { pattern: m[1], flags: m[2] } : { pattern: src };
}

/** The name of each capturing group in order (undefined where unnamed). */
export function groupNames(src: string): (string | undefined)[] {
  const out: (string | undefined)[] = [];
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      continue;
    }
    if (c === '[') inClass = true;
    else if (c === '(') {
      if (src[i + 1] !== '?') out.push(undefined);
      else {
        const m = /^\?<([A-Za-z_$][\w$]*)>/.exec(src.slice(i + 1));
        if (m) out.push(m[1]);
      }
    }
  }
  return out;
}
