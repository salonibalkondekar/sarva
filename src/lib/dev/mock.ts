// Made-up test data. Seeded, so the same seed and fields always give the same rows.
// Emails and websites use reserved test domains (example.com and friends), so nothing real gets mail.

import type { Cell } from './sql.ts';

export function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = 'Aarav Aisha Akira Alejandro Amara Ana Andrei Anika Arjun Astrid Ayaan Beatriz Bilal Camila Carlos Chen Chloe Dara Daniel Diego Divya Elena Elif Emeka Emma Esther Fatima Felix Freya Gabriel Hana Hugo Ibrahim Imani Ines Isaac Ishaan Jamal Javier Jin Joao Kai Kavya Kenji Kofi Lara Leila Liam Lucas Lucia Maya Mateo Mei Mia Mohammed Nadia Naledi Nia Nikolai Noah Nour Olivia Omar Priya Rafael Ravi Rosa Rohan Sakura Samir Sara Sofia Tariq Thandiwe Theo Uma Valentina Wei Yara Yusuf Zainab Zara Zoe'.split(' ');
const LAST = 'Abebe Adeyemi Ahmed Ali Alvarez Andersen Bakker Banerjee Becker Bianchi Brown Castillo Chen Cohen Costa Dubois Dlamini Eriksson Fernandes Fischer Garcia Gupta Haddad Hansen Hernandez Hoang Ibrahim Ito Iyer Jansen Jensen Johnson Kaur Kim Kowalski Kumar Larsen Lee Lopez Martin Meyer Mensah Moreau Murphy Nakamura Nguyen Novak Okafor Oliveira Park Patel Petrov Popescu Quispe Rahman Reddy Rossi Santos Sato Schmidt Silva Singh Smith Suzuki Tanaka Taylor Torres Tran Van Dijk Wang Williams Wong Yamamoto Yilmaz Zhang Zulu'.split(' ');
const PLACES: [string, string, string, string][] = [
  ['Lisbon', 'Portugal', 'PT', '####-###'], ['Pune', 'India', 'IN', '######'], ['Bengaluru', 'India', 'IN', '######'], ['Nairobi', 'Kenya', 'KE', '#####'], ['Lagos', 'Nigeria', 'NG', '######'],
  ['Toronto', 'Canada', 'CA', '?#? #?#'], ['Austin', 'United States', 'US', '#####'], ['Denver', 'United States', 'US', '#####'], ['Mexico City', 'Mexico', 'MX', '#####'], ['Bogotá', 'Colombia', 'CO', '######'],
  ['São Paulo', 'Brazil', 'BR', '#####-###'], ['Buenos Aires', 'Argentina', 'AR', '?####???'], ['Lima', 'Peru', 'PE', '#####'], ['Madrid', 'Spain', 'ES', '#####'], ['Lyon', 'France', 'FR', '#####'],
  ['Hamburg', 'Germany', 'DE', '#####'], ['Utrecht', 'Netherlands', 'NL', '#### ??'], ['Copenhagen', 'Denmark', 'DK', '####'], ['Kraków', 'Poland', 'PL', '##-###'], ['Milan', 'Italy', 'IT', '#####'],
  ['Istanbul', 'Turkey', 'TR', '#####'], ['Cairo', 'Egypt', 'EG', '#####'], ['Dubai', 'United Arab Emirates', 'AE', ''], ['Cape Town', 'South Africa', 'ZA', '####'], ['Accra', 'Ghana', 'GH', '??-####-####'],
  ['Manchester', 'United Kingdom', 'GB', '?## #??'], ['Dublin', 'Ireland', 'IE', '?## ?#?#'], ['Stockholm', 'Sweden', 'SE', '### ##'], ['Seoul', 'South Korea', 'KR', '#####'], ['Osaka', 'Japan', 'JP', '###-####'],
  ['Taipei', 'Taiwan', 'TW', '###'], ['Singapore', 'Singapore', 'SG', '######'], ['Jakarta', 'Indonesia', 'ID', '#####'], ['Manila', 'Philippines', 'PH', '####'], ['Hanoi', 'Vietnam', 'VN', '######'],
  ['Melbourne', 'Australia', 'AU', '####'], ['Auckland', 'New Zealand', 'NZ', '####'], ['Santiago', 'Chile', 'CL', '#######'], ['Reykjavík', 'Iceland', 'IS', '###'], ['Vienna', 'Austria', 'AT', '####'],
];
const STREET = 'Oak Maple Cedar Willow Station Market Church Mill River Lake Park Hill Garden Harbour Bridge Castle Orchard Meadow Spring Forest Victoria King Queen High North South'.split(' ');
const STREET_KIND = 'Street Road Avenue Lane Way Close Drive Place Square Terrace'.split(' ');
const DOMAINS = ['example.com', 'example.org', 'example.net', 'mail.example', 'inbox.test'];
const CO_A = 'Blue Bright North Silver Green Red Swift Clear Open True Bold Quiet Prime Little Atlas Nova Summit Harbor Cedar Orbit'.split(' ');
const CO_B = 'Labs Works Systems Studio Foods Logistics Health Analytics Robotics Media Partners Supply Energy Goods Ventures Software Digital Design Cloud Bank'.split(' ');
const CO_END = ['Ltd', 'Inc', 'GmbH', 'LLC', 'Co', 'Pvt Ltd', 'BV', 'SA', ''];
const JOB_A = 'Senior Junior Lead Principal Staff Associate Chief Head'.split(' ');
const JOB_B = 'Software Data Product Marketing Sales Finance Operations Support Design Security People Research Legal Quality'.split(' ');
const JOB_C = 'Engineer Analyst Manager Designer Specialist Coordinator Director Consultant Scientist Officer'.split(' ');
const DEPTS = 'Engineering Sales Marketing Finance Support Operations Design Legal People Research Product Security'.split(' ');
const PROD_A = 'Classic Compact Deluxe Eco Ergonomic Handmade Lightweight Modern Portable Rustic Sleek Smart Vintage Waterproof Wireless'.split(' ');
const PROD_B = 'Bamboo Ceramic Cotton Glass Leather Linen Metal Oak Steel Wool Rubber Granite Copper Plastic Walnut'.split(' ');
const PROD_C = 'Backpack Bottle Chair Clock Desk Headphones Jacket Kettle Keyboard Lamp Mug Notebook Pillow Shoes Speaker Table Watch Wallet'.split(' ');
const WORDS = 'able about across after again air almost along also always among answer area around away back base became become before began behind being best better between both bring build built call came carry case cause change city clear close color come common could country course cover cross current dark day deep different does done door down draw during early earth east easy edge enough even ever every example face fact fall family far fast feel field fire first follow food form found free friend full game garden give good great green ground group grow half hand happen hard head hear heart heavy help high hold home horse hour house idea important inside island keep kind land large last late learn leave left letter light line list little live long look made main make many mark matter mean measure might mind minute moment morning mountain move much music name near never next night note nothing notice number object often open order other over page paper part pass past pattern people picture piece place plain plan plant play point power present problem produce question quick rain reach read ready real reason record remember rest river road rock room round rule same school science second seem sentence serve shape short show side simple since size slow small sound south space special stand start state stay still stone story street strong study such sure surface system table take talk team tell than thing think though thought through time together took toward town travel tree true turn under until upon usual very voice walk warm watch water while white whole wind window winter without wonder word work world write year young'.split(' ');
const STATUS = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const CURRENCIES = ['USD', 'EUR', 'INR', 'GBP', 'JPY', 'BRL', 'AUD', 'CAD', 'SGD', 'ZAR'];

