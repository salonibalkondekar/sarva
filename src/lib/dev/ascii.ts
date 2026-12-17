// The ASCII table, and the upper half (128–255) as three common 8-bit code pages.

export type Upper = 'latin1' | 'cp1252' | 'mac';
export const UPPER: { value: Upper; label: string }[] = [
  { value: 'latin1', label: 'Latin-1' },
  { value: 'cp1252', label: 'Windows-1252' },
  { value: 'mac', label: 'Mac Roman' },
];

export interface Entry {
  /** The byte, 0–255. */
  n: number;
  ch: string;
  /** Unicode code point of the character this byte stands for, or -1 for unused. */
  cp: number;
  name: string;
  abbr?: string;
  caret?: string;
  esc?: string;
  note?: string;
  entity?: string;
}

// [abbreviation, name, short escape, what it's used for now]
const C0: [string, string, string?, string?][] = [
  ['NUL', 'Null', '\\0', 'Marks the end of a string in C'],
  ['SOH', 'Start of heading'],
  ['STX', 'Start of text'],
  ['ETX', 'End of text', undefined, 'Ctrl+C: stops the running program'],
  ['EOT', 'End of transmission', undefined, 'Ctrl+D: ends input in a terminal'],
  ['ENQ', 'Enquiry'],
  ['ACK', 'Acknowledge'],
  ['BEL', 'Bell', '\\a', 'Makes a terminal beep'],
  ['BS', 'Backspace', '\\b'],
  ['HT', 'Tab', '\\t'],
  ['LF', 'Line feed', '\\n', 'Ends lines on Linux and macOS'],
  ['VT', 'Vertical tab', '\\v'],
  ['FF', 'Form feed', '\\f', 'Ctrl+L: clears a terminal'],
  ['CR', 'Carriage return', '\\r', 'Windows ends lines with CR then LF'],
  ['SO', 'Shift out'],
  ['SI', 'Shift in'],
  ['DLE', 'Data link escape'],
  ['DC1', 'Device control 1 (XON)', undefined, 'Ctrl+Q: resumes terminal output'],
  ['DC2', 'Device control 2'],
  ['DC3', 'Device control 3 (XOFF)', undefined, 'Ctrl+S: pauses terminal output'],
  ['DC4', 'Device control 4'],
  ['NAK', 'Negative acknowledge'],
  ['SYN', 'Synchronous idle'],
  ['ETB', 'End of transmission block'],
  ['CAN', 'Cancel'],
  ['EM', 'End of medium'],
  ['SUB', 'Substitute', undefined, 'Ctrl+Z: end of file on Windows, pauses a program on Unix'],
  ['ESC', 'Escape', '\\x1B', 'Starts terminal colour and cursor codes'],
  ['FS', 'File separator'],
  ['GS', 'Group separator'],
  ['RS', 'Record separator'],
  ['US', 'Unit separator'],
];

// the C1 control codes Latin-1 puts at 128–159
const C1 = [
  'PAD', 'HOP', 'BPH:Break permitted here', 'NBH:No break here', 'IND:Index', 'NEL:Next line', 'SSA:Start of selected area', 'ESA:End of selected area',
  'HTS:Tab set', 'HTJ:Tab with justification', 'VTS:Line tab set', 'PLD:Partial line down', 'PLU:Partial line up', 'RI:Reverse line feed', 'SS2:Single shift 2', 'SS3:Single shift 3',
  'DCS:Device control string', 'PU1:Private use 1', 'PU2:Private use 2', 'STS:Set transmit state', 'CCH:Cancel character', 'MW:Message waiting', 'SPA:Start of protected area', 'EPA:End of protected area',
  'SOS:Start of string', 'SGC', 'SCI:Single character introducer', 'CSI:Control sequence introducer', 'ST:String terminator', 'OSC:Operating system command', 'PM:Privacy message', 'APC:Application program command',
];

const PRINTABLE: Record<number, string> = {
  32: 'Space', 33: 'Exclamation mark', 34: 'Double quote', 35: 'Hash', 36: 'Dollar sign', 37: 'Percent sign', 38: 'Ampersand', 39: 'Apostrophe',
  40: 'Left parenthesis', 41: 'Right parenthesis', 42: 'Asterisk', 43: 'Plus sign', 44: 'Comma', 45: 'Hyphen-minus', 46: 'Full stop', 47: 'Slash',
  58: 'Colon', 59: 'Semicolon', 60: 'Less-than sign', 61: 'Equals sign', 62: 'Greater-than sign', 63: 'Question mark', 64: 'At sign',
  91: 'Left square bracket', 92: 'Backslash', 93: 'Right square bracket', 94: 'Caret', 95: 'Underscore', 96: 'Backtick',
  123: 'Left curly brace', 124: 'Vertical bar', 125: 'Right curly brace', 126: 'Tilde',
};
const DIGITS = 'zero one two three four five six seven eight nine'.split(' ');

