// Colour maths, following CSS Color 4: parsing every CSS colour syntax,
// conversions between spaces, gamut mapping, contrast (WCAG 2 and APCA),
// mixing, harmonies and colour-blindness simulation.

/** sRGB with channels 0–1. Values outside 0–1 are colours the screen can't show. */
export interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}
type V3 = [number, number, number];
type M3 = [V3, V3, V3];

export class ColorError extends Error {}

// ---------- matrices

const mul = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
function inv(m: M3): M3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ];
}

const SRGB_XYZ: M3 = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_SRGB = inv(SRGB_XYZ);
const P3_XYZ: M3 = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];
const XYZ_P3 = inv(P3_XYZ);
const D65_D50: M3 = [
  [1.0479297925449969, 0.022946870601609652, -0.05019226628920524],
  [0.02962780877005599, 0.9904344267538799, -0.017073799063418826],
  [-0.009243040646204504, 0.015055191490298152, 0.7518742814281371],
];
const D50_D65 = inv(D65_D50);
const XYZ_LMS: M3 = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];
const LMS_XYZ = inv(XYZ_LMS);
const LMS_OKLAB: M3 = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.42859224204858, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];
const OKLAB_LMS = inv(LMS_OKLAB);
const D50: V3 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];

// ---------- transfer functions

const toLin = (v: number) => {
  const a = Math.abs(v);
  return a <= 0.04045 ? v / 12.92 : Math.sign(v) * ((a + 0.055) / 1.055) ** 2.4;
};
const fromLin = (v: number) => {
  const a = Math.abs(v);
  return a <= 0.0031308 ? v * 12.92 : Math.sign(v) * (1.055 * a ** (1 / 2.4) - 0.055);
};

export const linear = (c: Rgb): V3 => [toLin(c.r), toLin(c.g), toLin(c.b)];
export const fromLinear = ([r, g, b]: V3, a = 1): Rgb => ({ r: fromLin(r), g: fromLin(g), b: fromLin(b), a });

// ---------- spaces

export function toXyz(c: Rgb): V3 {
  return mul(SRGB_XYZ, linear(c));
}
export function fromXyz(xyz: V3, a = 1): Rgb {
  return fromLinear(mul(XYZ_SRGB, xyz), a);
}

export function toOklab(c: Rgb): V3 {
  const lms = mul(XYZ_LMS, toXyz(c)).map(Math.cbrt) as V3;
  return mul(LMS_OKLAB, lms);
}
export function fromOklab(lab: V3, a = 1): Rgb {
  const lms = mul(OKLAB_LMS, lab).map((v) => v ** 3) as V3;
  return fromXyz(mul(LMS_XYZ, lms), a);
}

const polar = ([l, a, b]: V3, eps: number): V3 => {
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [l, c, c < eps ? NaN : h];
};
const rect = ([l, c, h]: V3): V3 => {
  const r = ((Number.isNaN(h) ? 0 : h) * Math.PI) / 180;
  return [l, c * Math.cos(r), c * Math.sin(r)];
};

/** [L 0–1, C, H degrees or NaN for greys] */
export const toOklch = (c: Rgb): V3 => polar(toOklab(c), 0.0002);
export const fromOklch = (lch: V3, a = 1): Rgb => fromOklab(rect(lch), a);

