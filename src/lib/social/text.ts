// Counting and shaping post text the way each platform does.

const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const graphemes = (s: string): string[] => (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]);

const URL_RE = /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+/gi;
const PICTO = /\p{Extended_Pictographic}/u;

/** One character's weight on X: Latin and common punctuation 1, everything else (CJK, emoji) 2. */
const xWeight = (cp: number) => (cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037) ? 1 : 2);

/** X counts most characters as 1, CJK as 2, any emoji (even a family of several) as 2, and every link as 23. */
export function xLength(text: string): number {
  let n = 0;
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    n += plainX(text.slice(last, m.index));
    n += 23;
    last = m.index! + m[0].length;
  }
  return n + plainX(text.slice(last));
}
function plainX(t: string) {
  let n = 0;
  for (const g of graphemes(t)) {
    if (PICTO.test(g)) n += 2;
    else for (const ch of g) n += xWeight(ch.codePointAt(0)!);
  }
  return n;
}

/** Links count as 23 whatever their length (Mastodon), the rest by visible character. */
const linksAs23 = (t: string) => graphemes(t.replace(URL_RE, 'x'.repeat(23))).length;

export interface Platform {
  id: string;
  name: string;
  max: number;
  count: (t: string) => number;
  /** Characters shown before the "more" link. */
  fold?: number;
  /** Hashtags the platform takes before it ignores or refuses the rest. */
  tags?: number;
  /** Can a long post be split into a thread here? */
  thread?: boolean;
}

const g = (t: string) => graphemes(t).length;

export const PLATFORMS: Platform[] = [
  { id: 'x', name: 'X post', max: 280, count: xLength, thread: true },
  { id: 'threads', name: 'Threads', max: 500, count: g, thread: true },
  { id: 'bluesky', name: 'Bluesky', max: 300, count: g, thread: true },
  { id: 'mastodon', name: 'Mastodon', max: 500, count: linksAs23, thread: true },
  { id: 'instagram', name: 'Instagram caption', max: 2200, count: g, fold: 125, tags: 5 },
  { id: 'linkedin', name: 'LinkedIn post', max: 3000, count: g, fold: 210 },
  { id: 'facebook', name: 'Facebook post', max: 63206, count: g, fold: 477 },
  { id: 'tiktok', name: 'TikTok caption', max: 4000, count: g },
  { id: 'yt-title', name: 'YouTube title', max: 100, count: g },
  { id: 'yt-desc', name: 'YouTube description', max: 5000, count: g, fold: 157, tags: 60 },
  { id: 'pinterest', name: 'Pinterest description', max: 500, count: g },
];
export const platform = (id: string) => PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[0];

// ---- Hashtags

/** Hashtags written in the text, without the #. */
export function findTags(text: string): string[] {
  return [...text.matchAll(/(?:^|[^\p{L}\p{N}_&/])#([\p{L}\p{M}\p{N}_]*[\p{L}\p{M}_][\p{L}\p{M}\p{N}_]*)/gu)].map((m) => m[1]);
}
export const countMentions = (text: string) => [...text.matchAll(/(?:^|[^\p{L}\p{N}_])@[\p{L}\p{N}_.]+/gu)].length;

export interface TagOpts {
  from: 'tags' | 'lines' | 'words';
  style: 'keep' | 'camel' | 'lower';
  unique: boolean;
  sort: boolean;
  limit: number;
  sep: 'space' | 'line' | 'comma';
}

const STOP = new Set('a an and are as at be but by for from has have i in is it its of on or our so that the this to was we with you your'.split(' '));

/** Turns a phrase into one tag: words joined, nothing a tag can't hold. */
export function toTag(phrase: string, style: TagOpts['style']): string {
  const words = phrase
    .normalize('NFC')
    .replace(/^#+/, '')
    .split(/[^\p{L}\p{M}\p{N}_]+/u)
    .filter(Boolean);
  if (!words.length) return '';
  if (style === 'lower') return words.join('').toLowerCase();
  if (style === 'camel') return words.map((w) => w[0].toUpperCase() + (w === w.toUpperCase() && w.length > 1 ? w.slice(1).toLowerCase() : w.slice(1))).join('');
  return words.join('');
}

export function formatTags(text: string, o: TagOpts): { tags: string[]; dropped: number; dupes: number } {
  let raw: string[];
  if (o.from === 'tags') raw = findTags(text);
  else if (o.from === 'lines') raw = text.split(/\n|,/);
  else raw = text.split(/\s+/).filter((w) => !STOP.has(w.toLowerCase().replace(/[^\p{L}]/gu, '')));
  let tags = raw.map((t) => toTag(t, o.style)).filter((t) => t && !/^\d+$/.test(t));
  let dupes = 0;
  if (o.unique) {
    const seen = new Set<string>();
    tags = tags.filter((t) => {
      const k = t.toLowerCase();
      if (seen.has(k)) {
        dupes += 1;
        return false;
      }
      seen.add(k);
      return true;
    });
  }
  if (o.sort) tags = [...tags].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  const dropped = o.limit > 0 ? Math.max(0, tags.length - o.limit) : 0;
  if (o.limit > 0) tags = tags.slice(0, o.limit);
  return { tags, dropped, dupes };
}
export const joinTags = (tags: string[], sep: TagOpts['sep']) => tags.map((t) => `#${t}`).join(sep === 'line' ? '\n' : sep === 'comma' ? ', ' : ' ');

// ---- Line breaks that survive posting

export const BLANKS = {
  braille: '⠀',
  invisible: '⁣',
  dot: '.',
} as const;

export interface BreakOpts {
  filler: keyof typeof BLANKS;
  /** Most blank lines in a row; 0 keeps them all. */
  maxBlank: number;
  /** Space out every paragraph line with a blank line. */
  spread: boolean;
  bullets: boolean;
}

/**
 * Apps fold runs of blank lines (and lines with only spaces) into one or none.
 * A blank line holding one invisible character is left alone.
 */
export function keepBreaks(text: string, o: BreakOpts): string {
  const fills = new Set<string>(Object.values(BLANKS));
  let lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t ]+$/u, ''));
  lines = lines.map((l) => (fills.has(l.trim()) ? '' : l));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (o.bullets) lines = lines.map((l) => l.replace(/^\s*(?:[-*+•▪◦]|\d+[.)])\s+/, '• '));
  const out: string[] = [];
  let run = 0;
  for (const l of lines) {
    if (!l.trim()) {
      run += 1;
      if (!o.maxBlank || run <= o.maxBlank) out.push(BLANKS[o.filler]);
      continue;
    }
    if (o.spread && out.length && run === 0 && !/^• /.test(l)) out.push(BLANKS[o.filler]);
    run = 0;
    out.push(l);
  }
  return out.join('\n');
}