const ASCII_ENTITIES: Record<string, string> = {
  '\t': 'Tab', '\n': 'NewLine', '!': 'excl', '"': 'quot', '#': 'num', $: 'dollar', '%': 'percnt', '&': 'amp', "'": 'apos', '(': 'lpar', ')': 'rpar', '*': 'ast',
  '+': 'plus', ',': 'comma', '.': 'period', '/': 'sol', ':': 'colon', ';': 'semi', '<': 'lt', '=': 'equals', '>': 'gt', '?': 'quest', '@': 'commat',
  '[': 'lsqb', '\\': 'bsol', ']': 'rsqb', '^': 'Hat', _: 'lowbar', '`': 'grave', '{': 'lcub', '|': 'vert', '}': 'rcub',
};
const LATIN1_NAMES =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ');
const MORE_ENTITIES: Record<number, string> = {
  0x20ac: 'euro', 0x201a: 'sbquo', 0x192: 'fnof', 0x201e: 'bdquo', 0x2026: 'hellip', 0x2020: 'dagger', 0x2021: 'Dagger', 0x2c6: 'circ', 0x2030: 'permil', 0x160: 'Scaron',
  0x2039: 'lsaquo', 0x152: 'OElig', 0x17d: 'Zcaron', 0x2018: 'lsquo', 0x2019: 'rsquo', 0x201c: 'ldquo', 0x201d: 'rdquo', 0x2022: 'bull', 0x2013: 'ndash', 0x2014: 'mdash',
  0x2dc: 'tilde', 0x2122: 'trade', 0x161: 'scaron', 0x203a: 'rsaquo', 0x153: 'oelig', 0x17e: 'zcaron', 0x178: 'Yuml', 0x2260: 'ne', 0x221e: 'infin', 0x2264: 'le',
  0x2265: 'ge', 0x2202: 'part', 0x2211: 'sum', 0x220f: 'prod', 0x3c0: 'pi', 0x222b: 'int', 0x3a9: 'Omega', 0x221a: 'radic', 0x2248: 'asymp', 0x25ca: 'loz', 0x2044: 'frasl',
  0x131: 'imath', 0x2d8: 'breve', 0x2d9: 'dot', 0x2da: 'ring', 0x2dd: 'dblac', 0x2db: 'ogon', 0x2c7: 'caron',
};

/** The HTML named entity for a character, if it has a well-known one. */
export function entityName(ch: string): string | undefined {
  const cp = ch.codePointAt(0)!;
  if (ASCII_ENTITIES[ch]) return ASCII_ENTITIES[ch];
  if (cp >= 160 && cp <= 255) return LATIN1_NAMES[cp - 160];
  return MORE_ENTITIES[cp];
}

const decoders: Partial<Record<Upper, TextDecoder>> = {};
function decode(n: number, set: Upper): string {
  if (set === 'latin1') return String.fromCharCode(n);
  decoders[set] ??= new TextDecoder(set === 'cp1252' ? 'windows-1252' : 'macintosh');
  return decoders[set]!.decode(Uint8Array.of(n));
}

