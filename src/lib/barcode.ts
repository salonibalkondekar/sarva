// 1D barcodes drawn as SVG: EAN-13, EAN-8, UPC-A, ITF-14, Code 128 and Code 39. No library needed.

export type Kind = 'code128' | 'code39' | 'ean13' | 'ean8' | 'upca' | 'itf14';

export const KINDS: { id: Kind; name: string; hint: string }[] = [
  { id: 'code128', name: 'Code 128', hint: 'Any text: letters, numbers, symbols' },
  { id: 'ean13', name: 'EAN-13', hint: '12 or 13 digits' },
  { id: 'upca', name: 'UPC-A', hint: '11 or 12 digits' },
  { id: 'ean8', name: 'EAN-8', hint: '7 or 8 digits' },
  { id: 'code39', name: 'Code 39', hint: 'A–Z, 0–9, space and - . $ / + %' },
  { id: 'itf14', name: 'ITF-14', hint: '13 or 14 digits, for cartons' },
];

/** GS1 check digit for the digits given (without their check digit). */
export function gs1Check(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

// EAN digit patterns (7 modules each, 1 = bar).
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map((p) => [...p].map((c) => (c === '1' ? '0' : '1')).join(''));
const G = R.map((p) => [...p].reverse().join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Bars as a run of modules: 1 = bar, 0 = space. `tall` marks guard bars that reach below the digits. */
export interface Bars {
  modules: string;
  tall?: boolean[];
  /** The text to print under it, placed per group: [start module, end module, text]. */
  groups?: [number, number, string][];
  /** Text left and right of the bars (EAN/UPC first and last digit). */
  left?: string;
  right?: string;
  /** The full value, with any check digit. */
  value: string;
  /** Plain text line under the bars (Code 128 / 39 / ITF). */
  text?: string;
  bearer?: boolean;
}

export interface Encoded {
  bars?: Bars;
  error?: string;
  /** A check digit we added or fixed. */
  note?: string;
}

function digitsFor(raw: string, len: number, name: string): { full?: string; error?: string; note?: string } {
  const d = raw.replace(/[\s-]/g, '');
  if (!/^\d*$/.test(d)) return { error: `${name} takes digits only.` };
  if (d.length === len - 1) {
    const c = gs1Check(d);
    return { full: d + c, note: `Check digit ${c} added.` };
  }
  if (d.length === len) {
    const c = gs1Check(d.slice(0, -1));
    if (c !== Number(d[len - 1])) return { error: `The last digit should be ${c}, not ${d[len - 1]}. Leave it off and it’s worked out for you.` };
    return { full: d };
  }
  return { error: `${name} needs ${len - 1} digits (or ${len} with the check digit). This has ${d.length}.` };
}

function ean13Bars(d: string): Bars {
  const par = PARITY[Number(d[0])];
  let m = '101';
  for (let i = 1; i <= 6; i++) m += (par[i - 1] === 'L' ? L : G)[Number(d[i])];
  m += '01010';
  for (let i = 7; i <= 12; i++) m += R[Number(d[i])];
  m += '101';
  const tall = [...m].map((_, i) => i < 3 || (i >= 45 && i < 50) || i >= 92);
  return { modules: m, tall, groups: [[3, 45, d.slice(1, 7)], [50, 92, d.slice(7)]], left: d[0], value: d };
}

export function encode(kind: Kind, raw: string): Encoded {
  const text = raw.trim();
  if (!text) return { error: 'Type something to encode.' };
  if (kind === 'ean13') {
    const r = digitsFor(text, 13, 'EAN-13');
    return r.full ? { bars: ean13Bars(r.full), note: r.note } : { error: r.error };
  }
  if (kind === 'upca') {
    const r = digitsFor(text, 12, 'UPC-A');
    if (!r.full) return { error: r.error };
    const b = ean13Bars(`0${r.full}`);
    // UPC-A prints the first and last digits outside, and its first and last digit bars are tall too.
    const tall = [...b.modules].map((_, i) => i < 10 || (i >= 45 && i < 50) || i >= 85);
    return { bars: { ...b, tall, value: r.full, left: r.full[0], right: r.full[11], groups: [[10, 45, r.full.slice(1, 6)], [50, 85, r.full.slice(6, 11)]] }, note: r.note };
  }
  if (kind === 'ean8') {
    const r = digitsFor(text, 8, 'EAN-8');
    if (!r.full) return { error: r.error };
    const d = r.full;
    let m = '101';
    for (let i = 0; i < 4; i++) m += L[Number(d[i])];
    m += '01010';
    for (let i = 4; i < 8; i++) m += R[Number(d[i])];
    m += '101';
    const tall = [...m].map((_, i) => i < 3 || (i >= 31 && i < 36) || i >= 64);
    return { bars: { modules: m, tall, groups: [[3, 31, d.slice(0, 4)], [36, 64, d.slice(4)]], value: d }, note: r.note };
  }
  if (kind === 'itf14') {
    const r = digitsFor(text, 14, 'ITF-14');
    if (!r.full) return { error: r.error };
    return { bars: { modules: itf(r.full), value: r.full, text: `${r.full[0]} ${r.full.slice(1, 3)} ${r.full.slice(3, 8)} ${r.full.slice(8, 13)} ${r.full[13]}`, bearer: true }, note: r.note };
  }
  if (kind === 'code39') {
    const t = text.toUpperCase();
    const bad = [...t].filter((c) => !(c in C39) || c === '*');
    if (bad.length) return { error: `Code 39 can’t hold ${[...new Set(bad)].map((c) => `“${c}”`).join(', ')}. Try Code 128 for any text.` };
    return { bars: { modules: code39(`*${t}*`), value: t, text: t }, note: t !== text ? 'Code 39 has capitals only.' : undefined };
  }
  const bad = [...text].filter((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) > 126);
  if (bad.length) return { error: `Code 128 holds plain keyboard characters (no ${[...new Set(bad)].slice(0, 3).map((c) => `“${c}”`).join(', ')}).` };
  return { bars: { modules: code128(text), value: text, text } };
}

// ── ITF (interleaved 2 of 5), wide = 3 modules ──
const ITF = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];
function itf(d: string): string {
  const w = (c: string) => (c === 'w' ? 3 : 1);
  let m = '1010';
  for (let i = 0; i < d.length; i += 2) {
    const a = ITF[Number(d[i])];
    const b = ITF[Number(d[i + 1])];
    for (let k = 0; k < 5; k++) m += '1'.repeat(w(a[k])) + '0'.repeat(w(b[k]));
  }
  return m + '111' + '0' + '1';
}

// ── Code 39: 9 elements (bar, space, …), 1 = wide (3 modules) ──
const C39: Record<string, string> = {
  '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000', '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101', '8': '100100100', '9': '001100100',
  A: '100001001', B: '001001001', C: '101001000', D: '000011001', E: '100011000', F: '001011000', G: '000001101', H: '100001100', I: '001001100', J: '000011100',
  K: '100000011', L: '001000011', M: '101000010', N: '000010011', O: '100010010', P: '001010010', Q: '000000111', R: '100000110', S: '001000110', T: '000010110',
  U: '110000001', V: '011000001', W: '111000000', X: '010010001', Y: '110010000', Z: '011010000', '-': '010000101', '.': '110000100', ' ': '011000100', '*': '010010100',
  $: '010101000', '/': '010100010', '+': '010001010', '%': '000101010',
};
function code39(t: string): string {
  let m = '';
  for (const c of t) {
    const p = C39[c];
    for (let k = 0; k < 9; k++) m += (k % 2 === 0 ? '1' : '0').repeat(p[k] === '1' ? 3 : 1);
    m += '0';
  }
  return m.slice(0, -1);
}

// ── Code 128: bar/space widths for values 0–106 ──
const C128 = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112'
).split(' ');

