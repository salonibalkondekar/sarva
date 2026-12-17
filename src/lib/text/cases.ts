// Case conversion. Programming cases split text into words at spaces,
// punctuation and camelCase humps; each line is converted on its own.

export type CaseId = 'lower' | 'upper' | 'title' | 'sentence' | 'capital' | 'camel' | 'pascal' | 'snake' | 'kebab' | 'constant' | 'dot' | 'path' | 'train' | 'alternating' | 'inverse';

export const CASES: { id: CaseId; label: string; sample: string }[] = [
  { id: 'lower', label: 'lowercase', sample: 'hello world' },
  { id: 'upper', label: 'UPPERCASE', sample: 'HELLO WORLD' },
  { id: 'title', label: 'Title Case', sample: 'The Lord of the Rings' },
  { id: 'sentence', label: 'Sentence case', sample: 'Hello world. How are you?' },
  { id: 'capital', label: 'Capitalise Each Word', sample: 'The Lord Of The Rings' },
  { id: 'camel', label: 'camelCase', sample: 'helloWorld' },
  { id: 'pascal', label: 'PascalCase', sample: 'HelloWorld' },
  { id: 'snake', label: 'snake_case', sample: 'hello_world' },
  { id: 'kebab', label: 'kebab-case', sample: 'hello-world' },
  { id: 'constant', label: 'CONSTANT_CASE', sample: 'HELLO_WORLD' },
  { id: 'dot', label: 'dot.case', sample: 'hello.world' },
  { id: 'path', label: 'path/case', sample: 'hello/world' },
  { id: 'train', label: 'Train-Case', sample: 'Hello-World' },
  { id: 'alternating', label: 'aLtErNaTiNg', sample: 'hElLo WoRlD' },
  { id: 'inverse', label: 'iNVERSE', sample: 'hELLO wORLD' },
];

export const CODE_CASES = new Set<CaseId>(['camel', 'pascal', 'snake', 'kebab', 'constant', 'dot', 'path', 'train']);

