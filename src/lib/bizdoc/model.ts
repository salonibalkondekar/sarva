// Business documents: what each kind holds, and the sums. No drawing here (see pdf.ts).

export type Kind = 'invoice' | 'gst' | 'receipt' | 'quote' | 'bill' | 'proforma' | 'credit' | 'po' | 'packing' | 'expense' | 'timesheet';

export type Col = 'desc' | 'hsn' | 'sku' | 'qty' | 'price' | 'disc' | 'tax' | 'amount' | 'date' | 'category' | 'hours' | 'rate' | 'ordered' | 'shipped';

export interface Party {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId: string;
  /** GST state code ("27"), for GST invoices. */
  state?: string;
}

export interface Item {
  id: string;
  desc: string;
  detail: string;
  qty: number;
  unit: string;
  price: number;
  /** Discount on this line, in %. */
  disc: number;
  /** Tax rate on this line, in % (per-line tax and GST). */
  tax: number;
  hsn: string;
  sku: string;
  date: string;
  category: string;
  /** Timesheets: "2:30" or "2.5". */
  hours: string;
  shipped: number;
}

export type TaxMode = 'none' | 'overall' | 'line';
export interface Tax {
  name: string;
  rate: number;
}
export interface Field {
  label: string;
  value: string;
}

export type Template = 'classic' | 'band' | 'minimal';
export type Paper = 'a4' | 'letter' | 'a5' | 'roll';
export type DateStyle = 'dmy-words' | 'mdy-words' | 'dmy' | 'iso';
export type Stamp = '' | 'paid' | 'unpaid' | 'overdue' | 'draft' | 'cancelled';

export interface Doc {
  id: string;
  kind: Kind;
  number: string;
  date: string;
  /** Due date, valid-until or delivery date, by kind. */
  date2: string;
  from: Party;
  to: Party;
  shipTo: Party;
  useShipTo: boolean;
  items: Item[];
  taxMode: TaxMode;
  taxes: Tax[];
  inclusive: boolean;
  discKind: 'pct' | 'amt';
  discount: number;
  shipping: number;
  paid: number;
  roundOff: boolean;
  /** Expense reports: advance already given. */
  advance: number;
  fields: Field[];
  /** What the tax number is called: GSTIN, VAT no., ABN… */
  taxLabel: string;
  notes: string;
  terms: string;
  upi: string;
  bank: string;
  payLink: string;
  method: string;
  /** Credit notes: the invoice being corrected. */
  ref: string;
  refDate: string;
  reason: string;
  /** GST: place of supply (state code) and reverse charge. */
  pos: string;
  reverse: boolean;
  logo: string;
  signature: string;
  signName: string;
  stamp: Stamp;
  copies: number;
  /** Timesheets: round each entry up to this many minutes (0 = as typed). */
  roundTo: number;
}

export interface Look {
  template: Template;
  accent: string;
  paper: Paper;
  currency: string;
  dates: DateStyle;
  words: boolean;
}

export interface KindInfo {
  title: string;
  prefix: string;
  date2?: string;
  toLabel: string;
  shipLabel?: string;
  cols: Col[];
  money: boolean;
  tax: boolean;
  paid: boolean;
  pay: boolean;
  sign: string;
  accept?: boolean;
  method?: boolean;
  ref?: boolean;
  gst?: boolean;
  /** Notes printed by default. */
  note?: string;
}