const KAPPA = 24389 / 27;
const EPS = 216 / 24389;
export function toLab(c: Rgb): V3 {
  const xyz = mul(D65_D50, toXyz(c)).map((v, i) => v / D50[i]);
  const f = xyz.map((v) => (v > EPS ? Math.cbrt(v) : (KAPPA * v + 16) / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
export function fromLab([L, A, B]: V3, a = 1): Rgb {
  const f1 = (L + 16) / 116;
  const f0 = A / 500 + f1;
  const f2 = f1 - B / 200;
  const xyz: V3 = [f0 ** 3 > EPS ? f0 ** 3 : (116 * f0 - 16) / KAPPA, L > KAPPA * EPS ? f1 ** 3 : L / KAPPA, f2 ** 3 > EPS ? f2 ** 3 : (116 * f2 - 16) / KAPPA];
  return fromXyz(
    mul(
      D50_D65,
      xyz.map((v, i) => v * D50[i]) as V3,
    ),
    a,
  );
}
export const toLch = (c: Rgb): V3 => polar(toLab(c), 0.0015);
export const fromLch = (lch: V3, a = 1): Rgb => fromLab(rect(lch), a);

export function toP3(c: Rgb): V3 {
  return mul(XYZ_P3, toXyz(c)).map(fromLin) as V3;
}
export function fromP3(p: V3, a = 1): Rgb {
  return fromXyz(mul(P3_XYZ, p.map(toLin) as V3), a);
}

/** [H degrees or NaN, S 0–100, L 0–100] */
export function toHsl({ r, g, b }: Rgb): V3 {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = NaN;
  let s = 0;
  if (d > 1e-9) {
    s = l === 0 || l === 1 ? 0 : (max - l) / Math.min(l, 1 - l);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  if (s < 0) {
    h += 180;
    s = Math.abs(s);
  }
  if (h >= 360) h -= 360;
  return [h, s * 100, l * 100];
}
export function fromHsl([h, s, l]: V3, a = 1): Rgb {
  h = ((Number.isNaN(h) ? 0 : h) % 360 + 360) % 360;
  s /= 100;
  l /= 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return { r: f(0), g: f(8), b: f(4), a };
}
/** [H, S 0–100, V 0–100] */
export function toHsv(c: Rgb): V3 {
  const [h, , l] = toHsl(c);
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  void l;
  return [h, max === 0 ? 0 : ((max - min) / max) * 100, max * 100];
}
export function fromHsv([h, s, v]: V3, a = 1): Rgb {
  s /= 100;
  v /= 100;
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return fromHsl([h, sl * 100, l * 100], a);
}
/** [H, W 0–100, B 0–100] */
export function toHwb(c: Rgb): V3 {
  const [h] = toHsl(c);
  return [h, Math.min(c.r, c.g, c.b) * 100, (1 - Math.max(c.r, c.g, c.b)) * 100];
}
export function fromHwb([h, w, bl]: V3, a = 1): Rgb {
  w /= 100;
  bl /= 100;
  if (w + bl >= 1) {
    const g = w / (w + bl);
    return { r: g, g, b: g, a };
  }
  const p = fromHsl([h, 100, 50]);
  const f = (v: number) => v * (1 - w - bl) + w;
  return { r: f(p.r), g: f(p.g), b: f(p.b), a };
}
/** Simple device CMYK, 0–100 each. Real printing needs a colour profile. */
export function toCmyk(c: Rgb): [number, number, number, number] {
  const { r, g, b } = clamp(c);
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 100];
  return [((1 - r - k) / (1 - k)) * 100, ((1 - g - k) / (1 - k)) * 100, ((1 - b - k) / (1 - k)) * 100, k * 100];
}
export function fromCmyk([c, m, y, k]: [number, number, number, number], a = 1): Rgb {
  const f = (v: number) => (1 - v / 100) * (1 - k / 100);
  return { r: f(c), g: f(m), b: f(y), a };
}

// ---------- gamut

export const inGamut = (c: Rgb, e = 0.0001) => c.r >= -e && c.r <= 1 + e && c.g >= -e && c.g <= 1 + e && c.b >= -e && c.b <= 1 + e;
const clip = (v: number) => Math.min(1, Math.max(0, v));
export const clamp = (c: Rgb): Rgb => ({ r: clip(c.r), g: clip(c.g), b: clip(c.b), a: clip(c.a) });
export function inP3(c: Rgb): boolean {
  return toP3(c).every((v) => v >= -0.0001 && v <= 1.0001);
}

export function deltaE(a: Rgb, b: Rgb): number {
  const x = toOklab(a);
  const y = toOklab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Lower OKLCH chroma until the colour fits sRGB, keeping hue and lightness exact. */
export function fitChroma(lch: V3, a = 1): Rgb {
  const first = fromOklch(lch, a);
  if (inGamut(first)) return clamp(first);
  let lo = 0;
  let hi = lch[1];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(fromOklch([lch[0], mid, lch[2]], a))) lo = mid;
    else hi = mid;
  }
  return clamp(fromOklch([lch[0], lo, lch[2]], a));
}

/** CSS Color 4 gamut mapping: lower OKLCH chroma until the colour fits sRGB. */
export function toGamut(c: Rgb): Rgb {
  if (inGamut(c)) return clamp(c);
  const [L, C, H] = toOklch(c);
  if (L >= 1) return { r: 1, g: 1, b: 1, a: c.a };
  if (L <= 0) return { r: 0, g: 0, b: 0, a: c.a };
  const JND = 0.02;
  let lo = 0;
  let hi = C;
  let minIn = true;
  let current = fromOklch([L, C, H], c.a);
  let clipped = clamp(current);
  if (deltaE(clipped, current) < JND) return clipped;
  while (hi - lo > 0.0001) {
    const mid = (lo + hi) / 2;
    current = fromOklch([L, mid, H], c.a);
    if (minIn && inGamut(current)) {
      lo = mid;
      continue;
    }
    clipped = clamp(current);
    const e = deltaE(clipped, current);
    if (e < JND) {
      if (JND - e < 0.0001) break;
      minIn = false;
      lo = mid;
    } else hi = mid;
  }
  return clamp(clipped);
}

// ---------- parsing

export const NAMED: Record<string, string> = {
  aliceblue: 'f0f8ff', antiquewhite: 'faebd7', aqua: '00ffff', aquamarine: '7fffd4', azure: 'f0ffff', beige: 'f5f5dc', bisque: 'ffe4c4', black: '000000', blanchedalmond: 'ffebcd', blue: '0000ff',
  blueviolet: '8a2be2', brown: 'a52a2a', burlywood: 'deb887', cadetblue: '5f9ea0', chartreuse: '7fff00', chocolate: 'd2691e', coral: 'ff7f50', cornflowerblue: '6495ed', cornsilk: 'fff8dc', crimson: 'dc143c',
  cyan: '00ffff', darkblue: '00008b', darkcyan: '008b8b', darkgoldenrod: 'b8860b', darkgray: 'a9a9a9', darkgreen: '006400', darkgrey: 'a9a9a9', darkkhaki: 'bdb76b', darkmagenta: '8b008b', darkolivegreen: '556b2f',
  darkorange: 'ff8c00', darkorchid: '9932cc', darkred: '8b0000', darksalmon: 'e9967a', darkseagreen: '8fbc8f', darkslateblue: '483d8b', darkslategray: '2f4f4f', darkslategrey: '2f4f4f', darkturquoise: '00ced1', darkviolet: '9400d3',
  deeppink: 'ff1493', deepskyblue: '00bfff', dimgray: '696969', dimgrey: '696969', dodgerblue: '1e90ff', firebrick: 'b22222', floralwhite: 'fffaf0', forestgreen: '228b22', fuchsia: 'ff00ff', gainsboro: 'dcdcdc',
  ghostwhite: 'f8f8ff', gold: 'ffd700', goldenrod: 'daa520', gray: '808080', green: '008000', greenyellow: 'adff2f', grey: '808080', honeydew: 'f0fff0', hotpink: 'ff69b4', indianred: 'cd5c5c',
  indigo: '4b0082', ivory: 'fffff0', khaki: 'f0e68c', lavender: 'e6e6fa', lavenderblush: 'fff0f5', lawngreen: '7cfc00', lemonchiffon: 'fffacd', lightblue: 'add8e6', lightcoral: 'f08080', lightcyan: 'e0ffff',
  lightgoldenrodyellow: 'fafad2', lightgray: 'd3d3d3', lightgreen: '90ee90', lightgrey: 'd3d3d3', lightpink: 'ffb6c1', lightsalmon: 'ffa07a', lightseagreen: '20b2aa', lightskyblue: '87cefa', lightslategray: '778899', lightslategrey: '778899',
  lightsteelblue: 'b0c4de', lightyellow: 'ffffe0', lime: '00ff00', limegreen: '32cd32', linen: 'faf0e6', magenta: 'ff00ff', maroon: '800000', mediumaquamarine: '66cdaa', mediumblue: '0000cd', mediumorchid: 'ba55d3',
  mediumpurple: '9370db', mediumseagreen: '3cb371', mediumslateblue: '7b68ee', mediumspringgreen: '00fa9a', mediumturquoise: '48d1cc', mediumvioletred: 'c71585', midnightblue: '191970', mintcream: 'f5fffa', mistyrose: 'ffe4e1', moccasin: 'ffe4b5',
  navajowhite: 'ffdead', navy: '000080', oldlace: 'fdf5e6', olive: '808000', olivedrab: '6b8e23', orange: 'ffa500', orangered: 'ff4500', orchid: 'da70d6', palegoldenrod: 'eee8aa', palegreen: '98fb98',
  paleturquoise: 'afeeee', palevioletred: 'db7093', papayawhip: 'ffefd5', peachpuff: 'ffdab9', peru: 'cd853f', pink: 'ffc0cb', plum: 'dda0dd', powderblue: 'b0e0e6', purple: '800080', rebeccapurple: '663399',
  red: 'ff0000', rosybrown: 'bc8f8f', royalblue: '4169e1', saddlebrown: '8b4513', salmon: 'fa8072', sandybrown: 'f4a460', seagreen: '2e8b57', seashell: 'fff5ee', sienna: 'a0522d', silver: 'c0c0c0',
  skyblue: '87ceeb', slateblue: '6a5acd', slategray: '708090', slategrey: '708090', snow: 'fffafa', springgreen: '00ff7f', steelblue: '4682b4', tan: 'd2b48c', teal: '008080', thistle: 'd8bfd8',
  tomato: 'ff6347', turquoise: '40e0d0', violet: 'ee82ee', wheat: 'f5deb3', white: 'ffffff', whitesmoke: 'f5f5f5', yellow: 'ffff00', yellowgreen: '9acd32',
};

function hex(s: string): Rgb | null {
  const m = s.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length <= 4) h = [...h].map((c) => c + c).join('');
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
}

interface Tok {
  v: number;
  pct: boolean;
  unit: string;
  none: boolean;
}
function tok(s: string): Tok {
  if (s.toLowerCase() === 'none') return { v: 0, pct: false, unit: '', none: true };
  const m = s.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|rad|grad|turn)?$/i);
  if (!m) throw new ColorError(`“${s}” isn’t a number.`);
  return { v: parseFloat(m[1]), pct: m[2] === '%', unit: (m[2] ?? '').toLowerCase(), none: false };
}
function hue(t: Tok): number {
  if (t.pct) throw new ColorError('A hue can’t be a percentage.');
  const f = t.unit === 'rad' ? 180 / Math.PI : t.unit === 'grad' ? 0.9 : t.unit === 'turn' ? 360 : 1;
  return t.v * f;
}
const num = (t: Tok, full: number) => (t.pct ? (t.v / 100) * full : t.v);
const alpha = (t?: Tok) => (t ? Math.min(1, Math.max(0, t.pct ? t.v / 100 : t.v)) : 1);