// ---- Threads

export interface ThreadOpts {
  max: number;
  count: (t: string) => number;
  number: 'end' | 'start' | 'none';
  /** Start a new post at each paragraph. */
  paragraphs: boolean;
}

const sentences = (p: string) => {
  const s = seg && 'Segmenter' in Intl ? [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(p)].map((x) => x.segment) : p.split(/(?<=[.!?…])\s+/);
  return s.map((x) => x.trim()).filter(Boolean);
};

/** Splits a long text into posts under a limit, at sentence ends where it can, then words. */
export function splitThread(text: string, o: ThreadOpts): string[] {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  // A line of --- (or ===) forces a new post.
  const chunks = clean.split(/\n\s*(?:-{3,}|={3,})\s*\n/);
  // Guess the number length, then redo if the count grows past it.
  let guess = 1;
  for (let tries = 0; tries < 4; tries++) {
    const tag = (i: number, n: number) => (o.number === 'none' ? '' : o.number === 'end' ? ` ${i}/${n}` : `${i}/${n} `);
    const room = o.max - (o.number === 'none' ? 0 : o.count(tag(guess, guess)));
    const posts = pack(chunks, Math.max(20, room), o);
    const n = posts.length;
    if (String(n).length <= String(guess).length || o.number === 'none') return posts.map((p, i) => (o.number === 'end' ? p + tag(i + 1, n) : o.number === 'start' ? tag(i + 1, n) + p : p));
    guess = n;
  }
  return [];
}

function pack(chunks: string[], room: number, o: ThreadOpts): string[] {
  const posts: string[] = [];
  for (const chunk of chunks) {
    const paras = chunk.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    let cur = '';
    const push = () => {
      if (cur.trim()) posts.push(cur.trim());
      cur = '';
    };
    paras.forEach((para, pi) => {
      if (o.paragraphs && pi > 0) push();
      const joiner = cur ? '\n\n' : '';
      if (o.count(cur + joiner + para) <= room) {
        cur += joiner + para;
        return;
      }
      for (const s of sentences(para)) {
        const j = cur ? (cur.endsWith('\n\n') ? '' : ' ') : '';
        if (o.count(cur + j + s) <= room) {
          cur += j + s;
          continue;
        }
        push();
        if (o.count(s) <= room) {
          cur = s;
          continue;
        }
        // A sentence too long for one post: break between words.
        for (const w of s.split(/\s+/)) {
          const jw = cur ? ' ' : '';
          if (o.count(cur + jw + w) <= room) cur += jw + w;
          else {
            push();
            let word = w;
            while (o.count(word) > room) {
              const gs = graphemes(word);
              let k = gs.length;
              while (k > 1 && o.count(gs.slice(0, k).join('')) > room) k -= 1;
              posts.push(gs.slice(0, k).join(''));
              word = gs.slice(k).join('');
            }
            cur = word;
          }
        }
      }
      if (!o.paragraphs) cur += '\n\n';
    });
    push();
  }
  return posts.map((p) => p.replace(/\n{3,}/g, '\n\n').trim());
}