export const KINDS: Record<Kind, KindInfo> = {
  invoice: { title: 'Invoice', prefix: 'INV-', date2: 'Due date', toLabel: 'Bill to', shipLabel: 'Ship to', cols: ['desc', 'qty', 'price', 'disc', 'tax', 'amount'], money: true, tax: true, paid: true, pay: true, sign: 'Authorised signatory' },
  gst: { title: 'Tax Invoice', prefix: 'GST-', date2: 'Due date', toLabel: 'Bill to', shipLabel: 'Ship to', cols: ['desc', 'hsn', 'qty', 'price', 'disc', 'tax', 'amount'], money: true, tax: true, paid: true, pay: true, sign: 'Authorised signatory', gst: true },
  receipt: { title: 'Receipt', prefix: 'RCT-', toLabel: 'Received from', cols: ['desc', 'qty', 'price', 'amount'], money: true, tax: true, paid: false, pay: false, sign: 'Received by', method: true },
  quote: { title: 'Quote', prefix: 'QT-', date2: 'Valid until', toLabel: 'Prepared for', cols: ['desc', 'qty', 'price', 'disc', 'tax', 'amount'], money: true, tax: true, paid: false, pay: false, sign: 'Prepared by', accept: true },
  bill: { title: 'Bill', prefix: '', toLabel: 'Customer', cols: ['desc', 'qty', 'price', 'amount'], money: true, tax: true, paid: true, pay: true, sign: '' },
  proforma: { title: 'Proforma Invoice', prefix: 'PI-', date2: 'Valid until', toLabel: 'Bill to', shipLabel: 'Ship to', cols: ['desc', 'qty', 'price', 'disc', 'tax', 'amount'], money: true, tax: true, paid: false, pay: true, sign: 'Authorised signatory', note: 'This is a proforma invoice, not a demand for payment or a tax invoice.' },
  credit: { title: 'Credit Note', prefix: 'CN-', toLabel: 'Credit to', cols: ['desc', 'qty', 'price', 'tax', 'amount'], money: true, tax: true, paid: false, pay: false, sign: 'Authorised signatory', ref: true },
  po: { title: 'Purchase Order', prefix: 'PO-', date2: 'Deliver by', toLabel: 'Vendor', shipLabel: 'Deliver to', cols: ['desc', 'sku', 'qty', 'price', 'tax', 'amount'], money: true, tax: true, paid: false, pay: false, sign: 'Authorised by' },
  packing: { title: 'Packing Slip', prefix: 'PS-', date2: 'Ship date', toLabel: 'Ship to', shipLabel: 'Bill to', cols: ['desc', 'sku', 'ordered', 'shipped'], money: false, tax: false, paid: false, pay: false, sign: 'Packed by' },
  expense: { title: 'Expense Report', prefix: 'EXP-', toLabel: 'Submitted to', cols: ['date', 'category', 'desc', 'amount'], money: true, tax: false, paid: false, pay: false, sign: 'Employee' },
  timesheet: { title: 'Invoice', prefix: 'INV-', date2: 'Due date', toLabel: 'Bill to', cols: ['date', 'desc', 'hours', 'rate', 'amount'], money: true, tax: true, paid: true, pay: true, sign: 'Authorised signatory' },
};

export const EXPENSE_CATEGORIES = ['Travel', 'Meals', 'Hotel', 'Fuel', 'Taxi', 'Supplies', 'Phone', 'Software', 'Other'];
export const METHODS = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Other'];

/** GST state and union territory codes. */
export const GST_STATES: [string, string][] = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'],
  ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'], ['96', 'Outside India'],
];
export const stateName = (code: string) => GST_STATES.find(([c]) => c === code)?.[1] ?? '';

const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Checks a GSTIN's shape, state code and check character. Returns a problem, or '' when fine. */
export function gstinProblem(raw: string): string {
  const g = raw.trim().toUpperCase();
  if (!g) return '';
  if (g.length !== 15) return 'A GSTIN has 15 characters.';
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return 'That doesn’t look like a GSTIN (2 digits, PAN, entity number, Z, check).';
  if (!stateName(g.slice(0, 2))) return `${g.slice(0, 2)} isn’t a GST state code.`;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = B36.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  const check = B36[(36 - (sum % 36)) % 36];
  return check === g[14] ? '' : `The last character should be ${check}: check for a typing mistake.`;
}

// ── Numbers ──

export function minorDigits(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}
export const roundTo = (x: number, d: number) => {
  const f = 10 ** d;
  return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f;
};

