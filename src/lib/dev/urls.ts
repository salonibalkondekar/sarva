// Reading, cleaning and building web addresses.

// ---- Punycode (RFC 3492), to show internationalised domain names as people write them

const BASE = 36;
function adapt(delta: number, num: number, first: boolean): number {
  delta = first ? Math.floor(delta / 700) : delta >> 1;
  delta += Math.floor(delta / num);
  let k = 0;
  while (delta > 455) {
    delta = Math.floor(delta / 35);
    k += BASE;
  }
  return k + Math.floor((36 * delta) / (delta + 38));
}
function decodeLabel(input: string): string {
  const out: number[] = [];
  const b = input.lastIndexOf('-');
  for (let j = 0; j < Math.max(0, b); j++) out.push(input.charCodeAt(j));
  let i = 0;
  let n = 128;
  let bias = 72;
  for (let idx = b > 0 ? b + 1 : 0; idx < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      const c = input.charCodeAt(idx++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : BASE;
      if (digit >= BASE) throw new Error('bad punycode');
      i += digit * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (digit < t) break;
      w *= BASE - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
/** xn--bcher-kva.example → bücher.example */
export function hostToUnicode(host: string): string {
  return host
    .split('.')
    .map((l) => {
      if (!/^xn--/i.test(l)) return l;
      try {
        return decodeLabel(l.slice(4).toLowerCase());
      } catch {
        return l;
      }
    })
    .join('.');
}

// ---- Parsing

export interface Param {
  key: string;
  value: string;
  rawKey: string;
  rawValue: string;
  /** Key had no = at all, like ?debug */
  bare: boolean;
}

/** Splits a query string (with or without the leading ?) without merging or re-encoding anything. */
export function splitQuery(qs: string, plusIsSpace = true): Param[] {
  const s = qs.replace(/^[?#]/, '');
  if (!s) return [];
  const dec = (t: string) => {
    const u = plusIsSpace ? t.replace(/\+/g, ' ') : t;
    try {
      return decodeURIComponent(u);
    } catch {
      return u;
    }
  };
  return s
    .split(/&|;(?=[^&]*=)/)
    .filter((p) => p !== '')
    .map((p) => {
      const at = p.indexOf('=');
      const rawKey = at < 0 ? p : p.slice(0, at);
      const rawValue = at < 0 ? '' : p.slice(at + 1);
      return { key: dec(rawKey), value: dec(rawValue), rawKey, rawValue, bare: at < 0 };
    });
}

const DEFAULT_PORT: Record<string, string> = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443', 'ftp:': '21' };

export interface Parsed {
  url: URL;
  addedScheme: boolean;
  hostUnicode: string;
  port: string;
  portIsDefault: boolean;
  segments: string[];
  params: Param[];
  hashParams: Param[];
  warnings: string[];
}

/** Reads a URL, adding https:// to bare domains like example.com/path. */
export function parseUrl(text: string): Parsed {
  let t = text.trim();
  let addedScheme = false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t) || /^[\w-]+(\.[\w-]+)+:\d+/.test(t)) {
    if (/^\/\//.test(t)) t = `https:${t}`;
    else t = `https://${t}`;
    addedScheme = true;
  }
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    throw new Error('That isn’t a web address we can read.');
  }
  const warnings: string[] = [];
  const hostUnicode = hostToUnicode(url.hostname);
  if (url.username || url.password) warnings.push(`It carries a user name${url.password ? ' and password' : ''} before the @. Links like this can hide where they really go: the site is ${url.hostname}.`);
  if (hostUnicode !== url.hostname) {
    const scriptOf = (c: string) => (/\p{Script=Latin}/u.test(c) ? 'Latin' : /\p{Script=Cyrillic}/u.test(c) ? 'Cyrillic' : /\p{Script=Greek}/u.test(c) ? 'Greek' : 'other');
    const labels = hostUnicode.split('.').map((l) => new Set([...l.replace(/[\d-]/g, '')].map(scriptOf)));
    const lookalike = labels.find((sc) => sc.size === 1 && (sc.has('Cyrillic') || sc.has('Greek')));
    if (labels.some((sc) => sc.size > 1 && sc.has('Latin'))) warnings.push('The domain mixes alphabets (for example Latin and Cyrillic). Look-alike letters are a common phishing trick.');
    else if (lookalike) warnings.push(`The domain is written in ${[...lookalike][0]} letters (${hostUnicode}), sent as ${url.hostname}. Some of those letters look just like Latin ones.`);
  }
  if (url.protocol === 'http:') warnings.push('It uses http, not https, so the connection isn’t encrypted.');
  const def = DEFAULT_PORT[url.protocol];
  const hashQs = url.hash.includes('=') ? url.hash.slice(1).replace(/^[!/]*[^?=&]*\?/, '') : '';
  return {
    url,
    addedScheme,
    hostUnicode,
    port: url.port || def || '',
    portIsDefault: !url.port,
    segments: url.pathname.split('/').filter(Boolean).map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    }),
    params: splitQuery(url.search),
    hashParams: hashQs ? splitQuery(hashQs) : [],
    warnings,
  };
}

// ---- Cleaning

export type TrackGroup = 'Campaign' | 'Ad clicks' | 'Email' | 'Social' | 'Analytics' | 'Shopping';
export const TRACKERS: { group: TrackGroup; match: RegExp; names: string }[] = [
  { group: 'Campaign', match: /^utm_[a-z_]+$/i, names: 'utm_source, utm_medium, utm_campaign…' },
  { group: 'Ad clicks', match: /^(gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|li_fat_id|epik|rdt_cid|ScCid|irclickid|cjevent|ef_id|s_kwcid|_kx)$/i, names: 'gclid, msclkid, ttclid, twclid…' },
  { group: 'Email', match: /^(mc_cid|mc_eid|_hsenc|_hsmi|__hssc|__hstc|__hsfp|hsCtaTracking|mkt_tok|vero_id|vero_conv|oly_anon_id|oly_enc_id|rb_clickid|ml_subscriber|ml_subscriber_hash|_bta_tid|_bta_c|trk_contact|trk_msg|trk_module|trk_sid|sc_cid|wickedid)$/i, names: 'mc_eid, _hsenc, mkt_tok…' },
  { group: 'Social', match: /^(fbclid|igshid|igsh|si|ref_src|ref_url|s|t|feature|share_id|xmt|mibextid|rdt|__tn__|__cft__\[\d*\]|__xts__\[\d*\])$/i, names: 'fbclid, igshid, si, ref_src…' },
  { group: 'Analytics', match: /^(_ga|_gl|_hsfp|srsltid|spm|scm|ved|ei|sca_esv|sxsrf|gs_lcrp|oq|aqs|sourceid)$/i, names: '_ga, _gl, srsltid, spm…' },
  { group: 'Shopping', match: /^(pd_rd_[a-z]+|pf_rd_[a-z]+|_encoding|psc|content-id|ascsubtag|linkCode|linkId|ref_|ref|smid|sprefix|crid|qid|sr|dib|dib_tag|th|keywords)$/i, names: 'pd_rd_*, pf_rd_*, crid, qid…' },
];

// Short parameter names that are only trackers on particular sites.
const SITE_ONLY: Record<string, RegExp> = {
  s: /(^|\.)(twitter|x)\.com$/,
  t: /(^|\.)(twitter|x)\.com$/,
  si: /(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/,
  feature: /(^|\.)(youtube\.com|youtu\.be)$/,
  keywords: /(^|\.)amazon\./,
  th: /(^|\.)amazon\./,
  sr: /(^|\.)amazon\./,
  qid: /(^|\.)amazon\./,
  crid: /(^|\.)amazon\./,
  sprefix: /(^|\.)amazon\./,
  dib: /(^|\.)amazon\./,
  dib_tag: /(^|\.)amazon\./,
  smid: /(^|\.)amazon\./,
  ref_: /(^|\.)amazon\./,
  ref: /(^|\.)amazon\./,
  psc: /(^|\.)amazon\./,
  ved: /(^|\.)google\./,
  ei: /(^|\.)google\./,
  oq: /(^|\.)google\./,
  aqs: /(^|\.)google\./,
  sourceid: /(^|\.)google\./,
  sca_esv: /(^|\.)google\./,
  sxsrf: /(^|\.)google\./,
  gs_lcrp: /(^|\.)google\./,
};

export function isTracker(key: string, host: string, only: 'utm' | 'all'): boolean {
  if (only === 'utm') return /^utm_/i.test(key);
  const k = key.toLowerCase();
  const site = SITE_ONLY[k];
  if (site && !site.test(host)) return false;
  return TRACKERS.some((t) => t.match.test(key));
}

/** Links that only bounce you on, and where they keep the real address. */
const REDIRECTS: { host: RegExp; path?: RegExp; param: string[] }[] = [
  { host: /(^|\.)google\.[a-z.]+$/, path: /^\/url$/, param: ['q', 'url'] },
  { host: /^(l|lm)\.facebook\.com$/, param: ['u'] },
  { host: /^l\.instagram\.com$/, param: ['u'] },
  { host: /\.safelinks\.protection\.outlook\.com$/, param: ['url'] },
  { host: /(^|\.)youtube\.com$/, path: /^\/redirect$/, param: ['q'] },
  { host: /(^|\.)linkedin\.com$/, path: /^\/redir\//, param: ['url'] },
  { host: /^out\.reddit\.com$/, param: ['url'] },
  { host: /^slack-redir\.net$/, param: ['url'] },
  { host: /^steamcommunity\.com$/, path: /^\/linkfilter/, param: ['url', 'u'] },
  { host: /^t\.umblr\.com$/, param: ['z'] },
  { host: /^(www\.)?bing\.com$/, path: /^\/ck\/a$/, param: ['u'] },
  { host: /^href\.li$/, param: [] },
  { host: /^(www\.)?duckduckgo\.com$/, path: /^\/l\/$/, param: ['uddg'] },
];

export function unwrap(url: URL): URL | undefined {
  // Google AMP viewer: google.com/amp/s/example.com/page → https://example.com/page
  const amp = /^\/amp\/(s\/)?(.+)$/.exec(url.pathname);
  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && amp) {
    try {
      return new URL(`${amp[1] ? 'https' : 'http'}://${amp[2]}${url.search}`);
    } catch {
      return undefined;
    }
  }
  for (const r of REDIRECTS) {
    if (!r.host.test(url.hostname) || (r.path && !r.path.test(url.pathname))) continue;
    if (!r.param.length && url.search.length > 1) {
      try {
        return new URL(url.search.slice(1));
      } catch {
        return undefined;
      }
    }
    for (const p of r.param) {
      const v = url.searchParams.get(p);
      if (v && /^https?:\/\//i.test(v))
        try {
          return new URL(v);
        } catch {
          /* next */
        }
    }
  }
  return undefined;
}

export interface CleanOpts {
  only: 'utm' | 'all';
  unwrap: boolean;
  hash: boolean;
  www: boolean;
  sort: boolean;
  /** Amazon product links down to /dp/ASIN. */
  amazon: boolean;
  /** Parameters you always want gone, comma separated. */
  extra: string;
}

export interface Cleaned {
  url: string;
  removed: string[];
  unwrapped: boolean;
}

export function cleanUrl(input: string, o: CleanOpts): Cleaned {
  let url = new URL(input);
  const removed: string[] = [];
  let unwrapped = false;
  for (let i = 0; o.unwrap && i < 5; i++) {
    const u = unwrap(url);
    if (!u) break;
    url = u;
    unwrapped = true;
  }
  const extra = new Set(o.extra.split(/[\s,]+/).filter(Boolean).map((x) => x.toLowerCase()));
  const params = splitQuery(url.search, false);
  const kept = params.filter((p) => {
    const drop = isTracker(p.key, url.hostname, o.only) || extra.has(p.key.toLowerCase());
    if (drop) removed.push(p.key);
    return !drop;
  });
  if (o.sort) kept.sort((a, b) => a.key.localeCompare(b.key));
  const host = o.www ? url.hostname.replace(/^www\./, '') : url.hostname;
  let path = url.pathname;
  if (o.amazon && /(^|\.)amazon\./.test(url.hostname)) {
    const asin = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/.exec(path);
    if (asin) {
      if (path !== `/dp/${asin[1]}`) removed.push('product path');
      path = `/dp/${asin[1]}`;
      for (const p of kept.splice(0)) removed.push(p.key);
    } else {
      const r = /\/ref=[^/?]*$/.exec(path);
      if (r) {
        path = path.slice(0, r.index) || '/';
        removed.push('ref=');
      }
    }
  }
  const qs = kept.map((p) => (p.bare ? p.rawKey : `${p.rawKey}=${p.rawValue}`)).join('&');
  let hash = url.hash;
  if (o.hash && hash && !/^#!?\//.test(hash)) {
    removed.push('#' + decodeURIComponent(hash.slice(1)).slice(0, 30));
    hash = '';
  } else if (hash.includes('=')) {
    // Trackers sometimes ride in the fragment too: #utm_source=…
    const hp = splitQuery(hash.slice(1), false);
    if (hp.length && hp.every((p) => !p.bare)) {
      const hk = hp.filter((p) => {
        const d = isTracker(p.key, url.hostname, o.only);
        if (d) removed.push(p.key);
        return !d;
      });
      hash = hk.length ? '#' + hk.map((p) => `${p.rawKey}=${p.rawValue}`).join('&') : '';
    }
  }
  const auth = url.username ? `${url.username}${url.password ? `:${url.password}` : ''}@` : '';
  const out = `${url.protocol}//${auth}${host}${url.port ? `:${url.port}` : ''}${path}${qs ? `?${qs}` : ''}${hash}`;
  return { url: out, removed, unwrapped };
}

/** Web addresses inside any text, with trailing punctuation left outside. */
export const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>"'`]+/gi;
export function trimUrl(u: string): [string, string] {
  let tail = '';
  while (/[.,;:!?)\]}>'"]$/.test(u)) {
    const c = u.slice(-1);
    if (c === ')' && (u.match(/\(/g)?.length ?? 0) >= (u.match(/\)/g)?.length ?? 0)) break;
    tail = c + tail;
    u = u.slice(0, -1);
  }
  return [u, tail];
}

export function cleanText(text: string, o: CleanOpts): { text: string; links: number; changed: number; removed: number } {
  let links = 0;
  let changed = 0;
  let removed = 0;
  const out = text.replace(URL_IN_TEXT, (m) => {
    const [u, tail] = trimUrl(m);
    links++;
    try {
      const c = cleanUrl(u, o);
      if (c.url !== u) changed++;
      removed += c.removed.length;
      return c.url + tail;
    } catch {
      return m;
    }
  });
  return { text: out, links, changed, removed };
}

// ---- Building

export type SpaceAs = '%20' | '+' | '_' | '-';

/** Encodes like encodeURIComponent but with a chosen stand-in for spaces. */
export function encodePart(v: string, space: SpaceAs): string {
  const e = encodeURIComponent(space === '%20' || space === '+' ? v : v.replace(/ /g, space));
  return space === '+' ? e.replace(/%20/g, '+') : e;
}

export type ArrayStyle = 'repeat' | 'brackets' | 'comma';

export interface Pair {
  key: string;
  value: string;
  on: boolean;
}

export function buildQuery(pairs: Pair[], space: SpaceAs, arrays: ArrayStyle): string {
  const live = pairs.filter((p) => p.on && p.key !== '');
  if (arrays === 'repeat') return live.map((p) => `${encodePart(p.key, space)}=${encodePart(p.value, space)}`).join('&');
  const groups = new Map<string, string[]>();
  for (const p of live) groups.set(p.key, [...(groups.get(p.key) ?? []), p.value]);
  const out: string[] = [];
  for (const [k, vs] of groups) {
    if (vs.length === 1) out.push(`${encodePart(k, space)}=${encodePart(vs[0], space)}`);
    else if (arrays === 'brackets') for (const v of vs) out.push(`${encodePart(k, space)}%5B%5D=${encodePart(v, space)}`);
    else out.push(`${encodePart(k, space)}=${vs.map((v) => encodePart(v, space)).join(',')}`);
  }
  return out.join('&');
}

/** Base address with a new query string; keeps its own parameters unless replaced. */
export function withQuery(base: string, qs: string, keepExisting: boolean, replaceKeys: string[] = []): string {
  const hashAt = base.indexOf('#');
  const hash = hashAt >= 0 ? base.slice(hashAt) : '';
  const noHash = hashAt >= 0 ? base.slice(0, hashAt) : base;
  const qAt = noHash.indexOf('?');
  const path = qAt >= 0 ? noHash.slice(0, qAt) : noHash;
  const drop = new Set(replaceKeys.map((k) => k.toLowerCase()));
  const old = keepExisting && qAt >= 0 ? splitQuery(noHash.slice(qAt + 1), false).filter((p) => !drop.has(p.key.toLowerCase())).map((p) => (p.bare ? p.rawKey : `${p.rawKey}=${p.rawValue}`)) : [];
  const all = [...old, ...(qs ? [qs] : [])].join('&');
  return `${path}${all ? `?${all}` : ''}${hash}`;
}

// ---- Query string to JSON (nested keys like a[b][]=1 and a.b=1)

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

export function queryToJson(params: Param[], o: { nested: boolean; dots: boolean; types: boolean }): Record<string, Json> {
  const root: Record<string, Json> = {};
  const typed = (v: string): Json => (o.types ? (v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) ? Number(v) : v) : v);
  for (const p of params) {
    const val = p.bare ? (o.types ? true : '') : typed(p.value);
    let path: string[] = [p.key];
    if (o.nested) {
      const m = /^([^[\]]+)((?:\[[^\]]*\])+)$/.exec(p.key);
      if (m) path = [m[1], ...[...m[2].matchAll(/\[([^\]]*)\]/g)].map((x) => x[1])];
      if (o.dots) path = path.flatMap((k, i) => (i === 0 || !m ? k.split('.') : [k]));
    }
    let node: Record<string, Json> | Json[] = root;
    for (let i = 0; i < path.length; i++) {
      const k = path[i];
      const last = i === path.length - 1;
      if (Array.isArray(node)) {
        if (last) node.push(val);
        else {
          const nextIsIndex = path[i + 1] === '' || /^\d+$/.test(path[i + 1]);
          const idx = k === '' ? node.length : Number(k);
          node[idx] ??= nextIsIndex ? [] : {};
          node = node[idx] as Record<string, Json> | Json[];
        }
        continue;
      }
      if (last) {
        if (k === '') continue;
        const cur = node[k];
        node[k] = cur === undefined ? val : Array.isArray(cur) && !o.nested ? [...cur, val] : Array.isArray(cur) ? [...cur, val] : [cur, val];
      } else {
        const nextIsIndex = path[i + 1] === '' || /^\d+$/.test(path[i + 1]);
        const cur = node[k];
        if (cur === undefined || typeof cur !== 'object' || cur === null) node[k] = nextIsIndex ? [] : {};
        node = node[k] as Record<string, Json> | Json[];
      }
    }
  }
  return root;
}
