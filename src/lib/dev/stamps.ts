// Timestamps in the forms programs store them, read and written exactly (nanoseconds as BigInt).
import { readInstant, zoneParts, offsetMin, fromZoned, pad, ymdStr } from '../calc/dates.ts';
import { inspectUuid, objectIdTime, snowflake, SNOWFLAKE_EPOCHS, ulidTime } from './ids.ts';

export type ReadAs = 'auto' | 's' | 'ms' | 'us' | 'ns' | 'excel' | 'dotnet' | 'filetime' | 'webkit' | 'cocoa' | 'discord' | 'twitter';

export const READ_AS: { value: ReadAs; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 's', label: 'Unix s' },
  { value: 'ms', label: 'Unix ms' },
  { value: 'us', label: 'Unix µs' },
  { value: 'ns', label: 'Unix ns' },
  { value: 'excel', label: 'Excel' },
  { value: 'dotnet', label: '.NET ticks' },
  { value: 'filetime', label: 'FILETIME' },
  { value: 'webkit', label: 'Chrome' },
  { value: 'cocoa', label: 'Apple' },
  { value: 'discord', label: 'Discord ID' },
  { value: 'twitter', label: 'X ID' },
];

const NS = 1_000_000n;
/** Offsets from the Unix epoch. */
const TICKS_1 = 621355968000000000n; // .NET ticks (100 ns) from 0001-01-01 to 1970
const FT_1601 = 116444736000000000n; // FILETIME (100 ns) from 1601-01-01 to 1970
const WK_1601 = 11644473600000000n; // WebKit µs from 1601 to 1970
const COCOA = 978307200n; // seconds from 1970 to 2001-01-01
const EXCEL_DAY0 = -2209161600000; // 1899-12-30 as Unix ms

export interface Read {
  ns: bigint;
  kind: string;
  /** Wall-clock forms (Excel) are read in the chosen zone. */
  zoned?: boolean;
}

const KIND: Record<Exclude<ReadAs, 'auto'>, string> = {
  s: 'Unix time in seconds',
  ms: 'Unix time in milliseconds',
  us: 'Unix time in microseconds',
  ns: 'Unix time in nanoseconds',
  excel: 'an Excel / Sheets date number',
  dotnet: '.NET DateTime ticks',
  filetime: 'Windows FILETIME / LDAP time',
  webkit: 'Chrome / WebKit time',
  cocoa: 'Apple Cocoa / Core Data time',
  discord: 'a Discord ID',
  twitter: 'an X / Twitter ID',
};

/** A decimal string as a BigInt scaled by 10^digits, so 1.5 with 3 → 1500n. */
function scaled(t: string, digits: number): bigint {
  const neg = t.startsWith('-');
  const [i, f = ''] = t.replace(/^-/, '').split('.');
  const v = BigInt(i || '0') * 10n ** BigInt(digits) + BigInt((f + '0'.repeat(digits)).slice(0, digits) || '0');
  return neg ? -v : v;
}

function guess(t: string): Exclude<ReadAs, 'auto'> {
  const [int, frac] = t.replace(/^-/, '').split('.');
  const d = int.length;
  if (d <= 5 && (frac !== undefined || Number(int) > 0) && !t.startsWith('-')) return 'excel';
  if (d <= 11) return 's';
  if (d <= 14) return 'ms';
  if (d <= 16) return 'us';
  if (d === 17) return 'webkit';
  if (d === 18) return BigInt(int) > 500000000000000000n ? 'dotnet' : 'filetime';
  return 'ns';
}

