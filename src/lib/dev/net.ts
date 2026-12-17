// IPv4 and IPv6 addresses, subnets and ranges. Everything is a BigInt so both versions share the maths.

export type V = 4 | 6;
export interface Addr {
  v: V;
  n: bigint;
}
export interface Net {
  v: V;
  /** Network address (host bits cleared). */
  n: bigint;
  prefix: number;
  /** The address as typed, before host bits were cleared. */
  given: bigint;
}

export const BITS = (v: V) => (v === 4 ? 32 : 128);
const ALL = (v: V) => (1n << BigInt(BITS(v))) - 1n;
export const maskOf = (v: V, p: number) => (p === 0 ? 0n : (ALL(v) >> BigInt(BITS(v) - p)) << BigInt(BITS(v) - p));
export const sizeOf = (v: V, p: number) => 1n << BigInt(BITS(v) - p);

export class NetError extends Error {}

export function parse4(s: string): bigint {
  const t = s.trim();
  const parts = t.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) throw new NetError(`“${t}” isn’t an IPv4 address (four numbers 0–255, like 192.168.1.10).`);
  if (parts.some((p) => p.length > 1 && p.startsWith('0'))) throw new NetError('Leave out leading zeros: some systems read 010 as octal (8).');
  const nums = parts.map(Number);
  if (nums.some((x) => x > 255)) throw new NetError('Each part of an IPv4 address goes up to 255.');
  return nums.reduce((a, x) => (a << 8n) | BigInt(x), 0n);
}