/** Reads any CSS colour: names, hex, rgb(), hsl(), hwb(), lab(), lch(), oklab(), oklch(), color(). */
export function parse(input: string): Rgb {
  const s = input.trim().toLowerCase().replace(/;$/, '');
  if (!s) throw new ColorError('Type a colour.');
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (NAMED[s]) return hex(NAMED[s])!;
  const h = hex(s);
  if (h) return h;
  const m = s.match(/^([a-z-]+)\(\s*(.*?)\s*\)$/);
  if (!m) {
    // three bare numbers, as in "59, 130, 246"
    const bare = s.split(/[\s,]+/);
    if (bare.length === 3 && bare.every((x) => /^\d+(\.\d+)?$/.test(x)) && bare.every((x) => +x <= 255)) return { r: +bare[0] / 255, g: +bare[1] / 255, b: +bare[2] / 255, a: 1 };
    throw new ColorError('That isn’t a colour CSS knows. Try #3b82f6, rgb(59 130 246), hsl(217 91% 60%) or a name like teal.');
  }
  const fn = m[1];
  if (!/^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/.test(fn)) throw new ColorError(`${fn}() isn’t a colour. Try #3b82f6, rgb(59 130 246), hsl(217 91% 60%) or oklch(62% 0.19 260).`);
  let body = m[2];
  let space = '';
  if (fn === 'color') {
    const sp = body.match(/^([a-z0-9-]+)\s+(.*)$/);
    if (!sp) throw new ColorError('color() needs a space, as in color(display-p3 1 0 0).');
    space = sp[1];
    body = sp[2];
  }
  const [main, a] = body.split('/');
  const parts = main.split(/\s*,\s*|\s+/).filter(Boolean);
  let alphaTok = a !== undefined ? tok(a.trim()) : undefined;
  if (parts.length === 4 && a === undefined) alphaTok = tok(parts.pop()!);
  if (parts.length !== 3) throw new ColorError(`${fn}() needs three values${fn === 'color' ? '' : ' (and an optional / alpha)'}.`);
  const t = parts.map(tok);
  const A = alpha(alphaTok);
  switch (fn) {
    case 'rgb':
    case 'rgba':
      return { r: num(t[0], 255) / 255, g: num(t[1], 255) / 255, b: num(t[2], 255) / 255, a: A };
    case 'hsl':
    case 'hsla':
      return fromHsl([hue(t[0]), t[1].v, t[2].v], A);
    case 'hwb':
      return fromHwb([hue(t[0]), t[1].v, t[2].v], A);
    case 'lab':
      return fromLab([num(t[0], 100), num(t[1], 125), num(t[2], 125)], A);
    case 'lch':
      return fromLch([num(t[0], 100), num(t[1], 150), t[2].none ? NaN : hue(t[2])], A);
    case 'oklab':
      return fromOklab([num(t[0], 1), num(t[1], 0.4), num(t[2], 0.4)], A);
    case 'oklch':
      return fromOklch([num(t[0], 1), num(t[1], 0.4), t[2].none ? NaN : hue(t[2])], A);
    case 'color': {
      const v = t.map((x) => num(x, 1)) as V3;
      if (space === 'srgb') return { r: v[0], g: v[1], b: v[2], a: A };
      if (space === 'srgb-linear') return fromLinear(v, A);
      if (space === 'display-p3') return fromP3(v, A);
      if (space === 'xyz' || space === 'xyz-d65') return fromXyz(v, A);
      if (space === 'xyz-d50') return fromXyz(mul(D50_D65, v), A);
      throw new ColorError(`Sarva reads srgb, srgb-linear, display-p3 and xyz in color(), not ${space}.`);
    }
  }
  throw new ColorError(`${fn}() isn’t a colour function.`);
}