/** "2:30", "2.5", "2h 30m", "150m" → hours. */
export function readHours(s: string): number {
  const t = s.trim().toLowerCase();
  if (!t) return 0;
  let m = /^(\d+):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) + Number(m[2]) / 60;
  m = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/.exec(t);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) + Number(m[2] ?? 0) / 60;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
export const hoursText = (h: number) => {
  const mins = Math.round(h * 60);
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
};

export interface LineCalc {
  item: Item;
  qty: number;
  gross: number;
  discount: number;
  /** After line and overall discounts, before tax (tax taken out when prices include it). */
  taxable: number;
  rate: number;
  tax: number;
  /** What the line column shows: qty × price less line discount. */
  amount: number;
}

export interface TaxLine {
  name: string;
  rate: number;
  amount: number;
}

export interface Totals {
  lines: LineCalc[];
  subtotal: number;
  lineDiscounts: number;
  discount: number;
  taxable: number;
  taxLines: TaxLine[];
  tax: number;
  shipping: number;
  roundOff: number;
  total: number;
  paid: number;
  balance: number;
  hours: number;
  /** GST: inter-state supplies pay IGST, the rest CGST + SGST. */
  interState: boolean;
  /** GST summary by HSN and rate. */
  hsn: { hsn: string; rate: number; taxable: number; tax: number }[];
  /** Expense totals by category. */
  categories: { name: string; amount: number }[];
  units: { ordered: number; shipped: number };
}

export function lineQty(d: Doc, it: Item): number {
  if (d.kind === 'timesheet') {
    let h = readHours(it.hours);
    if (!Number.isFinite(h)) return 0;
    if (d.roundTo > 0) h = Math.ceil(Math.round(h * 60 * 1000) / 1000 / d.roundTo) * (d.roundTo / 60);
    return h;
  }
  if (d.kind === 'expense') return 1;
  return Number.isFinite(it.qty) ? it.qty : 0;
}

const n0 = (x: number) => (Number.isFinite(x) ? x : 0);

