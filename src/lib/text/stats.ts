// Counting and readability for plain text. Works for any language that
// Intl.Segmenter knows; readability scores are English formulas.

const wordSeg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
const sentSeg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'sentence' }) : null;

export interface Word {
  text: string;
  index: number;
}

export function words(text: string): Word[] {
  if (wordSeg) {
    const out: Word[] = [];
    for (const s of wordSeg.segment(text)) if (s.isWordLike) out.push({ text: s.segment, index: s.index });
    return out;
  }
  return [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)].map((m) => ({ text: m[0], index: m.index ?? 0 }));
}

export interface Sentence {
  text: string;
  index: number;
  words: number;
}

const ABBR = /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|No|Fig|Inc|Ltd|Co)\.$/i;

/** Sentences, with common abbreviations ("Dr.", "e.g.") kept inside their sentence. */
export function sentences(text: string): Sentence[] {
  const raw: { text: string; index: number }[] = [];
  if (sentSeg) for (const s of sentSeg.segment(text)) raw.push({ text: s.segment, index: s.index });
  else for (const m of text.matchAll(/[^.!?。！？]+(?:[.!?。！？]+["'”’)]*|$)\s*/gu)) raw.push({ text: m[0], index: m.index ?? 0 });
  // Paragraph breaks always end a sentence, even without a full stop.
  const split: { text: string; index: number }[] = [];
  for (const r of raw) {
    let at = 0;
    for (const part of r.text.split(/(\n\s*\n|\n(?=\s*(?:[-*•]|\d+[.)])\s))/)) {
      if (part && !/^\s+$/.test(part)) split.push({ text: part, index: r.index + at });
      at += part.length;
    }
  }
  const merged: { text: string; index: number }[] = [];
  for (const r of split) {
    const prev = merged[merged.length - 1];
    if (prev && ABBR.test(prev.text.trimEnd()) && !/\n\s*\n/.test(prev.text)) prev.text += r.text;
    else merged.push({ ...r });
  }
  return merged
    .map((r) => ({ text: r.text.trim(), index: r.index + (r.text.length - r.text.trimStart().length), words: words(r.text).length }))
    .filter((r) => r.words > 0);
}

export interface Paragraph {
  text: string;
  index: number;
  words: number;
  sentences: number;
}

/** Blocks of text separated by at least one empty line. */
export function paragraphs(text: string, singleLine = false): Paragraph[] {
  const out: Paragraph[] = [];
  const re = singleLine ? /[^\n]+/g : /\S[\s\S]*?(?=\n\s*\n|\s*$)/g;
  for (const m of text.matchAll(re)) {
    const t = m[0].trim();
    if (!t) continue;
    out.push({ text: t, index: m.index ?? 0, words: words(t).length, sentences: sentences(t).length });
  }
  return out;
}

export function lines(text: string): string[] {
  return text === '' ? [] : text.split(/\r\n|\r|\n/);
}

/** English syllable estimate, good enough for readability formulas. */
export function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export const STOP_WORDS = new Set(
  'a an and are as at be but by for from has have he her his i if in into is it its of on or our she so than that the their them then there these they this to was we were what when which who will with you your not no can do does did been being also more most other some such only own same too very just over under about after before between both each few up down out off again further once here why how all any would could should may might must shall me my mine him hers us ours yours am had having were while because until against through during above below where whom those let lets'.split(
    ' ',
  ),
);

export interface Counts {
  characters: number;
  charactersNoSpaces: number;
  letters: number;
  digits: number;
  spaces: number;
  punctuation: number;
  words: number;
  uniqueWords: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  nonEmptyLines: number;
  bytes: number;
}

const graphemeSeg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** Characters as a person sees them: an emoji or an accented letter counts once. */
export function charCount(text: string): number {
  if (!graphemeSeg) return [...text].length;
  let n = 0;
  for (const _ of graphemeSeg.segment(text)) n += 1;
  return n;
}

export function counts(text: string): Counts {
  const ws = words(text);
  const ls = lines(text);
  return {
    characters: charCount(text),
    charactersNoSpaces: charCount(text.replace(/\s/g, '')),
    letters: (text.match(/\p{L}/gu) ?? []).length,
    digits: (text.match(/\p{N}/gu) ?? []).length,
    spaces: (text.match(/\s/g) ?? []).length,
    punctuation: (text.match(/[\p{P}\p{S}]/gu) ?? []).length,
    words: ws.length,
    uniqueWords: new Set(ws.map((w) => w.text.toLowerCase())).size,
    sentences: sentences(text).length,
    paragraphs: paragraphs(text).length,
    lines: ls.length,
    nonEmptyLines: ls.filter((l) => l.trim()).length,
    bytes: new TextEncoder().encode(text).length,
  };
}

/** "4 min 20 sec" style duration for a word count at a given speed. */
export function duration(wordCount: number, wpm: number): string {
  const sec = Math.round((wordCount / wpm) * 60);
  if (!wordCount) return '0 sec';
  if (sec < 60) return `${Math.max(1, sec)} sec`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h} h ${m} min`;
  return s && m < 10 ? `${m} min ${s} sec` : `${Math.round(sec / 60)} min`;
}

export interface Readability {
  fleschEase: number;
  fleschGrade: number;
  gunningFog: number;
  smog: number;
  colemanLiau: number;
  ari: number;
  /** Average of the grade-level scores. */
  grade: number;
  avgSentenceWords: number;
  avgWordLetters: number;
  avgSyllables: number;
  complexWords: number;
}

export function readability(text: string): Readability | null {
  const ws = words(text).filter((w) => /\p{L}/u.test(w.text));
  const ss = Math.max(1, sentences(text).length);
  if (ws.length < 1) return null;
  const nw = ws.length;
  const letters = ws.reduce((n, w) => n + (w.text.match(/\p{L}/gu) ?? []).length, 0);
  const syl = ws.map((w) => syllables(w.text));
  const totalSyl = syl.reduce((a, b) => a + b, 0);
  const complex = syl.filter((s) => s >= 3).length;
  const fleschEase = 206.835 - 1.015 * (nw / ss) - 84.6 * (totalSyl / nw);
  const fleschGrade = 0.39 * (nw / ss) + 11.8 * (totalSyl / nw) - 15.59;
  const gunningFog = 0.4 * (nw / ss + 100 * (complex / nw));
  const smog = 1.043 * Math.sqrt(complex * (30 / ss)) + 3.1291;
  const L = (letters / nw) * 100;
  const S = (ss / nw) * 100;
  const colemanLiau = 0.0588 * L - 0.296 * S - 15.8;
  const ari = 4.71 * (letters / nw) + 0.5 * (nw / ss) - 21.43;
  const grades = [fleschGrade, gunningFog, smog, colemanLiau, ari].map((g) => Math.max(0, g));
  return {
    fleschEase: Math.max(0, Math.min(100, fleschEase)),
    fleschGrade: Math.max(0, fleschGrade),
    gunningFog: Math.max(0, gunningFog),
    smog: Math.max(0, smog),
    colemanLiau: Math.max(0, colemanLiau),
    ari: Math.max(0, ari),
    grade: grades.reduce((a, b) => a + b, 0) / grades.length,
    avgSentenceWords: nw / ss,
    avgWordLetters: letters / nw,
    avgSyllables: totalSyl / nw,
    complexWords: complex,
  };
}

export function easeLabel(score: number): string {
  if (score >= 90) return 'Very easy';
  if (score >= 80) return 'Easy';
  if (score >= 70) return 'Fairly easy';
  if (score >= 60) return 'Plain English';
  if (score >= 50) return 'Fairly hard';
  if (score >= 30) return 'Hard';
  return 'Very hard';
}

/** How often each word appears, most frequent first. */
export function wordFrequency(text: string, opts: { skipStopWords?: boolean; minLength?: number; caseSensitive?: boolean } = {}): [string, number][] {
  const freq = new Map<string, number>();
  for (const w of words(text)) {
    const k = opts.caseSensitive ? w.text : w.text.toLowerCase();
    if (opts.minLength && [...k].length < opts.minLength) continue;
    if (opts.skipStopWords && STOP_WORDS.has(k.toLowerCase())) continue;
    if (/^\p{N}+$/u.test(k)) continue;
    freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export const fmt = (n: number, d = 0) => n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