/** Reads a number in a given form, or any date text, ObjectId, ULID or time-based UUID. */
export function readStamp(text: string, as: ReadAs, zone: string, dayFirst = true): Read | undefined {
  const raw = text.trim();
  if (!raw) return undefined;
  const t = raw.replace(/[,_\s]/g, '').replace(/−/g, '-');
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const k = as === 'auto' ? guess(t) : as;
    let ns: bigint;
    switch (k) {
      case 's':
        ns = scaled(t, 9);
        break;
      case 'ms':
        ns = scaled(t, 6);
        break;
      case 'us':
        ns = scaled(t, 3);
        break;
      case 'ns':
        ns = scaled(t, 0);
        break;
      case 'dotnet':
        ns = (scaled(t, 0) - TICKS_1) * 100n;
        break;
      case 'filetime':
        ns = (scaled(t, 0) - FT_1601) * 100n;
        break;
      case 'webkit':
        ns = (scaled(t, 0) - WK_1601) * 1000n;
        break;
      case 'cocoa':
        ns = scaled(t, 9) + COCOA * 1_000_000_000n;
        break;
      case 'discord':
      case 'twitter': {
        const sf = snowflake(t, SNOWFLAKE_EPOCHS[k]);
        if (!sf) return undefined;
        ns = BigInt(sf.ms) * NS;
        break;
      }
      case 'excel': {
        // The serial is a wall-clock date with no zone; read it in the chosen zone.
        const days = Number(t);
        const wall = Math.round(EXCEL_DAY0 + days * 86_400_000);
        const p = zoneParts('UTC', wall);
        const z = fromZoned(p, zone);
        ns = BigInt(z.ms) * NS;
        return Math.abs(Number(ns / NS)) > 8.64e15 ? undefined : { ns, kind: KIND.excel, zoned: true };
      }
    }
    return Math.abs(Number(ns / NS)) > 8.64e15 ? undefined : { ns, kind: KIND[k] };
  }
  const oid = objectIdTime(raw);
  if (oid !== undefined) return { ns: BigInt(oid) * NS, kind: 'a MongoDB ObjectId' };
  const ul = ulidTime(raw);
  if (ul !== undefined) return { ns: BigInt(ul) * NS, kind: 'a ULID' };
  const u = inspectUuid(raw);
  if (u) return u.ms !== undefined ? { ns: BigInt(u.ms) * NS + BigInt(u.sub ?? 0) * 100n, kind: `a UUID ${u.kind}` } : undefined;
  const got = readInstant(raw, zone, dayFirst);
  if (got) return { ns: BigInt(Math.round(got.ms)) * NS, kind: got.kind };
  const d = Date.parse(raw);
  return Number.isNaN(d) ? undefined : { ns: BigInt(d) * NS, kind: 'a date' };
}

const div = (a: bigint, b: bigint) => {
  // Floor division that also works for times before 1970.
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
};
function decimal(n: bigint, unit: bigint, digits: number): string {
  const whole = div(n, unit);
  const rest = n - whole * unit;
  if (!rest) return String(whole);
  return `${whole}.${String(rest).padStart(digits, '0').replace(/0+$/, '')}`;
}

export interface Row {
  id: string;
  label: string;
  value: string;
}

/** The same moment written in each form. */
export function allForms(ns: bigint, zone: string): Row[] {
  const ms = Number(div(ns, NS));
  const p = zoneParts(zone, ms);
  const off = offsetMin(zone, ms);
  const fracNs = ns - div(ns, 1_000_000_000n) * 1_000_000_000n;
  const fracText = fracNs ? `.${String(fracNs).padStart(9, '0').replace(/0+$/, '')}` : '';
  const tz = off === 0 ? 'Z' : `${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  const iso = (q: typeof p, z: string) => `${ymdStr(q)}T${pad(q.h)}:${pad(q.mi)}:${pad(q.s)}${fracText}${z}`;
  const u = zoneParts('UTC', ms);
  const wallMs = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s, ((ms % 1000) + 1000) % 1000);
  const excel = (wallMs - EXCEL_DAY0) / 86_400_000;
  const secs = div(ns, 1_000_000_000n);
  const hex8 = (secs >= 0n && secs < 2n ** 32n ? secs.toString(16).padStart(8, '0') : '');
  return [
    { id: 's', label: 'Unix seconds', value: String(secs) },
    { id: 'ms', label: 'Unix milliseconds', value: String(div(ns, NS)) },
    { id: 'us', label: 'Unix microseconds', value: String(div(ns, 1000n)) },
    { id: 'ns', label: 'Unix nanoseconds', value: String(ns) },
    { id: 'iso', label: 'ISO 8601, UTC', value: iso(u, 'Z') },
    { id: 'isoz', label: 'ISO 8601, with offset', value: iso(p, tz) },
    { id: 'http', label: 'HTTP / RFC 1123', value: new Date(ms).toUTCString() },
    { id: 'sql', label: 'SQL DATETIME', value: `${ymdStr(p)} ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}` },
    { id: 'excel', label: 'Excel / Sheets', value: String(Math.round(excel * 1e8) / 1e8) },
    { id: 'dotnet', label: '.NET ticks', value: String(div(ns, 100n) + TICKS_1) },
    { id: 'filetime', label: 'FILETIME / LDAP', value: String(div(ns, 100n) + FT_1601) },
    { id: 'webkit', label: 'Chrome / WebKit', value: String(div(ns, 1000n) + WK_1601) },
    { id: 'cocoa', label: 'Apple Cocoa', value: decimal(ns - COCOA * 1_000_000_000n, 1_000_000_000n, 9) },
    { id: 'julian', label: 'Julian day', value: (ms / 86_400_000 + 2440587.5).toFixed(6) },
    ...(hex8 ? [{ id: 'oid', label: 'ObjectId at this second', value: `${hex8}0000000000000000` }] : []),
  ];
}