export type KindId =
  | 'row' | 'uuid' | 'int' | 'decimal' | 'bool' | 'pick' | 'pattern' | 'constant'
  | 'first' | 'last' | 'full' | 'email' | 'username' | 'phone' | 'age' | 'birthdate'
  | 'street' | 'city' | 'country' | 'countryCode' | 'postcode' | 'address' | 'lat' | 'lng'
  | 'company' | 'job' | 'department' | 'product' | 'price' | 'currency' | 'status' | 'card'
  | 'url' | 'domain' | 'ipv4' | 'ipv6' | 'mac' | 'color'
  | 'date' | 'datetime' | 'time' | 'unix'
  | 'word' | 'words' | 'sentence' | 'paragraph';

export interface KindInfo {
  id: KindId;
  name: string;
  group: 'Basics' | 'People' | 'Places' | 'Business' | 'Internet' | 'Time' | 'Text';
  /** Labels for the two optional settings, with starting values. */
  a?: [string, string];
  b?: [string, string];
}

export const KINDS: KindInfo[] = [
  { id: 'row', name: 'Row number', group: 'Basics', a: ['Start', '1'] },
  { id: 'uuid', name: 'UUID', group: 'Basics' },
  { id: 'int', name: 'Whole number', group: 'Basics', a: ['From', '1'], b: ['To', '100'] },
  { id: 'decimal', name: 'Decimal', group: 'Basics', a: ['From', '0'], b: ['To', '100'] },
  { id: 'bool', name: 'True / false', group: 'Basics', a: ['% true', '50'] },
  { id: 'pick', name: 'One of a list', group: 'Basics', a: ['Choices', 'red, green, blue'] },
  { id: 'pattern', name: 'Pattern', group: 'Basics', a: ['# digit, ? letter', 'INV-####'] },
  { id: 'constant', name: 'Same value', group: 'Basics', a: ['Value', 'yes'] },
  { id: 'first', name: 'First name', group: 'People' },
  { id: 'last', name: 'Last name', group: 'People' },
  { id: 'full', name: 'Full name', group: 'People' },
  { id: 'email', name: 'Email', group: 'People' },
  { id: 'username', name: 'Username', group: 'People' },
  { id: 'phone', name: 'Phone', group: 'People' },
  { id: 'age', name: 'Age', group: 'People', a: ['From', '18'], b: ['To', '80'] },
  { id: 'birthdate', name: 'Birth date', group: 'People', a: ['Age from', '18'], b: ['Age to', '80'] },
  { id: 'street', name: 'Street', group: 'Places' },
  { id: 'city', name: 'City', group: 'Places' },
  { id: 'country', name: 'Country', group: 'Places' },
  { id: 'countryCode', name: 'Country code', group: 'Places' },
  { id: 'postcode', name: 'Postcode', group: 'Places' },
  { id: 'address', name: 'Full address', group: 'Places' },
  { id: 'lat', name: 'Latitude', group: 'Places' },
  { id: 'lng', name: 'Longitude', group: 'Places' },
  { id: 'company', name: 'Company', group: 'Business' },
  { id: 'job', name: 'Job title', group: 'Business' },
  { id: 'department', name: 'Department', group: 'Business' },
  { id: 'product', name: 'Product', group: 'Business' },
  { id: 'price', name: 'Price', group: 'Business', a: ['From', '1'], b: ['To', '500'] },
  { id: 'currency', name: 'Currency', group: 'Business' },
  { id: 'status', name: 'Order status', group: 'Business' },
  { id: 'card', name: 'Test card number', group: 'Business' },
  { id: 'url', name: 'Web address', group: 'Internet' },
  { id: 'domain', name: 'Domain', group: 'Internet' },
  { id: 'ipv4', name: 'IPv4', group: 'Internet' },
  { id: 'ipv6', name: 'IPv6', group: 'Internet' },
  { id: 'mac', name: 'MAC address', group: 'Internet' },
  { id: 'color', name: 'Colour (hex)', group: 'Internet' },
  { id: 'date', name: 'Date', group: 'Time', a: ['From', '2023-01-01'], b: ['To', '2025-12-31'] },
  { id: 'datetime', name: 'Date and time', group: 'Time', a: ['From', '2023-01-01'], b: ['To', '2025-12-31'] },
  { id: 'time', name: 'Time of day', group: 'Time' },
  { id: 'unix', name: 'Unix time', group: 'Time', a: ['From', '2023-01-01'], b: ['To', '2025-12-31'] },
  { id: 'word', name: 'Word', group: 'Text' },
  { id: 'words', name: 'A few words', group: 'Text', a: ['How many', '3'] },
  { id: 'sentence', name: 'Sentence', group: 'Text' },
  { id: 'paragraph', name: 'Paragraph', group: 'Text' },
];
export const KIND_GROUPS = ['Basics', 'People', 'Places', 'Business', 'Internet', 'Time', 'Text'] as const;
export const kindOf = (id: KindId) => KINDS.find((k) => k.id === id)!;