export function totals(d: Doc, currency: string): Totals {
  const k = KINDS[d.kind];
  const dp = minorDigits(currency);
  const r = (x: number) => roundTo(x, dp);
  const used = d.items.filter((it) => it.desc.trim() || n0(it.price) || it.hours.trim());
  const perLine = k.tax && (k.gst || d.taxMode === 'line');
  const overall = k.tax && !k.gst && d.taxMode === 'overall';
  const rateOf = (it: Item) => (perLine ? n0(it.tax) : overall ? d.taxes.reduce((a, t) => a + n0(t.rate), 0) : 0);

  // Line amounts and line discounts.
  const base = used.map((item) => {
    const qty = lineQty(d, item);
    const gross = r(qty * n0(item.price));
    const ld = k.cols.includes('disc') ? r((gross * Math.min(100, Math.max(0, n0(item.disc)))) / 100) : 0;
    return { item, qty, gross, ld, net: gross - ld };
  });
  const subtotal = r(base.reduce((a, b) => a + b.net, 0));
  const lineDiscounts = r(base.reduce((a, b) => a + b.ld, 0));
  const discount = !k.money || d.kind === 'expense' ? 0 : r(Math.min(subtotal, Math.max(0, d.discKind === 'pct' ? (subtotal * n0(d.discount)) / 100 : n0(d.discount))));

  // Spread the overall discount over the lines so tax is charged on what's actually paid.
  let left = discount;
  const lines: LineCalc[] = base.map((b, i) => {
    const share = i === base.length - 1 ? left : subtotal ? r((discount * b.net) / subtotal) : 0;
    left = r(left - share);
    const after = b.net - share;
    const rate = rateOf(b.item);
    const taxable = d.inclusive && rate ? r(after / (1 + rate / 100)) : after;
    return { item: b.item, qty: b.qty, gross: b.gross, discount: b.ld, taxable, rate, tax: r(d.inclusive && rate ? after - taxable : (taxable * rate) / 100), amount: b.net };
  });
  const taxable = r(lines.reduce((a, l) => a + l.taxable, 0));

  const interState = !!k.gst && !!d.pos && !!d.from.state && d.pos !== d.from.state;
  const taxLines: TaxLine[] = [];
  const hsnMap = new Map<string, { hsn: string; rate: number; taxable: number; tax: number }>();
  if (k.gst) {
    const byRate = new Map<number, { taxable: number; tax: number }>();
    for (const l of lines) {
      const e = byRate.get(l.rate) ?? { taxable: 0, tax: 0 };
      e.taxable += l.taxable;
      e.tax += l.tax;
      byRate.set(l.rate, e);
      const key = `${l.item.hsn.trim()}|${l.rate}`;
      const h = hsnMap.get(key) ?? { hsn: l.item.hsn.trim(), rate: l.rate, taxable: 0, tax: 0 };
      h.taxable = r(h.taxable + l.taxable);
      h.tax = r(h.tax + l.tax);
      hsnMap.set(key, h);
    }
    for (const [rate, e] of [...byRate].sort((a, b) => a[0] - b[0])) {
      if (!rate) continue;
      const t = r(e.tax);
      if (interState) taxLines.push({ name: 'IGST', rate, amount: t });
      else {
        const half = r(t / 2);
        taxLines.push({ name: 'CGST', rate: rate / 2, amount: half }, { name: 'SGST', rate: rate / 2, amount: r(t - half) });
      }
    }
  } else if (perLine) {
    const byRate = new Map<number, number>();
    for (const l of lines) if (l.rate) byRate.set(l.rate, (byRate.get(l.rate) ?? 0) + l.tax);
    for (const [rate, t] of [...byRate].sort((a, b) => a[0] - b[0])) taxLines.push({ name: d.taxes[0]?.name.trim() || 'Tax', rate, amount: r(t) });
  } else if (overall) {
    const all = d.taxes.filter((t) => n0(t.rate));
    const sumRate = all.reduce((a, t) => a + n0(t.rate), 0);
    const totalTax = r(lines.reduce((a, l) => a + l.tax, 0));
    let rest = totalTax;
    all.forEach((t, i) => {
      const amt = i === all.length - 1 ? rest : r((totalTax * n0(t.rate)) / sumRate);
      rest = r(rest - amt);
      taxLines.push({ name: t.name.trim() || 'Tax', rate: n0(t.rate), amount: amt });
    });
  }
  const tax = r(taxLines.reduce((a, t) => a + t.amount, 0));
  const shipping = k.money && d.kind !== 'expense' ? r(Math.max(0, n0(d.shipping))) : 0;
  const before = r(taxable + tax + shipping);
  const roundOff = k.money && d.roundOff ? r(Math.round(before) - before) : 0;
  const total = r(before + roundOff);
  const paid = d.kind === 'receipt' ? total : d.kind === 'expense' ? r(n0(d.advance)) : k.paid ? r(Math.max(0, n0(d.paid))) : 0;

  const cats = new Map<string, number>();
  if (d.kind === 'expense') for (const l of lines) cats.set(l.item.category || 'Other', r((cats.get(l.item.category || 'Other') ?? 0) + l.amount));

  return {
    lines,
    subtotal,
    lineDiscounts,
    discount,
    taxable,
    taxLines,
    tax,
    shipping,
    roundOff,
    total,
    paid,
    balance: r(total - paid),
    hours: d.kind === 'timesheet' ? lines.reduce((a, l) => a + l.qty, 0) : 0,
    interState,
    hsn: [...hsnMap.values()],
    categories: [...cats].map(([name, amount]) => ({ name, amount })),
    units: { ordered: lines.reduce((a, l) => a + l.qty, 0), shipped: lines.reduce((a, l) => a + n0(l.item.shipped), 0) },
  };
}

// ── Formatting ──