export function tryParse(s: string): Rgb | null {
  try {
    return parse(s);
  } catch {
    return null;
  }
}

// ---------- formatting

const r0 = (v: number) => Math.round(v);
/** Round to d places and drop trailing zeros. */
export const rd = (v: number, d: number) => {
  const x = +v.toFixed(d);
  return Object.is(x, -0) ? 0 : x;
};
const h2 = (v: number) => r0(clip(v) * 255).toString(16).padStart(2, '0');
const hueText = (h: number, d = 1) => (Number.isNaN(h) ? 'none' : String(rd(h, d)));
const alphaText = (a: number, comma: boolean) => (a >= 1 ? '' : comma ? `, ${rd(a, 3)}` : ` / ${rd(a * 100, 1)}%`);

export function toHex(c: Rgb, upper = false): string {
  const g = toGamut(c);
  const s = `#${h2(g.r)}${h2(g.g)}${h2(g.b)}${g.a < 1 ? h2(g.a) : ''}`;
  return upper ? s.toUpperCase() : s;
}

export type Format = 'hex' | 'rgb' | 'hsl' | 'hwb' | 'lab' | 'lch' | 'oklab' | 'oklch' | 'p3' | 'cmyk';

export function format(c0: Rgb, f: Format, o: { comma?: boolean; upper?: boolean } = {}): string {
  const comma = !!o.comma;
  // spaces that hold every visible colour keep the real value; the rest are mapped into sRGB first
  const c = f === 'lab' || f === 'lch' || f === 'oklab' || f === 'oklch' || f === 'p3' ? c0 : toGamut(c0);
  switch (f) {
    case 'hex':
      return toHex(c, o.upper);
    case 'rgb': {
      const v = [c.r, c.g, c.b].map((x) => r0(x * 255));
      return comma ? `${c.a < 1 ? 'rgba' : 'rgb'}(${v.join(', ')}${alphaText(c.a, true)})` : `rgb(${v.join(' ')}${alphaText(c.a, false)})`;
    }
    case 'hsl': {
      const [h, s, l] = toHsl(c);
      const hh = Number.isNaN(h) ? 0 : rd(h, 1);
      return comma ? `${c.a < 1 ? 'hsla' : 'hsl'}(${hh}, ${rd(s, 1)}%, ${rd(l, 1)}%${alphaText(c.a, true)})` : `hsl(${hh} ${rd(s, 1)}% ${rd(l, 1)}%${alphaText(c.a, false)})`;
    }
    case 'hwb': {
      const [h, w, b] = toHwb(c);
      return `hwb(${Number.isNaN(h) ? 0 : rd(h, 1)} ${rd(w, 1)}% ${rd(b, 1)}%${alphaText(c.a, false)})`;
    }
    case 'lab': {
      const [l, a, b] = toLab(c);
      return `lab(${rd(l, 2)}% ${rd(a, 2)} ${rd(b, 2)}${alphaText(c.a, false)})`;
    }
    case 'lch': {
      const [l, ch, h] = toLch(c);
      return `lch(${rd(l, 2)}% ${rd(ch, 2)} ${hueText(h, 2)}${alphaText(c.a, false)})`;
    }
    case 'oklab': {
      const [l, a, b] = toOklab(c);
      return `oklab(${rd(l * 100, 2)}% ${rd(a, 4)} ${rd(b, 4)}${alphaText(c.a, false)})`;
    }
    case 'oklch': {
      const [l, ch, h] = toOklch(c);
      return `oklch(${rd(l * 100, 2)}% ${rd(ch, 4)} ${hueText(h, 2)}${alphaText(c.a, false)})`;
    }
    case 'p3': {
      const v = toP3(c);
      return `color(display-p3 ${v.map((x) => rd(x, 4)).join(' ')}${alphaText(c.a, false)})`;
    }
    case 'cmyk': {
      const v = toCmyk(c).map((x) => r0(x));
      return `cmyk(${v.map((x) => x + '%').join(' ')})`;
    }
  }
}