export interface Field {
  name: string;
  kind: KindId;
  a: string;
  b: string;
  /** Share of rows left empty (null), 0–100. */
  empty: number;
}

export const field = (name: string, kind: KindId): Field => ({ name, kind, a: kindOf(kind).a?.[1] ?? '', b: kindOf(kind).b?.[1] ?? '', empty: 0 });

const slug = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const num = (s: string, d: number) => (Number.isFinite(parseFloat(s)) ? parseFloat(s) : d);
const day = (s: string, d: string) => {
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() + 'T00:00:00Z' : s);
  return Number.isFinite(t) ? t : Date.parse(d + 'T00:00:00Z');
};
const iso = (ms: number) => new Date(ms).toISOString();

/** One row's worth of values; a person's first name, last name and email agree with each other. */
export function generate(fields: Field[], count: number, seed: string): Cell[][] {
  const r = rng(seed);
  const int = (lo: number, hi: number) => Math.floor(lo + r() * (hi - lo + 1));
  const of = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const pat = (p: string) => p.replace(/[#?*]/g, (c) => (c === '#' ? String(int(0, 9)) : c === '?' ? String.fromCharCode(65 + int(0, 25)) : of('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.split(''))));
  const sentence = () => {
    const w = Array.from({ length: int(6, 14) }, () => of(WORDS));
    w[0] = w[0][0].toUpperCase() + w[0].slice(1);
    return w.join(' ') + '.';
  };
  const hex = (n: number) => Array.from({ length: n }, () => int(0, 15).toString(16)).join('');
  const luhn = (body: string) => {
    let sum = 0;
    for (let i = 0; i < body.length; i++) {
      let d = Number(body[body.length - 1 - i]);
      if (i % 2 === 0) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
      sum += d;
    }
    return body + ((10 - (sum % 10)) % 10);
  };
  const rows: Cell[][] = [];
  for (let n = 0; n < count; n++) {
    const first = of(FIRST);
    const last = of(LAST);
    const place = of(PLACES);
    const co = `${of(CO_A)} ${of(CO_B)}`;
    const row: Cell[] = [];
    for (const f of fields) {
      if (f.empty > 0 && r() * 100 < f.empty) {
        row.push(null);
        continue;
      }
      let v: Cell;
      switch (f.kind) {
        case 'row': v = num(f.a, 1) + n; break;
        case 'uuid': v = `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[int(0, 3)]}${hex(3)}-${hex(12)}`; break;
        case 'int': { const lo = Math.ceil(num(f.a, 1)); const hi = Math.floor(num(f.b, 100)); v = int(Math.min(lo, hi), Math.max(lo, hi)); break; }
        case 'decimal': { const lo = num(f.a, 0); const hi = num(f.b, 100); v = Math.round((lo + r() * (hi - lo)) * 100) / 100; break; }
        case 'bool': v = r() * 100 < num(f.a, 50); break;
        case 'pick': { const c = f.a.split(/[,|\n]/).map((x) => x.trim()).filter(Boolean); v = c.length ? of(c) : null; break; }
        case 'pattern': v = pat(f.a || '###'); break;
        case 'constant': v = f.a; break;
        case 'first': v = first; break;
        case 'last': v = last; break;
        case 'full': v = `${first} ${last}`; break;
        case 'email': v = `${slug(first)}.${slug(last)}${r() < 0.3 ? int(1, 99) : ''}@${of(DOMAINS)}`; break;
        case 'username': v = `${slug(first)}${of(['', '_', '.'])}${slug(last).slice(0, int(1, 5))}${int(1, 999)}`; break;
        // 555-0100 to 555-0199 are set aside for fiction in North America
        case 'phone': v = `+1-${int(201, 989)}-555-01${String(int(0, 99)).padStart(2, '0')}`; break;
        case 'age': v = int(num(f.a, 18), num(f.b, 80)); break;
        case 'birthdate': { const now = Date.UTC(2026, 0, 1); const lo = now - num(f.b, 80) * 365.25 * 864e5; const hi = now - num(f.a, 18) * 365.25 * 864e5; v = iso(lo + r() * (hi - lo)).slice(0, 10); break; }
        case 'street': v = `${int(1, 250)} ${of(STREET)} ${of(STREET_KIND)}`; break;
        case 'city': v = place[0]; break;
        case 'country': v = place[1]; break;
        case 'countryCode': v = place[2]; break;
        case 'postcode': v = place[3] ? pat(place[3]) : ''; break;
        case 'address': v = `${int(1, 250)} ${of(STREET)} ${of(STREET_KIND)}, ${place[0]}${place[3] ? ' ' + pat(place[3]) : ''}, ${place[1]}`; break;
        case 'lat': v = Math.round((r() * 180 - 90) * 1e6) / 1e6; break;
        case 'lng': v = Math.round((r() * 360 - 180) * 1e6) / 1e6; break;
        case 'company': v = `${co}${(() => { const e = of(CO_END); return e ? ' ' + e : ''; })()}`; break;
        case 'job': { const a = of(JOB_A); v = a === 'Head' ? `Head of ${of(JOB_B)}` : `${a} ${of(JOB_B)} ${of(JOB_C)}`; break; }
        case 'department': v = of(DEPTS); break;
        case 'product': v = `${of(PROD_A)} ${of(PROD_B)} ${of(PROD_C)}`; break;
        case 'price': { const lo = num(f.a, 1); const hi = num(f.b, 500); v = Math.round((lo + r() * (hi - lo)) * 100) / 100; break; }
        case 'currency': v = of(CURRENCIES); break;
        case 'status': v = of(STATUS); break;
        case 'card': v = luhn(of(['400000', '555555', '601111']) + Array.from({ length: 9 }, () => int(0, 9)).join('')); break;
        case 'url': v = `https://${slug(co)}.example.com/${of(WORDS)}`; break;
        case 'domain': v = `${slug(co)}.${of(['example.com', 'example.org', 'example.net', 'test'])}`; break;
        case 'ipv4': v = of(['192.0.2', '198.51.100', '203.0.113']) + '.' + int(1, 254); break;
        case 'ipv6': v = `2001:db8:${hex(4)}:${hex(4)}::${hex(4)}`; break;
        case 'mac': v = Array.from({ length: 6 }, (_, i) => (i === 0 ? (int(0, 63) * 4 + 2).toString(16) : hex(2)).padStart(2, '0')).join(':'); break;
        case 'color': v = '#' + hex(6); break;
        case 'date':
        case 'datetime':
        case 'unix': {
          const lo = day(f.a, '2023-01-01');
          const hi = day(f.b, '2025-12-31') + (f.kind === 'date' ? 0 : 864e5 - 1000);
          const t = lo + r() * Math.max(0, hi - lo);
          v = f.kind === 'date' ? iso(t).slice(0, 10) : f.kind === 'unix' ? Math.floor(t / 1000) : iso(Math.floor(t / 1000) * 1000).replace('.000', '');
          break;
        }
        case 'time': v = `${String(int(0, 23)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`; break;
        case 'word': v = of(WORDS); break;
        case 'words': v = Array.from({ length: Math.max(1, Math.min(50, num(f.a, 3))) }, () => of(WORDS)).join(' '); break;
        case 'sentence': v = sentence(); break;
        case 'paragraph': v = Array.from({ length: int(3, 6) }, sentence).join(' '); break;
      }
      row.push(v);
    }
    rows.push(row);
  }
  return rows;
}

/** Rows to objects; names with dots (address.city) become nested objects. */
export function toObjects(names: string[], rows: Cell[][], nest: boolean): Record<string, unknown>[] {
  return rows.map((r) => {
    const o: Record<string, unknown> = {};
    names.forEach((n, i) => {
      if (!nest || !n.includes('.')) {
        o[n] = r[i];
        return;
      }
      const path = n.split('.');
      let cur = o;
      for (const p of path.slice(0, -1)) cur = (cur[p] = typeof cur[p] === 'object' && cur[p] !== null ? cur[p] : {}) as Record<string, unknown>;
      cur[path[path.length - 1]] = r[i];
    });
    return o;
  });
}

/** A fresh random seed word. */
export const newSeed = () => Math.random().toString(36).slice(2, 8);
