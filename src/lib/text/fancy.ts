// "Fancy" text: plain letters swapped for look-alike Unicode characters
// (mathematical letters, circled and squared letters, small capitals,
// upside-down letters and combining lines). And the way back to plain text.

const A = 65;
const a = 97;
const ZERO = 48;
const chr = (cp: number) => String.fromCodePoint(cp);

interface Block {
  upper?: number;
  lower?: number;
  digit?: number;
  /** Letters missing from the block that live elsewhere in Unicode. */
  holes?: Record<string, string>;
}

const BLOCKS = {
  bold: { upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce },
  italic: { upper: 0x1d434, lower: 0x1d44e, holes: { h: 'ℎ' } },
  boldItalic: { upper: 0x1d468, lower: 0x1d482 },
  script: { upper: 0x1d49c, lower: 0x1d4b6, holes: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' } },
  boldScript: { upper: 0x1d4d0, lower: 0x1d4ea },
  fraktur: { upper: 0x1d504, lower: 0x1d51e, holes: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' } },
  boldFraktur: { upper: 0x1d56c, lower: 0x1d586 },
  double: { upper: 0x1d538, lower: 0x1d552, digit: 0x1d7d8, holes: { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' } },
  sans: { upper: 0x1d5a0, lower: 0x1d5ba, digit: 0x1d7e2 },
  sansBold: { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  sansItalic: { upper: 0x1d608, lower: 0x1d622 },
  sansBoldItalic: { upper: 0x1d63c, lower: 0x1d656 },
  mono: { upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 },
  circled: { upper: 0x24b6, lower: 0x24d0 },
  squared: { upper: 0x1f130, lower: 0x1f130 },
  negCircled: { upper: 0x1f150, lower: 0x1f150 },
  negSquared: { upper: 0x1f170, lower: 0x1f170 },
  parens: { upper: 0x249c, lower: 0x249c },
} satisfies Record<string, Block>;

function fromBlock(text: string, b: Block, extraDigits?: (d: number) => string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (b.holes?.[ch]) out += b.holes[ch];
    else if (c >= A && c <= 90 && b.upper) out += chr(b.upper + c - A);
    else if (c >= a && c <= 122 && b.lower) out += chr(b.lower + c - a);
    else if (c >= ZERO && c <= 57 && b.digit) out += chr(b.digit + c - ZERO);
    else if (c >= ZERO && c <= 57 && extraDigits) out += extraDigits(c - ZERO);
    else out += ch;
  }
  return out;
}

const mapChars = (text: string, m: Record<string, string>) => [...text].map((ch) => m[ch] ?? m[ch.toLowerCase()] ?? ch).join('');

const SMALL_CAPS: Record<string, string> = Object.fromEntries('abcdefghijklmnopqrstuvwxyz'.split('').map((ch, i) => [ch, 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'[i]]));
const TINY: Record<string, string> = Object.fromEntries('abcdefghijklmnopqrstuvwxyz0123456789+-=()'.split('').map((ch, i) => [ch, [...'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖᑫʳˢᵗᵘᵛʷˣʸᶻ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾'][i]]));

const FLIP: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: 'ꓭ', C: 'Ɔ', D: 'ꓷ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ꓘ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ꓤ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
  '.': '˙', ',': "'", "'": ',', '"': '„', '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '&': '⅋', _: '‾', ';': '؛',
};

const g = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s: string) => (g ? [...g.segment(s)].map((x) => x.segment) : [...s]);

const combine = (text: string, mark: string) => graphemes(text).map((ch) => (/\s/.test(ch) ? ch : ch + mark)).join('');

export interface Style {
  id: string;
  name: string;
  make: (t: string) => string;
}

export const STYLES: Style[] = [
  { id: 'bold', name: 'Bold', make: (t) => fromBlock(t, BLOCKS.bold) },
  { id: 'italic', name: 'Italic', make: (t) => fromBlock(t, BLOCKS.italic) },
  { id: 'boldItalic', name: 'Bold italic', make: (t) => fromBlock(t, BLOCKS.boldItalic) },
  { id: 'sansBold', name: 'Bold sans', make: (t) => fromBlock(t, BLOCKS.sansBold) },
  { id: 'sansItalic', name: 'Italic sans', make: (t) => fromBlock(t, BLOCKS.sansItalic) },
  { id: 'sansBoldItalic', name: 'Bold italic sans', make: (t) => fromBlock(t, BLOCKS.sansBoldItalic) },
  { id: 'script', name: 'Cursive', make: (t) => fromBlock(t, BLOCKS.script) },
  { id: 'boldScript', name: 'Bold cursive', make: (t) => fromBlock(t, BLOCKS.boldScript) },
  { id: 'fraktur', name: 'Gothic', make: (t) => fromBlock(t, BLOCKS.fraktur) },
  { id: 'boldFraktur', name: 'Bold gothic', make: (t) => fromBlock(t, BLOCKS.boldFraktur) },
  { id: 'double', name: 'Outline', make: (t) => fromBlock(t, BLOCKS.double) },
  { id: 'mono', name: 'Typewriter', make: (t) => fromBlock(t, BLOCKS.mono) },
  { id: 'sans', name: 'Sans', make: (t) => fromBlock(t, BLOCKS.sans) },
  { id: 'smallCaps', name: 'Small caps', make: (t) => mapChars(t, SMALL_CAPS) },
  { id: 'tiny', name: 'Tiny raised', make: (t) => mapChars(t, TINY) },
  { id: 'circled', name: 'Bubbles', make: (t) => fromBlock(t, BLOCKS.circled, (d) => (d === 0 ? '⓪' : chr(0x2460 + d - 1))) },
  { id: 'negCircled', name: 'Dark bubbles', make: (t) => fromBlock(t.toUpperCase(), BLOCKS.negCircled, (d) => (d === 0 ? '⓿' : chr(0x2776 + d - 1))) },
  { id: 'squared', name: 'Squares', make: (t) => fromBlock(t.toUpperCase(), BLOCKS.squared) },
  { id: 'negSquared', name: 'Dark squares', make: (t) => fromBlock(t.toUpperCase(), BLOCKS.negSquared) },
  { id: 'parens', name: 'In brackets', make: (t) => fromBlock(t.toLowerCase(), BLOCKS.parens, (d) => (d === 0 ? '0' : chr(0x2474 + d - 1))) },
  { id: 'wide', name: 'Wide', make: (t) => [...t].map((ch) => { const c = ch.codePointAt(0)!; return c === 32 ? '　' : c > 32 && c < 127 ? chr(c + 0xfee0) : ch; }).join('') },
  { id: 'upsideDown', name: 'Upside down', make: (t) => graphemes(mapChars(t, FLIP)).reverse().join('') },
  { id: 'flipped', name: 'Upside down, not reversed', make: (t) => mapChars(t, FLIP) },
  { id: 'mirror', name: 'Backwards', make: (t) => graphemes(t).reverse().join('') },
  { id: 'strike', name: 'Strikethrough', make: (t) => combine(t, '̶') },
  { id: 'slash', name: 'Slashed', make: (t) => combine(t, '̸') },
  { id: 'underline', name: 'Underlined', make: (t) => combine(t, '̲') },
  { id: 'doubleUnderline', name: 'Double underline', make: (t) => combine(t, '̳') },
  { id: 'overline', name: 'Overlined', make: (t) => combine(t, '̅') },
  { id: 'wavy', name: 'Wavy underline', make: (t) => combine(t, '̰') },
  { id: 'crossed', name: 'Crossed out', make: (t) => combine(t, '̽') },
];

/** Which styles each tool page shows; the first is the one Copy uses. */
export const SLUG_STYLES: Record<string, string[]> = {
  'fancy-text-generator': STYLES.map((s) => s.id),
  'bold-text-generator': ['bold', 'sansBold', 'boldItalic', 'sansBoldItalic', 'boldScript', 'boldFraktur', 'double'],
  'italic-text-generator': ['italic', 'sansItalic', 'boldItalic', 'sansBoldItalic', 'script'],
  'cursive-text-generator': ['script', 'boldScript', 'italic', 'boldItalic'],
  'strikethrough-text': ['strike', 'slash', 'crossed', 'underline', 'doubleUnderline', 'overline', 'wavy'],
  'upside-down-text': ['upsideDown', 'flipped', 'mirror'],
  'small-caps-text': ['smallCaps', 'tiny'],
  'bubble-text': ['circled', 'negCircled', 'squared', 'negSquared', 'parens'],
};

// ---- Back to plain text

const UNFLIP: Record<string, string> = {};
for (const [k, v] of Object.entries(FLIP)) if (k !== v && !(v in UNFLIP) && !/[a-z]/i.test(v)) UNFLIP[v] = k;
const UNSMALL: Record<string, string> = Object.fromEntries(Object.entries(SMALL_CAPS).filter(([k, v]) => k !== v).map(([k, v]) => [v, k]));
const FLIP_ONLY = new RegExp(`[${Object.keys(UNFLIP).filter((c) => !/[()[\]{}<>,.'"!?_;&\-\\^]/.test(c)).join('')}]`, 'gu');

export interface PlainOpts {
  keepAccents: boolean;
  unflip: boolean;
  keepEmoji: boolean;
}

export function toPlain(text: string, o: PlainOpts): string {
  let t = text;
  // Dark bubbles and dark squares have no standard plain form; map their ranges by hand.
  t = t.replace(/[\u{1F150}-\u{1F169}]/gu, (c) => chr(A + c.codePointAt(0)! - 0x1f150));
  t = t.replace(/[\u{1F170}-\u{1F189}]/gu, (c) => chr(A + c.codePointAt(0)! - 0x1f170));
  t = t.replace(/[❶-❾]/g, (c) => String(c.codePointAt(0)! - 0x2775)).replace(/⓿/g, '0');
  t = t.replace(/　/g, ' ');
  // Upside-down lines: only where clearly upside down, so "pun" stays "pun".
  if (o.unflip)
    t = t
      .split('\n')
      .map((line) => ((line.match(FLIP_ONLY) ?? []).length >= 2 ? graphemes(line).reverse().map((ch) => UNFLIP[ch] ?? ({ q: 'b', b: 'q', d: 'p', p: 'd', u: 'n', n: 'u' } as Record<string, string>)[ch] ?? ch).join('') : line))
      .join('\n');
  t = [...t].map((ch) => UNSMALL[ch] ?? ch).join('');
  // NFKC turns mathematical, circled, squared, wide and raised letters into plain ones.
  t = t.normalize('NFKC').replace(/[⒜-⒵]/g, (c) => chr(a + c.codePointAt(0)! - 0x249c));
  // Lines and overlays added with combining marks.
  t = t.replace(/[̴̰̲̳̅-̸⃒⃥̽]/g, '');
  if (!o.keepAccents) t = t.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  if (!o.keepEmoji) t = t.replace(/[\p{Extended_Pictographic}️‍]/gu, '');
  return t;
}