/** The closest CSS named colour, and how far it is (0 = exact). */
export function nearestName(c: Rgb): { name: string; exact: boolean; distance: number } {
  let best = '';
  let d = Infinity;
  for (const [name, h] of Object.entries(NAMED)) {
    if (/grey/.test(name)) continue;
    const e = deltaE(c, hex(h)!);
    if (e < d) [best, d] = [name, e];
  }
  return { name: best, exact: toHex({ ...c, a: 1 }) === '#' + NAMED[best], distance: d };
}

// ---------- contrast

export function luminance(c: Rgb): number {
  const [r, g, b] = linear(clamp(c));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Paints a see-through colour over a background. */
export function over(fg: Rgb, bg: Rgb): Rgb {
  const a = fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}
/** WCAG 2 contrast ratio, 1–21. The text is painted over the background first. */
export function contrast(text: Rgb, bg: Rgb): number {
  const b = bg.a < 1 ? over(bg, { r: 1, g: 1, b: 1, a: 1 }) : bg;
  const t = text.a < 1 ? over(text, b) : text;
  const x = luminance(t);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** APCA lightness contrast (Lc), version 0.0.98G-4g. Positive for dark text on light. */
export function apca(text: Rgb, bg: Rgb): number {
  const b = bg.a < 1 ? over(bg, { r: 1, g: 1, b: 1, a: 1 }) : bg;
  const t = text.a < 1 ? over(text, b) : text;
  const y = (c: Rgb) => {
    const k = clamp(c);
    let v = 0.2126729 * k.r ** 2.4 + 0.7151522 * k.g ** 2.4 + 0.072175 * k.b ** 2.4;
    if (v < 0.022) v += (0.022 - v) ** 1.414;
    return v;
  };
  const yt = y(t);
  const yb = y(b);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  let out: number;
  if (yb > yt) {
    const s = (yb ** 0.56 - yt ** 0.57) * 1.14;
    out = s < 0.1 ? 0 : s - 0.027;
  } else {
    const s = (yb ** 0.65 - yt ** 0.62) * 1.14;
    out = s > -0.1 ? 0 : s + 0.027;
  }
  return out * 100;
}

/** The nearest colour, by OKLCH lightness, that reaches a contrast ratio on bg. */
export function fixContrast(text: Rgb, bg: Rgb, target: number): Rgb | null {
  const [L, C, H] = toOklch(text);
  let best: Rgb | null = null;
  let bestD = Infinity;
  for (const dir of [-1, 1]) {
    let lo = L;
    let hi = dir < 0 ? 0 : 1;
    const at = (l: number) => toGamut(fromOklch([l, C, H], text.a));
    if (contrast(at(hi), bg) < target) continue;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (contrast(at(mid), bg) >= target) hi = mid;
      else lo = mid;
    }
    // round to hex, then step on until the rounded colour still passes
    let c = tryParse(toHex(at(hi)))!;
    let l = hi;
    for (let i = 0; i < 50 && contrast(c, bg) < target; i++) {
      l += dir * 0.002;
      c = tryParse(toHex(at(l)))!;
    }
    const d = Math.abs(l - L);
    if (d < bestD) [best, bestD] = [c, d];
  }
  return best;
}

// ---------- mixing and adjusting

export type MixSpace = 'oklch' | 'oklab' | 'srgb' | 'hsl' | 'lch';

function lerpHue(a: number, b: number, t: number): number {
  if (Number.isNaN(a)) return b;
  if (Number.isNaN(b)) return a;
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return (((a + d * t) % 360) + 360) % 360;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function mix(x: Rgb, y: Rgb, t: number, space: MixSpace = 'oklab'): Rgb {
  const a = lerp(x.a, y.a, t);
  if (space === 'srgb') return { r: lerp(x.r, y.r, t), g: lerp(x.g, y.g, t), b: lerp(x.b, y.b, t), a };
  if (space === 'oklab') {
    const p = toOklab(x);
    const q = toOklab(y);
    return fromOklab([lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)], a);
  }
  const to = space === 'oklch' ? toOklch : space === 'lch' ? toLch : toHsl;
  const from = space === 'oklch' ? fromOklch : space === 'lch' ? fromLch : fromHsl;
  const p = to(x);
  const q = to(y);
  if (space === 'hsl') return from([lerpHue(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)], a);
  return from([lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerpHue(p[2], q[2], t)], a);
}

/** Rotate hue in OKLCH (even steps to the eye) or HSL (the classic colour wheel). */
export function rotate(c: Rgb, deg: number, wheel: 'oklch' | 'hsl' = 'oklch'): Rgb {
  if (wheel === 'hsl') {
    const [h, s, l] = toHsl(c);
    return fromHsl([(Number.isNaN(h) ? 0 : h) + deg, s, l], c.a);
  }
  const [l, ch, h] = toOklch(c);
  return fitChroma([l, ch, (((Number.isNaN(h) ? 0 : h) + deg) % 360 + 360) % 360], c.a);
}

export type Harmony = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic' | 'square' | 'monochrome';
export const HARMONIES: { value: Harmony; label: string }[] = [
  { value: 'complementary', label: 'Opposite' },
  { value: 'analogous', label: 'Neighbours' },
  { value: 'triadic', label: 'Triad' },
  { value: 'split', label: 'Split' },
  { value: 'tetradic', label: 'Rectangle' },
  { value: 'square', label: 'Square' },
  { value: 'monochrome', label: 'One hue' },
];

export function harmony(base: Rgb, kind: Harmony, wheel: 'oklch' | 'hsl'): Rgb[] {
  const r = (d: number) => (d === 0 ? base : rotate(base, d, wheel));
  switch (kind) {
    case 'complementary':
      return [base, r(180)];
    case 'analogous':
      return [r(-60), r(-30), base, r(30), r(60)];
    case 'triadic':
      return [base, r(120), r(240)];
    case 'split':
      return [base, r(150), r(210)];
    case 'tetradic':
      return [base, r(60), r(180), r(240)];
    case 'square':
      return [base, r(90), r(180), r(270)];
    case 'monochrome': {
      const [L, C, H] = toOklch(base);
      return [-0.3, -0.15, 0, 0.15, 0.3].map((d) => (d === 0 ? base : fitChroma([Math.min(0.97, Math.max(0.15, L + d)), C * (1 - Math.abs(d)), H], base.a)));
    }
  }
}

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const SCALE_L = [0.975, 0.935, 0.88, 0.8, 0.71, 0.62, 0.54, 0.46, 0.39, 0.32, 0.24];
const SCALE_C = [0.12, 0.28, 0.52, 0.78, 0.94, 1, 0.98, 0.9, 0.78, 0.64, 0.5];

/** A 50–950 scale with the colour itself at the step whose lightness is closest. */
export function scale(base: Rgb): { step: number; color: Rgb; isBase: boolean }[] {
  const [L, C, H] = toOklch(base);
  let at = 0;
  SCALE_L.forEach((l, i) => Math.abs(l - L) < Math.abs(SCALE_L[at] - L) && (at = i));
  const peak = C / SCALE_C[at];
  return SCALE_STEPS.map((step, i) => {
    if (i === at) return { step, color: { ...base, a: 1 }, isBase: true };
    // move the lightness targets so the curve passes through the base colour
    const shift = (L - SCALE_L[at]) * (1 - Math.abs(i - at) / SCALE_STEPS.length);
    return { step, color: fitChroma([Math.min(0.99, Math.max(0.1, SCALE_L[i] + shift)), peak * SCALE_C[i], H]), isBase: false };
  });
}

// ---------- colour vision

export type Vision = 'normal' | 'protanopia' | 'protanomaly' | 'deuteranopia' | 'deuteranomaly' | 'tritanopia' | 'tritanomaly' | 'achromatopsia';
export const VISIONS: { value: Vision; label: string; about: string }[] = [
  { value: 'normal', label: 'Typical', about: 'Typical colour vision' },
  { value: 'deuteranomaly', label: 'Deuteranomaly', about: 'Weak green · about 5% of men' },
  { value: 'deuteranopia', label: 'Deuteranopia', about: 'No green · about 1% of men' },
  { value: 'protanomaly', label: 'Protanomaly', about: 'Weak red · about 1% of men' },
  { value: 'protanopia', label: 'Protanopia', about: 'No red · about 1% of men' },
  { value: 'tritanomaly', label: 'Tritanomaly', about: 'Weak blue · rare' },
  { value: 'tritanopia', label: 'Tritanopia', about: 'No blue · rare' },
  { value: 'achromatopsia', label: 'Achromatopsia', about: 'No colour · very rare' },
];

// Machado, Oliveira and Fernandes (2009), severity 1.0 and 0.6, applied to linear RGB
const CVD: Record<Exclude<Vision, 'normal' | 'achromatopsia'>, M3> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
  protanomaly: [[0.38545, 0.769005, -0.154455], [0.100526, 0.829802, 0.069673], [-0.007442, -0.02219, 1.029632]],
  deuteranomaly: [[0.547494, 0.607765, -0.155259], [0.181692, 0.781742, 0.036566], [-0.01041, 0.027275, 0.983136]],
  tritanomaly: [[1.104996, -0.046633, -0.058363], [-0.032137, 0.971635, 0.060503], [0.001336, 0.317922, 0.680742]],
};