/** Values for the text, switching between set B (text) and set C (pairs of digits) to keep it short. */
export function code128Values(t: string): number[] {
  const vals: number[] = [];
  const digitsAt = (i: number) => {
    let n = 0;
    while (i + n < t.length && t[i + n] >= '0' && t[i + n] <= '9') n++;
    return n;
  };
  let set: 'B' | 'C' | null = null;
  let i = 0;
  while (i < t.length) {
    const run = digitsAt(i);
    // Digits are worth packing when there are 4+ of them (or the whole thing is 2+ digits).
    const useC = run >= 4 || (set === null && run === t.length && run >= 2) || (set === 'C' && run >= 2);
    if (useC) {
      if (set !== 'C') {
        // An odd run: write one digit in B first so the rest pair up.
        if (run % 2 === 1) {
          if (set === null) vals.push(104);
          set ??= 'B';
          vals.push(t.charCodeAt(i) - 32);
          i++;
          continue;
        }
        vals.push(set === null ? 105 : 99);
        set = 'C';
      }
      vals.push(Number(t.slice(i, i + 2)));
      i += 2;
    } else {
      if (set !== 'B') {
        vals.push(set === null ? 104 : 100);
        set = 'B';
      }
      vals.push(t.charCodeAt(i) - 32);
      i++;
    }
  }
  let sum = vals[0];
  for (let k = 1; k < vals.length; k++) sum += vals[k] * k;
  vals.push(sum % 103, 106);
  return vals;
}