/** Words of an identifier or phrase: "XMLHttpRequest v2_final" → XML, Http, Request, v2, final. */
export function splitWords(s: string): string[] {
  return s
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (w: string) => (w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : w);

// Words left lowercase in titles (unless first or last), following common style guides.
const SMALL: Record<'ap' | 'chicago' | 'apa', Set<string>> = {
  ap: new Set('a an and at but by for in nor of on or so the to up yet'.split(' ')),
  chicago: new Set('a an and as at but by for from in into nor of off on onto or over per so than the to up via with yet'.split(' ')),
  apa: new Set('a an and as at but by for if in nor of off on or so the to up yet'.split(' ')),
};

export interface CaseOpts {
  titleStyle: 'ap' | 'chicago' | 'apa';
  keepAcronyms: boolean;
}

export function titleCase(text: string, o: CaseOpts): string {
  const small = SMALL[o.titleStyle];
  return text
    .split('\n')
    .map((line) => {
      const tokens = line.split(/(\s+)/);
      const wordIdx = tokens.map((t, i) => (/\S/.test(t) ? i : -1)).filter((i) => i >= 0);
      const first = wordIdx[0];
      const last = wordIdx[wordIdx.length - 1];
      let afterColon = false;
      return tokens
        .map((t, i) => {
          if (!/\S/.test(t)) return t;
          const core = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
          const lower = core.toLocaleLowerCase();
          const force = i === first || i === last || afterColon;
          afterColon = /[:—–?!.]$/.test(t);
          if (o.keepAcronyms && core.length > 1 && core === core.toLocaleUpperCase() && /\p{L}/u.test(core)) return t;
          if (/\p{L}.*\.\p{L}/u.test(core) || /^\p{Ll}+\p{Lu}/u.test(core)) return t; // e.g. "e.g." or "iPhone"
          if (!force && small.has(lower)) return t.replace(core, lower);
          // Hyphenated words: capitalise each part ("Well-Known").
          return t.replace(core, lower.split('-').map((p) => (small.has(p) && !force ? p : cap(p))).join('-'));
        })
        .join('');
    })
    .join('\n');
}

export function sentenceCase(text: string, o: CaseOpts): string {
  let start = true;
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*|[.!?]+|\n\s*\n/gu, (tok) => {
    if (/^[.!?]+$/.test(tok) || /^\n/.test(tok)) {
      start = true;
      return tok;
    }
    const keep = o.keepAcronyms && tok.length > 1 && tok === tok.toLocaleUpperCase() && /\p{L}/u.test(tok);
    let out = keep ? tok : tok.toLocaleLowerCase();
    if (out === 'i' || /^i['’]/.test(out)) out = 'I' + out.slice(1);
    if (start && /\p{L}/u.test(out[0])) out = out[0].toLocaleUpperCase() + out.slice(1);
    if (/[.!?]$/.test(tok) && !/\p{L}\.\p{L}/u.test(tok)) start = true;
    else start = false;
    return out;
  });
}

function codeCase(line: string, id: CaseId): string {
  const lead = line.match(/^\s*/)?.[0] ?? '';
  const ws = splitWords(line);
  if (!ws.length) return line;
  const lw = ws.map((w) => w.toLocaleLowerCase());
  let body: string;
  switch (id) {
    case 'camel':
      body = lw[0] + lw.slice(1).map(cap).join('');
      break;
    case 'pascal':
      body = lw.map(cap).join('');
      break;
    case 'snake':
      body = lw.join('_');
      break;
    case 'kebab':
      body = lw.join('-');
      break;
    case 'constant':
      body = lw.join('_').toLocaleUpperCase();
      break;
    case 'dot':
      body = lw.join('.');
      break;
    case 'path':
      body = lw.join('/');
      break;
    default:
      body = lw.map(cap).join('-');
  }
  return lead + body;
}

/** Text typed in capitals: every word looks like an acronym, so none is kept. */
function shouting(text: string): boolean {
  const up = (text.match(/\p{Lu}/gu) ?? []).length;
  const low = (text.match(/\p{Ll}/gu) ?? []).length;
  return up > 8 && up > low * 1.5;
}

export function convertCase(text: string, id: CaseId, opts: CaseOpts): string {
  const o = shouting(text) ? { ...opts, keepAcronyms: false } : opts;
  if (CODE_CASES.has(id)) return text.split('\n').map((l) => (l.trim() ? codeCase(l, id) : l)).join('\n');
  switch (id) {
    case 'lower':
      return text.toLocaleLowerCase();
    case 'upper':
      return text.toLocaleUpperCase();
    case 'title':
      return titleCase(text, o);
    case 'sentence':
      return sentenceCase(text, o);
    case 'capital':
      return text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w) => (o.keepAcronyms && w.length > 1 && w === w.toLocaleUpperCase() ? w : cap(w)));
    case 'alternating': {
      let k = 0;
      return [...text].map((ch) => (/\p{L}/u.test(ch) ? (k++ % 2 ? ch.toLocaleUpperCase() : ch.toLocaleLowerCase()) : ch)).join('');
    }
    case 'inverse':
      return [...text].map((ch) => (ch === ch.toLocaleUpperCase() ? ch.toLocaleLowerCase() : ch.toLocaleUpperCase())).join('');
    default:
      return text;
  }
}

/** Which case a tool page opens with. */
export const SLUG_CASE: Record<string, CaseId> = {
  'case-converter': 'title',
  'camel-case': 'camel',
  'pascal-case': 'pascal',
  'snake-case': 'snake',
  'kebab-case': 'kebab',
  'constant-case': 'constant',
  'dot-case': 'dot',
  'path-case': 'path',
  lowercase: 'lower',
  uppercase: 'upper',
  'title-case': 'title',
  'sentence-case': 'sentence',
};