const LOCALE: Record<string, string> = { INR: 'en-IN', USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', AUD: 'en-AU', CAD: 'en-CA', SGD: 'en-SG', NZD: 'en-NZ', ZAR: 'en-ZA' };
export const localeFor = (currency: string) => LOCALE[currency] ?? 'en-US';

/** Money as text. `hasGlyph` lets the PDF fall back to the code when its font lacks a symbol. */
export function fmtMoney(x: number, currency: string, hasGlyph?: (s: string) => boolean): string {
  const dp = minorDigits(currency);
  let s: string;
  try {
    s = new Intl.NumberFormat(localeFor(currency), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: dp, maximumFractionDigits: dp }).format(x);
  } catch {
    s = `${currency} ${x.toFixed(dp)}`;
  }
  s = s.replace('-', '−');
  if (hasGlyph && ![...s].every((c) => hasGlyph(c))) {
    s = new Intl.NumberFormat(localeFor(currency), { style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: dp, maximumFractionDigits: dp }).format(x).replace(/ /g, ' ').replace('-', '−');
  }
  return s;
}

export function fmtQty(x: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(x);
}
export const fmtRate = (x: number) => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(x)}%`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(iso: string, style: DateStyle): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const [y, mo, d] = [m[1], Number(m[2]), Number(m[3])];
  if (style === 'iso') return iso;
  if (style === 'dmy') return `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  if (style === 'mdy-words') return `${MONTHS[mo - 1]} ${d}, ${y}`;
  return `${d} ${MONTHS[mo - 1]} ${y}`;
}

export function addDaysIso(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return t.toISOString().slice(0, 10);
}

/** INV-0007 → INV-0008; 2026/41 → 2026/42; "" → 1. Keeps zero padding. */
export function nextNumber(n: string, prefix: string): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(n.trim());
  if (!m) return `${prefix}${'1'.padStart(4, '0')}`;
  const next = String(Number(m[2]) + 1).padStart(m[2].length, '0');
  return `${m[1]}${next}${m[3]}`;
}

// ── New documents ──

export const uid = () => Math.random().toString(36).slice(2, 10);

export function blankItem(over: Partial<Item> = {}): Item {
  return { id: uid(), desc: '', detail: '', qty: 1, unit: '', price: NaN, disc: 0, tax: 0, hsn: '', sku: '', date: '', category: '', hours: '', shipped: NaN, ...over };
}
export const blankParty = (): Party => ({ name: '', address: '', email: '', phone: '', taxId: '', state: '' });

export function newDoc(kind: Kind, today: string, number?: string): Doc {
  const k = KINDS[kind];
  const gst = kind === 'gst';
  return {
    id: uid(),
    kind,
    number: number ?? `${k.prefix}${'1'.padStart(4, '0')}`,
    date: today,
    date2: k.date2 ? addDaysIso(today, kind === 'po' || kind === 'packing' ? 7 : kind === 'quote' || kind === 'proforma' ? 30 : 15) : '',
    from: blankParty(),
    to: blankParty(),
    shipTo: blankParty(),
    useShipTo: false,
    items: [blankItem({ tax: gst ? 18 : 0, qty: kind === 'expense' ? 1 : 1, shipped: kind === 'packing' ? 1 : NaN })],
    taxMode: 'none',
    taxes: [{ name: 'Tax', rate: 0 }],
    inclusive: false,
    discKind: 'pct',
    discount: 0,
    shipping: 0,
    paid: 0,
    roundOff: gst,
    advance: 0,
    fields: [],
    taxLabel: gst ? 'GSTIN' : 'Tax ID',
    notes: k.note ?? '',
    terms: '',
    upi: '',
    bank: '',
    payLink: '',
    method: 'UPI',
    ref: '',
    refDate: '',
    reason: '',
    pos: '',
    reverse: false,
    logo: '',
    signature: '',
    signName: '',
    stamp: '',
    copies: 1,
    roundTo: 0,
  };
}

/** Plain-text name for the file and the saved list. */
export function fileName(d: Doc): string {
  const k = KINDS[d.kind];
  const who = d.kind === 'expense' ? d.from.name.trim() : d.to.name.trim() || d.from.name.trim();
  return `${k.title} ${d.number}${who ? ` ${who}` : ''}`.replace(/[\\/:*?"<>|]+/g, '-').trim();
}