export function parse6(s: string): bigint {
  let t = s.trim().replace(/^\[|\]$/g, '');
  t = t.replace(/%.*$/, ''); // zone such as %eth0
  if (!t.includes(':')) throw new NetError(`“${s.trim()}” isn’t an IPv6 address.`);
  // ::ffff:192.0.2.1 → ::ffff:c000:201
  const v4 = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) {
    const n = parse4(v4[2]);
    t = `${v4[1]}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const halves = t.split('::');
  if (halves.length > 2) throw new NetError('“::” can appear only once in an IPv6 address.');
  const read = (h: string) => (h ? h.split(':') : []);
  const head = read(halves[0]);
  const back = halves.length === 2 ? read(halves[1]) : [];
  for (const g of [...head, ...back]) if (!/^[0-9a-f]{1,4}$/i.test(g)) throw new NetError(`“${g}” isn’t a valid group: each holds 1–4 hex digits.`);
  const have = head.length + back.length;
  if (halves.length === 1 && have !== 8) throw new NetError(`An IPv6 address has 8 groups; this has ${have}. Use :: for a run of zeros.`);
  if (halves.length === 2 && have > 7) throw new NetError('Too many groups for “::” to stand for any zeros.');
  const groups = [...head.map((g) => parseInt(g, 16)), ...Array(8 - have).fill(0), ...back.map((g) => parseInt(g, 16))];
  return groups.reduce((a, g) => (a << 16n) | BigInt(g), 0n);
}

export function parseAddr(s: string): Addr {
  const t = s.trim();
  return t.includes(':') ? { v: 6, n: parse6(t) } : { v: 4, n: parse4(t) };
}

export function fmt4(n: bigint): string {
  return [24n, 16n, 8n, 0n].map((sh) => String((n >> sh) & 255n)).join('.');
}

export function groups6(n: bigint): number[] {
  return Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - i * 16)) & 0xffffn));
}

/** RFC 5952: lower case, no leading zeros, the longest run of 2+ zero groups as ::. */
export function fmt6(n: bigint): string {
  const g = groups6(n);
  let best = -1;
  let len = 0;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > len && j - i >= 2) [best, len] = [i, j - i];
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(':');
  return `${hex.slice(0, best).join(':')}::${hex.slice(best + len).join(':')}`;
}

export const expand6 = (n: bigint) => groups6(n).map((x) => x.toString(16).padStart(4, '0')).join(':');
export const fmt = (a: Addr) => (a.v === 4 ? fmt4(a.n) : fmt6(a.n));
export const fmtN = (v: V, n: bigint) => (v === 4 ? fmt4(n) : fmt6(n));

/** Mask as a prefix length, or an error if the ones aren’t all at the front. */
export function maskToPrefix(mask: bigint, v: V = 4): number {
  for (let p = 0; p <= BITS(v); p++) if (maskOf(v, p) === mask) return p;
  throw new NetError('That mask isn’t valid: its 1 bits must all come first (like 255.255.255.0).');
}

/** "10.0.0.5/24", "10.0.0.5 255.255.255.0", "10.0.0.5/255.255.255.0", "2001:db8::/48", or a bare address. */
export function parseNet(s: string, defaultPrefix?: number): Net {
  const t = s.trim().replace(/\s+/g, ' ');
  if (!t) throw new NetError('Type an address with a prefix, like 192.168.1.0/24.');
  const m = /^(\S+?)(?:\s*\/\s*(\S+)|\s+(\d+\.\d+\.\d+\.\d+))?$/.exec(t);
  if (!m) throw new NetError('Write it as address/prefix, like 192.168.1.0/24.');
  const a = parseAddr(m[1]);
  const rest = m[2] ?? m[3];
  let prefix: number;
  if (rest === undefined) prefix = defaultPrefix ?? BITS(a.v);
  else if (/^\d+$/.test(rest)) prefix = Number(rest);
  else if (a.v === 4 && /^\d+\.\d+\.\d+\.\d+$/.test(rest)) {
    const mask = parse4(rest);
    try {
      prefix = maskToPrefix(mask);
    } catch {
      // a wildcard mask (0.0.0.255) is the inverse of a netmask
      prefix = maskToPrefix(ALL(4) ^ mask);
    }
  } else throw new NetError(`“${rest}” isn’t a prefix length or mask.`);
  if (prefix < 0 || prefix > BITS(a.v)) throw new NetError(`IPv${a.v} prefixes go from 0 to ${BITS(a.v)}.`);
  return { v: a.v, n: a.n & maskOf(a.v, prefix), prefix, given: a.n };
}

export const last = (x: Net) => x.n | (ALL(x.v) ^ maskOf(x.v, x.prefix));
export const netText = (x: Net) => `${fmtN(x.v, x.n)}/${x.prefix}`;

// ---- What kind of address

interface Block {
  net: string;
  name: string;
}
const KINDS4: Block[] = [
  { net: '0.0.0.0/8', name: 'This network' },
  { net: '10.0.0.0/8', name: 'Private (RFC 1918)' },
  { net: '100.64.0.0/10', name: 'Carrier-grade NAT' },
  { net: '127.0.0.0/8', name: 'Loopback' },
  { net: '169.254.0.0/16', name: 'Link-local' },
  { net: '172.16.0.0/12', name: 'Private (RFC 1918)' },
  { net: '192.0.0.0/24', name: 'IETF protocol assignments' },
  { net: '192.0.2.0/24', name: 'Documentation (TEST-NET-1)' },
  { net: '192.88.99.0/24', name: '6to4 relay (retired)' },
  { net: '192.168.0.0/16', name: 'Private (RFC 1918)' },
  { net: '198.18.0.0/15', name: 'Benchmark testing' },
  { net: '198.51.100.0/24', name: 'Documentation (TEST-NET-2)' },
  { net: '203.0.113.0/24', name: 'Documentation (TEST-NET-3)' },
  { net: '224.0.0.0/4', name: 'Multicast' },
  { net: '255.255.255.255/32', name: 'Broadcast' },
  { net: '240.0.0.0/4', name: 'Reserved' },
];
const KINDS6: Block[] = [
  { net: '::/128', name: 'Unspecified' },
  { net: '::1/128', name: 'Loopback' },
  { net: '::ffff:0:0/96', name: 'IPv4-mapped' },
  { net: '64:ff9b::/96', name: 'NAT64' },
  { net: '100::/64', name: 'Discard only' },
  { net: '2001::/32', name: 'Teredo' },
  { net: '2001:db8::/32', name: 'Documentation' },
  { net: '2002::/16', name: '6to4' },
  { net: 'fc00::/7', name: 'Unique local (private)' },
  { net: 'fe80::/10', name: 'Link-local' },
  { net: 'ff00::/8', name: 'Multicast' },
  { net: '2000::/3', name: 'Global unicast (public)' },
];

export function kindOf(a: Addr): string {
  for (const b of a.v === 4 ? KINDS4 : KINDS6) {
    const x = parseNet(b.net);
    if (a.n >= x.n && a.n <= last(x)) return b.name;
  }
  return a.v === 4 ? 'Public' : 'Reserved';
}

export function class4(n: bigint): string {
  const f = Number(n >> 24n);
  return f < 128 ? 'A' : f < 192 ? 'B' : f < 224 ? 'C' : f < 240 ? 'D (multicast)' : 'E (reserved)';
}

export function bin(v: V, n: bigint, prefix?: number): string {
  const s = n.toString(2).padStart(BITS(v), '0');
  const size = v === 4 ? 8 : 16;
  const chunks = s.match(new RegExp(`.{${size}}`, 'g'))!;
  if (prefix === undefined) return chunks.join(v === 4 ? '.' : ':');
  return chunks.join(v === 4 ? '.' : ':');
}

/** Reverse-DNS name for an address, or the zone for a network on an octet/nibble edge. */
export function reverseName(v: V, n: bigint, prefix = BITS(v)): string {
  if (v === 4) {
    const octets = fmt4(n).split('.');
    const keep = Math.floor(prefix / 8);
    return [...octets.slice(0, Math.max(keep, prefix === 32 ? 4 : keep)).reverse(), 'in-addr.arpa'].join('.');
  }
  const nibbles = n.toString(16).padStart(32, '0').split('');
  const keep = Math.floor(prefix / 4);
  return [...nibbles.slice(0, keep).reverse(), 'ip6.arpa'].join('.');
}

export interface Info {
  net: Net;
  first: bigint;
  last: bigint;
  /** Usable hosts (IPv4 drops network and broadcast below /31). */
  firstHost: bigint;
  lastHost: bigint;
  hosts: bigint;
  total: bigint;
}

export function info(x: Net): Info {
  const l = last(x);
  const total = sizeOf(x.v, x.prefix);
  if (x.v === 4 && x.prefix <= 30) return { net: x, first: x.n, last: l, firstHost: x.n + 1n, lastHost: l - 1n, hosts: total - 2n, total };
  return { net: x, first: x.n, last: l, firstHost: x.n, lastHost: l, hosts: total, total };
}

// ---- Splitting

export function splitEqual(x: Net, newPrefix: number, limit = 4096): { nets: Net[]; count: bigint } {
  if (newPrefix < x.prefix) throw new NetError(`Pieces must be smaller than /${x.prefix}: pick a bigger number than ${x.prefix}.`);
  if (newPrefix > BITS(x.v)) throw new NetError(`IPv${x.v} stops at /${BITS(x.v)}.`);
  const count = 1n << BigInt(newPrefix - x.prefix);
  const step = sizeOf(x.v, newPrefix);
  const nets: Net[] = [];
  for (let i = 0n; i < count && i < BigInt(limit); i++) nets.push({ v: x.v, n: x.n + i * step, prefix: newPrefix, given: x.n + i * step });
  return { nets, count };
}

/** The smallest prefix whose block holds `hosts` usable addresses. */
export function prefixForHosts(v: V, hosts: bigint): number {
  for (let p = BITS(v); p >= 0; p--) {
    const size = sizeOf(v, p);
    const usable = v === 4 && p <= 30 ? size - 2n : size;
    if (usable >= hosts) return p;
  }
  throw new NetError('No block is that big.');
}

export interface Alloc {
  name: string;
  need: bigint;
  net?: Net;
}

/** Variable-length subnets: biggest first, each placed at the next aligned spot. */
export function splitByHosts(x: Net, wants: { name: string; need: bigint }[]): { allocs: Alloc[]; free: Net[] } {
  const order = wants.map((w, i) => ({ ...w, i, p: prefixForHosts(x.v, w.need) })).sort((a, b) => a.p - b.p || a.i - b.i);
  let cursor = x.n;
  const end = last(x);
  const out: Alloc[] = wants.map((w) => ({ ...w }));
  for (const w of order) {
    if (w.p < x.prefix) continue;
    const size = sizeOf(x.v, w.p);
    const start = ((cursor + size - 1n) / size) * size;
    if (start + size - 1n > end) continue;
    out[w.i].net = { v: x.v, n: start, prefix: w.p, given: start };
    cursor = start + size;
  }
  return { allocs: out, free: cursor <= end ? rangeToCidrs(x.v, cursor, end) : [] };
}

// ---- Ranges

/** The fewest CIDR blocks that cover start…end exactly. */
export function rangeToCidrs(v: V, start: bigint, end: bigint, limit = 10000): Net[] {
  if (end < start) [start, end] = [end, start];
  const out: Net[] = [];
  let cur = start;
  const bits = BITS(v);
  while (cur <= end && out.length < limit) {
    let p = bits;
    // grow the block while it stays aligned and inside the range
    while (p > 0) {
      const size = sizeOf(v, p - 1);
      if (cur % size !== 0n || cur + size - 1n > end) break;
      p--;
    }
    out.push({ v, n: cur, prefix: p, given: cur });
    cur += sizeOf(v, p);
  }
  return out;
}

/** "a - b", "a-b", a CIDR, or one address, as an inclusive range. */
export function parseRange(s: string): { v: V; start: bigint; end: bigint } {
  const t = s.trim();
  const m = /^(\S+)\s*(?:-|–|to)\s*(\S+)$/i.exec(t);
  if (m && !m[1].includes('/')) {
    const a = parseAddr(m[1]);
    // "10.0.0.5-20" is shorthand for 10.0.0.5 to 10.0.0.20
    const b = a.v === 4 && /^\d{1,3}$/.test(m[2]) ? { v: 4 as V, n: (a.n & ~255n) | BigInt(Number(m[2])) } : parseAddr(m[2]);
    if (a.v !== b.v) throw new NetError('Both ends must be the same IP version.');
    if (b.n > ALL(b.v)) throw new NetError('The end is out of range.');
    return a.n <= b.n ? { v: a.v, start: a.n, end: b.n } : { v: a.v, start: b.n, end: a.n };
  }
  const x = parseNet(t);
  return { v: x.v, start: x.n, end: last(x) };
}

/** Merge overlapping and touching ranges, then write them as the fewest CIDRs. */
export function mergeRanges(list: { v: V; start: bigint; end: bigint }[]): Net[] {
  const out: Net[] = [];
  for (const v of [4, 6] as V[]) {
    const r = list.filter((x) => x.v === v).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    const merged: { start: bigint; end: bigint }[] = [];
    for (const x of r) {
      const top = merged[merged.length - 1];
      if (top && x.start <= top.end + 1n) top.end = x.end > top.end ? x.end : top.end;
      else merged.push({ start: x.start, end: x.end });
    }
    for (const m of merged) out.push(...rangeToCidrs(v, m.start, m.end));
  }
  return out;
}

// ---- Conversions

/** Reads a lone address in any common spelling: dotted, integer, hex, binary, or IPv6. */
export function readAny(s: string): Addr {
  const t = s.trim().replace(/^\[|\]$/g, '');
  if (/^\d+$/.test(t)) {
    const n = BigInt(t);
    if (n <= ALL(4)) return { v: 4, n };
    if (n <= ALL(6)) return { v: 6, n };
    throw new NetError('That number is bigger than any IP address.');
  }
  if (/^0x[0-9a-f]+$/i.test(t)) {
    const n = BigInt(t);
    return t.length <= 10 ? { v: 4, n } : { v: 6, n };
  }
  if (/^(0b)?[01]{8}([.\s]?[01]{8}){3}$/.test(t)) return { v: 4, n: BigInt('0b' + t.replace(/^0b|[.\s]/g, '')) };
  if (/^0[0-7]{0,3}(\.0[0-7]{0,3}){3}$/.test(t)) return { v: 4, n: t.split('.').reduce((a, p) => (a << 8n) | BigInt(parseInt(p, 8)), 0n) };
  return parseAddr(t);
}

/** MAC → modified EUI-64 interface ID (flip the U/L bit, put ff:fe in the middle). */
export function eui64(mac: string): bigint {
  const hex = mac.toLowerCase().replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12) throw new NetError('A MAC address has 12 hex digits, like 00:1a:2b:3c:4d:5e.');
  const b = hex.match(/../g)!.map((x) => parseInt(x, 16));
  b[0] ^= 0x02;
  const id = [b[0], b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]];
  return id.reduce((a, x) => (a << 8n) | BigInt(x), 0n);
}

export function plural(n: bigint): string {
  if (n < 1_000_000_000_000n) return Number(n).toLocaleString('en-US');
  const e = n.toString().length - 1;
  return `${(Number(n / 10n ** BigInt(e - 3)) / 1000).toFixed(3).replace(/\.?0+$/, '')} × 10^${e}`;
}

/** 2^k written as a power, for IPv6 sizes. */
export const pow2 = (v: V, p: number) => `2^${BITS(v) - p}`;