/** The matrix to use on linear RGB, or null for no change. */
export function visionMatrix(v: Vision): M3 | null {
  if (v === 'normal') return null;
  if (v === 'achromatopsia') {
    const row: V3 = [0.2126, 0.7152, 0.0722];
    return [row, row, row];
  }
  return CVD[v];
}

export function simulate(c: Rgb, v: Vision): Rgb {
  const m = visionMatrix(v);
  if (!m) return c;
  return clamp(fromLinear(mul(m, linear(clamp(c))), c.a));
}

/** Fast per-pixel version for images: 8-bit tables in and out. */
export function simulatePixels(data: Uint8ClampedArray, v: Vision): void {
  const m = visionMatrix(v);
  if (!m) return;
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) lin[i] = toLin(i / 255);
  const out = new Uint8Array(4097);
  for (let i = 0; i <= 4096; i++) out[i] = Math.round(fromLin(i / 4096) * 255);
  const enc = (x: number) => out[Math.round(Math.min(1, Math.max(0, x)) * 4096)];
  for (let i = 0; i < data.length; i += 4) {
    const r = lin[data[i]];
    const g = lin[data[i + 1]];
    const b = lin[data[i + 2]];
    data[i] = enc(m[0][0] * r + m[0][1] * g + m[0][2] * b);
    data[i + 1] = enc(m[1][0] * r + m[1][1] * g + m[1][2] * b);
    data[i + 2] = enc(m[2][0] * r + m[2][1] * g + m[2][2] * b);
  }
}

// ---------- small helpers

/** Dark or light text, whichever reads better on this colour. */
export const textOn = (c: Rgb) => (contrast({ r: 0, g: 0, b: 0, a: 1 }, c) >= contrast({ r: 1, g: 1, b: 1, a: 1 }, c) ? '#000000' : '#ffffff');
export const css = (c: Rgb) => (inGamut(c) ? format(c, c.a < 1 ? 'rgb' : 'hex') : format(c, 'oklch'));

/** Reads a list of colours separated by new lines, commas or spaces; commas inside rgb() etc. are kept. */
export function splitColors(text: string): { colors: { text: string; c: Rgb }[]; bad: string[] } {
  const fns: string[] = [];
  const masked = text.replace(/[a-z-]+\([^)]*\)/gi, (m) => {
    fns.push(m);
    return ` \u0000${fns.length - 1} `;
  });
  const colors: { text: string; c: Rgb }[] = [];
  const bad: string[] = [];
  for (const raw of masked.split(/[\s,;]+/)) {
    if (!raw) continue;
    const t = raw.startsWith('\u0000') ? fns[+raw.slice(1)] : raw;
    const c = tryParse(t);
    if (c) colors.push({ text: t, c });
    else bad.push(t);
  }
  return { colors, bad };
}