function code128(t: string): string {
  let m = '';
  for (const v of code128Values(t)) {
    const w = C128[v];
    for (let k = 0; k < w.length; k++) m += (k % 2 === 0 ? '1' : '0').repeat(Number(w[k]));
  }
  return m;
}

// ── Drawing ──

export interface DrawOpts {
  module: number; // px per module
  height: number; // bar height in px
  text: boolean;
  fg: string;
  bg: string;
  quiet?: number; // modules of space each side
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function barsSvg(b: Bars, o: DrawOpts): { svg: string; width: number; height: number } {
  const u = o.module;
  const ean = !!b.groups;
  const quiet = (o.quiet ?? (ean ? 9 : 10)) * u;
  const font = Math.max(10, Math.round(u * (ean ? 9 : 8)));
  const textH = o.text ? (ean ? Math.round(font * 0.55) : font + Math.round(u * 3)) : 0;
  const bearer = b.bearer ? Math.max(2, u * 2) : 0;
  const leftPad = ean && o.text && b.left ? font * 0.9 : 0;
  const rightPad = ean && o.text && b.right ? font * 0.9 : 0;
  const width = Math.round(quiet * 2 + leftPad + rightPad + b.modules.length * u);
  const height = Math.round(o.height + textH + bearer * 2 + (ean && o.text ? 0 : 0) + u * 2);
  const x0 = quiet + leftPad;
  const y0 = u + bearer;
  const parts: string[] = [];
  let i = 0;
  while (i < b.modules.length) {
    if (b.modules[i] === '1') {
      let j = i;
      while (j < b.modules.length && b.modules[j] === '1' && (!b.tall || b.tall[j] === b.tall[i])) j++;
      const tall = b.tall?.[i];
      const h = ean && o.text && !tall ? o.height - font * 0.55 : o.height + (ean && o.text && tall ? 0 : 0);
      parts.push(`<rect x="${x0 + i * u}" y="${y0}" width="${(j - i) * u}" height="${ean && o.text ? (tall ? o.height : h) : o.height}"/>`);
      i = j;
    } else i++;
  }
  if (bearer) {
    parts.push(`<rect x="${quiet - 4 * u}" y="${u}" width="${b.modules.length * u + 8 * u}" height="${bearer}"/>`);
    parts.push(`<rect x="${quiet - 4 * u}" y="${y0 + o.height}" width="${b.modules.length * u + 8 * u}" height="${bearer}"/>`);
  }
  const txt: string[] = [];
  if (o.text) {
    const fam = `font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="${font}"`;
    if (ean) {
      const ty = y0 + o.height - font * 0.55 + font * 0.95;
      for (const [s, e, t] of b.groups!) txt.push(`<text x="${x0 + ((s + e) / 2) * u}" y="${ty}" text-anchor="middle" ${fam} textLength="${(e - s) * u * 0.86}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`);
      if (b.left) txt.push(`<text x="${x0 - font * 0.35}" y="${ty}" text-anchor="end" ${fam}>${esc(b.left)}</text>`);
      if (b.right) txt.push(`<text x="${x0 + b.modules.length * u + font * 0.35}" y="${ty}" ${fam}>${esc(b.right)}</text>`);
    } else {
      txt.push(`<text x="${width / 2}" y="${y0 + o.height + bearer + font + u}" text-anchor="middle" ${fam}>${esc(b.text ?? b.value)}</text>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${o.bg}"/><g fill="${o.fg}">${parts.join('')}${txt.join('')}</g></svg>`;
  return { svg, width, height };
}

/** Where a GS1 prefix (first digits of an EAN-13) was issued. Not where the product was made. */
export function gs1Prefix(code: string): string | undefined {
  const p3 = Number(code.slice(0, 3));
  const table: [number, number, string][] = [
    [0, 19, 'USA and Canada'], [20, 29, 'In-store numbers'], [30, 39, 'USA (drugs)'], [40, 49, 'In-store numbers'], [50, 59, 'Coupons'], [60, 139, 'USA and Canada'],
    [200, 299, 'In-store numbers'], [300, 379, 'France'], [380, 380, 'Bulgaria'], [383, 383, 'Slovenia'], [385, 385, 'Croatia'], [400, 440, 'Germany'], [450, 459, 'Japan'], [460, 469, 'Russia'],
    [471, 471, 'Taiwan'], [474, 474, 'Estonia'], [475, 475, 'Latvia'], [477, 477, 'Lithuania'], [479, 479, 'Sri Lanka'], [480, 480, 'Philippines'], [489, 489, 'Hong Kong'], [490, 499, 'Japan'],
    [500, 509, 'United Kingdom'], [520, 521, 'Greece'], [528, 528, 'Lebanon'], [529, 529, 'Cyprus'], [539, 539, 'Ireland'], [540, 549, 'Belgium and Luxembourg'], [560, 560, 'Portugal'], [569, 569, 'Iceland'],
    [570, 579, 'Denmark'], [590, 590, 'Poland'], [594, 594, 'Romania'], [599, 599, 'Hungary'], [600, 601, 'South Africa'], [608, 608, 'Bahrain'], [609, 609, 'Mauritius'], [611, 611, 'Morocco'],
    [613, 613, 'Algeria'], [616, 616, 'Kenya'], [618, 618, 'Côte d’Ivoire'], [619, 619, 'Tunisia'], [621, 621, 'Syria'], [622, 622, 'Egypt'], [624, 624, 'Libya'], [625, 625, 'Jordan'], [626, 626, 'Iran'],
    [627, 627, 'Kuwait'], [628, 628, 'Saudi Arabia'], [629, 629, 'United Arab Emirates'], [640, 649, 'Finland'], [690, 699, 'China'], [700, 709, 'Norway'], [729, 729, 'Israel'], [730, 739, 'Sweden'],
    [750, 750, 'Mexico'], [754, 755, 'Canada'], [760, 769, 'Switzerland'], [770, 771, 'Colombia'], [773, 773, 'Uruguay'], [775, 775, 'Peru'], [778, 779, 'Argentina'], [780, 780, 'Chile'],
    [789, 790, 'Brazil'], [800, 839, 'Italy'], [840, 849, 'Spain'], [850, 850, 'Cuba'], [858, 858, 'Slovakia'], [859, 859, 'Czechia'], [860, 860, 'Serbia'], [865, 865, 'Mongolia'], [867, 867, 'North Korea'],
    [868, 869, 'Turkey'], [870, 879, 'Netherlands'], [880, 881, 'South Korea'], [884, 884, 'Cambodia'], [885, 885, 'Thailand'], [888, 888, 'Singapore'], [890, 890, 'India'], [893, 893, 'Vietnam'],
    [896, 896, 'Pakistan'], [899, 899, 'Indonesia'], [900, 919, 'Austria'], [930, 939, 'Australia'], [940, 949, 'New Zealand'], [955, 955, 'Malaysia'], [958, 958, 'Macau'],
    [977, 977, 'Magazines (ISSN)'], [978, 979, 'Books (ISBN)'], [980, 980, 'Refund receipts'], [981, 984, 'Coupons'], [990, 999, 'Coupons'],
  ];
  return table.find(([a, b]) => p3 >= a && p3 <= b)?.[2];
}
