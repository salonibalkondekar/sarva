// Character names and details, from public/data/unicode-names.txt (made by scripts/make-unicode-names.py).

interface Db {
  version: string;
  names: Map<number, [string, string]>;
  ranges: { a: number; b: number; pre: string; cat: string }[];
}
let db: Promise<Db> | null = null;

export function loadNames(): Promise<Db> {
  db ??= fetch(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}data/unicode-names.txt`)
    .then((r) => {
      if (!r.ok) throw new Error('The character names couldn’t be loaded.');
      return r.text();
    })
    .then((t) => {
      const names = new Map<number, [string, string]>();
      const ranges: Db['ranges'] = [];
      let version = '';
      let cp = -1;
      for (const line of t.split('\n')) {
        if (!line) continue;
        if (line.startsWith('#unicode ')) version = line.slice(9);
        else if (line.startsWith('R\t')) {
          const [, a, b, pre, cat] = line.split('\t');
          ranges.push({ a: parseInt(a, 16), b: parseInt(b, 16), pre, cat });
        } else {
          const [gap, name, cat] = line.split('\t');
          cp += parseInt(gap, 16);
          names.set(cp, [name, cat]);
        }
      }
      return { version, names, ranges };
    });
  db.catch(() => {
    db = null;
  });
  return db;
}

const L = 'G GG N D DD R M B BB S SS  J JJ C K T P H'.split(' ');
const V = 'A AE YA YAE EO E YEO YE O WA WAE OE YO U WEO WE WI YU EU YI I'.split(' ');
const T = ' G GG GS N NJ NH D L LG LM LB LS LT LP LH M B BS S SS NG J C K T P H'.split(' ');

const CONTROLS: Record<number, string> = {
  0: 'NULL', 7: 'BELL', 8: 'BACKSPACE', 9: 'CHARACTER TABULATION (TAB)', 10: 'LINE FEED (LF)', 11: 'LINE TABULATION', 12: 'FORM FEED (FF)', 13: 'CARRIAGE RETURN (CR)',
  27: 'ESCAPE', 127: 'DELETE', 0x85: 'NEXT LINE (NEL)',
};

export const CATEGORY: Record<string, string> = {
  Lu: 'Capital letter', Ll: 'Small letter', Lt: 'Title-case letter', Lm: 'Modifier letter', Lo: 'Letter',
  Mn: 'Combining mark', Mc: 'Spacing mark', Me: 'Enclosing mark',
  Nd: 'Digit', Nl: 'Letter number', No: 'Number',
  Pc: 'Connector', Pd: 'Dash', Ps: 'Opening bracket', Pe: 'Closing bracket', Pi: 'Opening quote', Pf: 'Closing quote', Po: 'Punctuation',
  Sm: 'Maths symbol', Sc: 'Currency', Sk: 'Modifier symbol', So: 'Symbol',
  Zs: 'Space', Zl: 'Line separator', Zp: 'Paragraph separator',
  Cc: 'Control', Cf: 'Format (invisible)', Cs: 'Surrogate', Co: 'Private use', Cn: 'Not assigned',
};

const GC = Object.keys(CATEGORY);
const catOf = (ch: string) => GC.find((c) => new RegExp(`^\\p{gc=${c}}$`, 'u').test(ch)) ?? 'Cn';

/** Letters that look like Latin ones but are not. */
const LOOKALIKE: Record<number, string> = {
  0x430: 'a', 0x435: 'e', 0x43e: 'o', 0x440: 'p', 0x441: 'c', 0x443: 'y', 0x445: 'x', 0x456: 'i', 0x458: 'j', 0x455: 's', 0x4bb: 'h', 0x501: 'd',
  0x410: 'A', 0x412: 'B', 0x415: 'E', 0x41a: 'K', 0x41c: 'M', 0x41d: 'H', 0x41e: 'O', 0x420: 'P', 0x421: 'C', 0x422: 'T', 0x425: 'X', 0x406: 'I',
  0x3bf: 'o', 0x3b1: 'a', 0x3bd: 'v', 0x391: 'A', 0x392: 'B', 0x395: 'E', 0x397: 'H', 0x399: 'I', 0x39a: 'K', 0x39c: 'M', 0x39d: 'N', 0x39f: 'O', 0x3a1: 'P', 0x3a4: 'T', 0x3a7: 'X', 0x3a5: 'Y', 0x396: 'Z',
  0xff41: 'a', 0x2160: 'I', 0x217c: 'l', 0x1d00: 'A',
};

export interface CharInfo {
  cp: number;
  ch: string;
  hex: string;
  name: string;
  cat: string;
  catName: string;
  utf8: string;
  utf16: string;
  html: string;
  js: string;
  /** Why the character might cause trouble, if it might. */
  warn?: string;
}

export function charInfo(ch: string, d: Db | null): CharInfo {
  const cp = ch.codePointAt(0)!;
  const hex = cp.toString(16).toUpperCase().padStart(4, '0');
  let name = '';
  let cat = '';
  const hit = d?.names.get(cp);
  if (hit) [name, cat] = hit;
  else if (d) {
    const r = d.ranges.find((x) => cp >= x.a && cp <= x.b);
    if (r) {
      cat = r.cat;
      if (r.pre === 'HANGUL SYLLABLE ') {
        const s = cp - 0xac00;
        name = `HANGUL SYLLABLE ${L[Math.floor(s / 588)]}${V[Math.floor((s % 588) / 28)]}${T[s % 28]}`;
      } else name = r.pre + hex;
    }
  }
  if (!cat) cat = catOf(ch);
  if (!name) name = CONTROLS[cp] ?? (cat === 'Cc' ? 'CONTROL' : cat === 'Co' ? 'PRIVATE USE' : cat === 'Cs' ? 'SURROGATE HALF' : d ? `(no name in Unicode ${d.version})` : '');
  const utf8 = [...new TextEncoder().encode(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const units = [...Array(ch.length).keys()].map((i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
  let warn: string | undefined;
  if ((cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069) || cp === 0x200e || cp === 0x200f) warn = 'Changes text direction: can hide what code really does';
  else if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0x2060 || cp === 0xfeff) warn = 'Invisible';
  else if (cat === 'Cf') warn = 'Invisible formatting character';
  else if (cat === 'Zs' && cp !== 32) warn = 'Not a normal space';
  else if (cat === 'Cc' && cp !== 9 && cp !== 10 && cp !== 13) warn = 'Control character';
  else if (LOOKALIKE[cp]) warn = `Looks like Latin “${LOOKALIKE[cp]}”`;
  else if (cat === 'Co') warn = 'Private use: looks different in every font';
  else if (cat === 'Cn') warn = 'Not a character';
  return {
    cp,
    ch,
    hex,
    name,
    cat,
    catName: CATEGORY[cat] ?? cat,
    utf8,
    utf16: units.join(' '),
    html: `&#x${hex};`,
    js: units.map((u) => `\\u${u}`).join(''),
    warn,
  };
}