/** Unicode names read like sentences: "Latin small letter é with acute". */
export function niceName(unicodeName: string): string {
  const s = unicodeName.toLowerCase().replace(/\b(capital (?:letter|ligature) )([a-z]+)\b/g, (_, a, b) => a + b.toUpperCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** One byte. names maps a code point to its Unicode name, for the upper half. */
export function entry(n: number, set: Upper, names?: (cp: number) => string | undefined): Entry {
  if (n < 32 || n === 127) {
    const [abbr, name, esc, note] = n === 127 ? ['DEL', 'Delete', undefined, 'Once punched out mistakes on paper tape'] : C0[n];
    const caret = n === 127 ? '^?' : '^' + String.fromCharCode(n + 64);
    return { n, ch: String.fromCharCode(n), cp: n, name, abbr, caret, esc, note, entity: entityName(String.fromCharCode(n)) };
  }
  if (n < 128) {
    const ch = String.fromCharCode(n);
    const name = PRINTABLE[n] ?? (n >= 48 && n <= 57 ? `Digit ${DIGITS[n - 48]}` : n >= 65 && n <= 90 ? `Capital ${ch}` : `Small ${ch}`);
    return { n, ch, cp: n, name, entity: entityName(ch) };
  }
  const ch = decode(n, set);
  const cp = ch.codePointAt(0)!;
  if (cp >= 0x80 && cp <= 0x9f) {
    // windows-1252 leaves five bytes unused; Latin-1 has control codes here
    if (set === 'cp1252') return { n, ch: '', cp: -1, name: 'Not used' };
    const [abbr, name] = C1[cp - 0x80].split(':');
    return { n, ch, cp, name: name || 'Control (C1)', abbr };
  }
  const nm = names?.(cp);
  return { n, ch, cp, name: nm ? niceName(nm) : '', entity: entityName(ch) };
}

export function table(from: number, to: number, set: Upper, names?: (cp: number) => string | undefined): Entry[] {
  const out: Entry[] = [];
  for (let n = from; n <= to; n++) out.push(entry(n, set, names));
  return out;
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** Every way to write the character, for the detail view. */
export function forms(e: Entry): [string, string, string][] {
  const out: [string, string, string][] = [
    ['Decimal', String(e.n), 'dec'],
    ['Hex', `0x${hex2(e.n)}`, 'hex'],
    ['Octal', `0${e.n.toString(8)}`, 'oct'],
    ['Binary', e.n.toString(2).padStart(8, '0'), 'bin'],
  ];
  if (e.cp < 0) return out;
  const u = e.cp.toString(16).toUpperCase().padStart(4, '0');
  if (e.cp !== e.n) out.push(['Unicode', `U+${u}`, 'unicode']);
  if (e.caret) out.push(['Caret', e.caret, 'caret'], ['Typed as', e.n === 127 ? 'Ctrl+?' : `Ctrl+${e.caret.slice(1)}`, 'ctrl']);
  out.push(['Escape', e.esc ?? (e.cp < 256 ? `\\x${hex2(e.cp)}` : `\\u${u}`), 'esc']);
  out.push(['HTML', [e.entity && `&${e.entity};`, `&#${e.cp};`, `&#x${e.cp.toString(16).toUpperCase()};`].filter(Boolean).join('  '), 'html']);
  const bytes = [...new TextEncoder().encode(e.ch)];
  out.push(['In a URL', bytes.map((b) => '%' + hex2(b)).join(''), 'url']);
  if (e.n > 127 || e.cp > 127) out.push(['UTF-8 bytes', bytes.map(hex2).join(' '), 'utf8']);
  return out;
}

/** Does the row match what's typed in the search box? 2 for an exact hit, 1 for a name that contains it. */
export function score(e: Entry, raw: string): number {
  if (!matches(e, raw)) return 0;
  const q = raw.trim().toLowerCase();
  return q && e.name.toLowerCase().includes(q) && e.abbr?.toLowerCase() !== q && e.entity?.toLowerCase() !== q ? 1 : 2;
}

export function matches(e: Entry, raw: string): boolean {
  const q = raw.trim() ? raw.trim() : raw;
  if (!q) return true;
  if ([...q].length === 1 && q === e.ch) return true;
  if (/^\d+$/.test(q) && +q === e.n) return true;
  const h = q.match(/^(?:0x|\\x|%|&#x)([0-9a-f]{1,2});?$/i) ?? q.match(/^([0-9a-f]{2})h$/i);
  if (h && parseInt(h[1], 16) === e.n) return true;
  const d = q.match(/^&#(\d+);?$/);
  if (d && +d[1] === e.cp) return true;
  const l = q.toLowerCase();
  if (e.caret && q === e.caret) return true;
  if (e.esc && q === e.esc) return true;
  if (e.entity && (q === `&${e.entity};` || q === `&${e.entity}` || l === e.entity.toLowerCase())) return true;
  if (e.abbr && l === e.abbr.toLowerCase()) return true;
  return q.length > 1 && /[a-z]/i.test(q) && e.name.toLowerCase().includes(l);
}

/** What shows in the "Char" column: control codes get their abbreviation. */
export function shown(e: Entry): string {
  if (e.cp < 0) return '';
  if (e.abbr) return e.abbr;
  if (e.n === 32) return 'SP';
  if (e.cp === 0xa0) return 'NBSP';
  if (e.cp === 0xad) return 'SHY';
  return e.ch;
}
