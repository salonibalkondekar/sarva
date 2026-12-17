import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon } from '../../ui/fields.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { today, ymdStr } from '../../lib/calc/dates.ts';
import { renderDoc } from '../../lib/bizdoc/pdf.ts';
import {
  EXPENSE_CATEGORIES,
  GST_STATES,
  KINDS,
  METHODS,
  blankItem,
  fileName,
  fmtMoney,
  gstinProblem,
  hoursText,
  nextNumber,
  newDoc,
  readHours,
  totals,
  uid,
  type Doc,
  type Item,
  type Kind,
  type Look,
  type Party,
} from '../../lib/bizdoc/model.ts';
import { Grid, IconBtn, ImagePick, Modal, Num, Preview, Section, SignPad, SmallBtn, Txt, CurrencySearch, lab, useStore } from './parts.tsx';

const SLUG_KIND: Record<string, Kind> = {
  'invoice-generator': 'invoice',
  'gst-invoice-generator': 'gst',
  'receipt-generator': 'receipt',
  'quote-generator': 'quote',
  'bill-generator': 'bill',
  'proforma-invoice': 'proforma',
  'credit-note': 'credit',
  'purchase-order-generator': 'po',
  'packing-slip': 'packing',
  'expense-report': 'expense',
  'timesheet-to-invoice': 'timesheet',
};

const ACCENTS = ['#0f766e', '#1d4ed8', '#7c3aed', '#be123c', '#c2410c', '#334155'];
const UP = 'M12 19V5M5 12l7-7 7 7';
const DOWN = 'M12 5v14M5 12l7 7 7-7';
const COPY = 'M9 9h10v10H9zM5 15V5h10';
const BIN = 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3';

/** What carries over from one document to the next: your details. */
type Me = Pick<Doc, 'from' | 'logo' | 'upi' | 'bank' | 'payLink' | 'signName' | 'signature' | 'taxLabel'>;
const meOf = (d: Doc): Me => ({ from: d.from, logo: d.logo, upi: d.upi, bank: d.bank, payLink: d.payLink, signName: d.signName, signature: d.signature, taxLabel: d.taxLabel });

function defaultCurrency(): string {
  try {
    const c = localStorage.getItem('sarva:calc:currency');
    if (c) return c;
  } catch {
    /* fine */
  }
  const l = typeof navigator === 'undefined' ? '' : navigator.language;
  return /-IN$/i.test(l) ? 'INR' : /-GB$/i.test(l) ? 'GBP' : /-US$/i.test(l) ? 'USD' : 'INR';
}

const isoToday = () => ymdStr(today());

export default function BusinessDocument({ slug = 'invoice-generator' }: { slug?: string }) {
  const kind = SLUG_KIND[slug] ?? 'invoice';
  const k = KINDS[kind];
  const meKey = kind === 'expense' ? 'me-employee' : 'me';
  const [me, setMe, meReady] = useStore<Me | null>(meKey, null);
  const [look, setLook] = useStore<Look>('look', () => ({ template: 'classic', accent: ACCENTS[0], paper: kind === 'bill' ? 'roll' : 'a4', currency: defaultCurrency(), dates: 'dmy-words', words: true }));
  const [doc, setDocRaw, docReady] = useStore<Doc | null>(`draft:${kind}`, null);
  const [saved, setSaved] = useStore<Doc[]>('saved', []);
  const [clients, setClients] = useStore<Party[]>('clients', []);
  const [showSaved, setShowSaved] = useState(false);
  const [full, setFull] = useState(false);
  const [signing, setSigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const fresh = (number?: string, keep?: Doc): Doc => {
    const d = newDoc(kind, isoToday(), number);
    const m = me ?? (keep ? meOf(keep) : null);
    const out: Doc = m ? { ...d, ...m, from: { ...d.from, ...m.from } } : d;
    if (keep) Object.assign(out, { taxMode: keep.taxMode, taxes: keep.taxes, inclusive: keep.inclusive, notes: keep.notes, terms: keep.terms, roundOff: keep.roundOff, roundTo: keep.roundTo, copies: keep.copies, fields: keep.fields.map((f) => ({ label: f.label, value: '' })) });
    return out;
  };

  // A first document, with your details filled in.
  useEffect(() => {
    if (docReady && meReady && !doc) setDocRaw(fresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docReady, meReady, doc]);

  const setDoc = (p: Partial<Doc> | ((d: Doc) => Partial<Doc>)) =>
    setDocRaw((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...(typeof p === 'function' ? p(prev) : p) };
      const before = JSON.stringify(meOf(prev));
      if (JSON.stringify(meOf(next)) !== before) setMe(meOf(next));
      return next;
    });

  const t = useMemo(() => (doc ? totals(doc, look.currency) : null), [doc, look.currency]);
  const key = useMemo(() => JSON.stringify([doc, look]), [doc, look]);
  const mine = saved.filter((s) => s.kind === kind);
  const known = useMemo(() => {
    const m = new Map<string, Item>();
    for (const s of saved) for (const it of s.items) if (it.desc.trim()) m.set(it.desc.trim(), it);
    return m;
  }, [saved]);

  if (!doc || !t) return <ToolLayout mainLabel="Document"><div className="p-6 text-[13px] text-muted">Loading…</div></ToolLayout>;

  const money = (x: number) => fmtMoney(x, look.currency);
  const setFrom = (p: Partial<Party>) => setDoc((d) => ({ from: { ...d.from, ...p } }));
  const setTo = (p: Partial<Party>) => setDoc((d) => ({ to: { ...d.to, ...p } }));
  const setShip = (p: Partial<Party>) => setDoc((d) => ({ shipTo: { ...d.shipTo, ...p } }));
  const setItem = (id: string, p: Partial<Item>) => setDoc((d) => ({ items: d.items.map((it) => (it.id === id ? { ...it, ...p } : it)) }));
  const move = (i: number, by: number) =>
    setDoc((d) => {
      const items = [...d.items];
      const [x] = items.splice(i, 1);
      items.splice(i + by, 0, x);
      return { items };
    });

  const upsert = (d: Doc) => setSaved((list) => [d, ...list.filter((x) => x.id !== d.id)].slice(0, 500));
  const make = async () => (await renderDoc(doc, look)).bytes;
  const download = async () => {
    setBusy(true);
    try {
      const bytes = await make();
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${fileName(doc)}.pdf`);
      upsert(doc);
      setMsg('Saved to your list on this device');
    } finally {
      setBusy(false);
    }
  };
  const print = async () => {
    const bytes = await make();
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    f.src = url;
    f.onload = () => {
      try {
        f.contentWindow?.print();
      } catch {
        window.open(url, '_blank');
      }
      setTimeout(() => (f.remove(), URL.revokeObjectURL(url)), 60_000);
    };
    document.body.appendChild(f);
  };
  const startNew = () => {
    const nums = [doc.number, ...mine.map((s) => s.number)];
    const best = nums.reduce((a, n) => (Number(/(\d+)\D*$/.exec(n)?.[1] ?? -1) > Number(/(\d+)\D*$/.exec(a)?.[1] ?? -1) ? n : a), doc.number);
    upsert(doc);
    setDocRaw(fresh(nextNumber(best, k.prefix), doc));
    setMsg('');
  };

  const gstErr = (v: string) => (kind === 'gst' || doc.taxLabel === 'GSTIN' ? gstinProblem(v) : '');
  const fromLabel = kind === 'expense' ? 'Employee' : kind === 'po' ? 'Your company' : 'Your business';
  const qtyLabel = kind === 'packing' ? 'Ordered' : 'Qty';
  const priceLabel = kind === 'expense' ? 'Amount' : kind === 'timesheet' ? 'Rate per hour' : 'Price';
  const showLineTax = kind === 'gst' || (k.tax && doc.taxMode === 'line');

  const partyFields = (p: Party, set: (x: Partial<Party>) => void, who: string, opts: { clientList?: boolean; state?: boolean } = {}) => (
    <Grid min={200}>
      <Txt
        label={`${who} name`}
        value={p.name}
        list={opts.clientList ? 'biz-clients' : undefined}
        onChange={(name) => {
          const c = opts.clientList ? clients.find((x) => x.name === name) : undefined;
          set(c ? { ...c } : { name });
          if (c && kind === 'gst' && c.state) setDoc({ pos: c.state });
        }}
      />
      <Txt label="Email" value={p.email} onChange={(email) => set({ email })} type="email" />
      <Txt label="Phone" value={p.phone} onChange={(phone) => set({ phone })} type="tel" />
      <Txt
        label={doc.taxLabel || 'Tax ID'}
        value={p.taxId}
        error={gstErr(p.taxId)}
        onChange={(taxId) => {
          const g = taxId.trim().toUpperCase();
          const st = /^\d{2}/.test(g) && GST_STATES.some(([c]) => c === g.slice(0, 2)) ? g.slice(0, 2) : undefined;
          set({ taxId, ...(opts.state && st ? { state: st } : {}) });
          if (opts.state && st && opts.clientList && kind === 'gst') setDoc({ pos: st });
        }}
      />
      {opts.state && (
        <StateSelect
          label="State"
          value={p.state ?? ''}
          onChange={(state) => {
            set({ state });
            if (opts.clientList && kind === 'gst') setDoc({ pos: state });
          }}
        />
      )}
      <Txt className="col-span-full" label="Address" value={p.address} onChange={(address) => set({ address })} area rows={2} />
    </Grid>
  );

  const panel = (
    <>
      <Preview make={make} deps={[key]} onOpen={() => setFull(true)} />
      {/[\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0FFF\u1100-\u11FF\u3040-\u9FFF\uAC00-\uD7AF]/.test(key) && (
        <p className="m-0 rounded-lg bg-[var(--warn-soft)] p-2.5 text-[12.5px] text-ink" data-script-note>
          Hindi, Arabic, Chinese and other non-Latin letters can’t be printed in the PDF yet. Write those words in English letters for now.
        </p>
      )}
      <Segmented label="Style" name="bd-tpl" value={look.template} onChange={(template) => setLook({ ...look, template })} options={[{ value: 'classic', label: 'Classic' }, { value: 'band', label: 'Band' }, { value: 'minimal', label: 'Minimal' }]} />
      <div className={lab}>
        <span>Colour</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {ACCENTS.map((a) => (
            <button key={a} type="button" className={`h-7 w-7 rounded-full border-2 ${look.accent === a ? 'border-ink' : 'border-transparent'}`} style={{ background: a }} aria-label={`Colour ${a}`} aria-pressed={look.accent === a} onClick={() => setLook({ ...look, accent: a })} />
          ))}
          <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-line-strong" title="Your own colour" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={look.accent} onChange={(e) => setLook({ ...look, accent: e.target.value })} aria-label="Your own colour" />
          </label>
        </div>
      </div>
      <Segmented label="Paper" name="bd-paper" value={look.paper} onChange={(paper) => setLook({ ...look, paper })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'a5', label: 'A5' }, { value: 'roll', label: '80 mm' }]} />
      {k.money && <CurrencySearch value={look.currency} onChange={(currency) => setLook({ ...look, currency })} />}
      <PickGrid label="Dates" value={look.dates} onChange={(dates) => setLook({ ...look, dates })} options={[{ value: 'dmy-words', label: '15 Dec 2026' }, { value: 'mdy-words', label: 'Dec 15, 2026' }, { value: 'dmy', label: '15/12/2026' }, { value: 'iso', label: '2026-12-15' }]} />
      {k.money && kind !== 'expense' && (
        <PickGrid label="Stamp" columns={3} value={doc.stamp} onChange={(stamp) => setDoc({ stamp })} options={[{ value: '', label: 'None' }, { value: 'paid', label: 'Paid' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'overdue', label: 'Overdue' }, { value: 'draft', label: 'Draft' }, { value: 'cancelled', label: 'Void' }]} />
      )}
      {kind === 'gst' && look.paper !== 'roll' && <Segmented label="Copies" name="bd-copies" value={doc.copies} onChange={(copies) => setDoc({ copies })} options={[{ value: 1, label: 'Original' }, { value: 2, label: '+ Duplicate' }, { value: 3, label: '+ Triplicate' }]} />}
      {k.money && <Check label="Total in words" checked={look.words} onChange={(words) => setLook({ ...look, words })} />}
    </>
  );

  return (
    <ToolLayout
      mainLabel="Document"
      wide
      panelTitle="Look"
      panel={panel}
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={startNew} title="Start the next one, numbered after this">
            <Icon d="M12 5v14M5 12h14" />
            New
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => setShowSaved(true)}>
            <Icon d="M5 4h14v16l-7-4-7 4z" />
            Saved{mine.length ? ` (${mine.length})` : ''}
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={print}>
            <Icon d="M7 9V3h10v6M7 17H4v-6h16v6h-3M7 14h10v7H7z" />
            Print
          </button>
          <button type="button" className="btn btn-primary" onClick={download} disabled={busy}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            {busy ? 'Working…' : 'Download PDF'}
          </button>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3">
        <datalist id="biz-clients">{clients.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        <datalist id="biz-items">{[...known.keys()].slice(0, 200).map((d) => <option key={d} value={d} />)}</datalist>
        <datalist id="biz-cats">{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        {msg && <p className="m-0 text-[12.5px] text-accent-strong" role="status">{msg}</p>}

        <Section title={`${kind === 'gst' ? 'Tax invoice' : k.title} details`} id="details">
          <Grid>
            <Txt label={kind === 'packing' ? 'Order no.' : kind === 'expense' ? 'Report no.' : kind === 'gst' || kind === 'timesheet' ? 'Invoice no.' : `${k.title} no.`} value={doc.number} onChange={(number) => setDoc({ number })} />
            <Txt label={kind === 'receipt' ? 'Date paid' : 'Date'} type="date" value={doc.date} onChange={(date) => setDoc({ date })} />
            {k.date2 && <Txt label={k.date2} type="date" value={doc.date2} onChange={(date2) => setDoc({ date2 })} />}
            {k.ref && <Txt label="Against invoice no." value={doc.ref} onChange={(ref) => setDoc({ ref })} />}
            {k.ref && <Txt label="Invoice date" type="date" value={doc.refDate} onChange={(refDate) => setDoc({ refDate })} />}
            {kind === 'gst' && <StateSelect label="Place of supply" value={doc.pos} onChange={(pos) => setDoc({ pos })} />}
          </Grid>
          {k.method && <PickGrid label="Paid by" columns={6} value={doc.method} onChange={(method) => setDoc({ method })} options={METHODS.map((m) => ({ value: m, label: m }))} />}
          {k.ref && <Txt label="Reason for the credit" value={doc.reason} onChange={(reason) => setDoc({ reason })} area rows={2} placeholder="Returned goods, price correction, cancelled order…" />}
          {kind === 'gst' && <Check label="Tax payable on reverse charge" checked={doc.reverse} onChange={(reverse) => setDoc({ reverse })} />}
          {kind === 'timesheet' && <Segmented label="Round each entry up to" name="bd-round" value={doc.roundTo} onChange={(roundTo) => setDoc({ roundTo })} options={[{ value: 0, label: 'As typed' }, { value: 6, label: '6 min' }, { value: 15, label: '15 min' }, { value: 30, label: '30 min' }]} />}
          {doc.fields.map((f, i) => (
            <div key={i} className="flex items-end gap-2" data-field-row>
              <Txt className="flex-1" label="Field name" value={f.label} placeholder="PO number, Project…" onChange={(label) => setDoc((d) => ({ fields: d.fields.map((x, j) => (j === i ? { ...x, label } : x)) }))} />
              <Txt className="flex-1" label="Value" value={f.value} onChange={(value) => setDoc((d) => ({ fields: d.fields.map((x, j) => (j === i ? { ...x, value } : x)) }))} />
              <IconBtn label="Remove field" d={BIN} onClick={() => setDoc((d) => ({ fields: d.fields.filter((_, j) => j !== i) }))} />
            </div>
          ))}
          <div>
            <SmallBtn label="Add a field" icon="M12 5v14M5 12h14" onClick={() => setDoc((d) => ({ fields: [...d.fields, { label: '', value: '' }] }))} />
          </div>
        </Section>

        <Section title={fromLabel} id="from" right={kind !== 'expense' ? <ImagePick label="Logo" hideLabel value={doc.logo} onChange={(logo) => setDoc({ logo })} /> : undefined}>
          {partyFields(doc.from, setFrom, kind === 'expense' ? 'Employee' : 'Business', { state: kind === 'gst' })}
          {kind !== 'gst' && kind !== 'expense' && kind !== 'packing' && (
            <PickGrid label="Tax number is called" columns={5} value={doc.taxLabel} onChange={(taxLabel) => setDoc({ taxLabel })} options={['Tax ID', 'GSTIN', 'VAT no.', 'EIN', 'ABN'].map((v) => ({ value: v, label: v }))} />
          )}
        </Section>

        <Section
          title={k.toLabel}
          id="to"
          right={
            doc.to.name.trim() && kind !== 'expense' ? (
              <SmallBtn
                label={clients.some((c) => c.name === doc.to.name.trim()) ? 'Update saved client' : 'Save client'}
                onClick={() => setClients((list) => [{ ...doc.to, name: doc.to.name.trim() }, ...list.filter((c) => c.name !== doc.to.name.trim())].slice(0, 300))}
              />
            ) : undefined
          }
        >
          {partyFields(doc.to, setTo, kind === 'expense' ? 'Manager or company' : kind === 'po' ? 'Vendor' : 'Client', { clientList: true, state: kind === 'gst' })}
          {k.shipLabel && <Check label={`Different ${k.shipLabel.toLowerCase()} address`} checked={doc.useShipTo} onChange={(useShipTo) => setDoc({ useShipTo })} />}
          {k.shipLabel && doc.useShipTo && partyFields(doc.shipTo, setShip, k.shipLabel)}
        </Section>

        <Section title={kind === 'expense' ? 'Expenses' : kind === 'timesheet' ? 'Hours' : 'Items'} id="items">
          <div className="flex flex-col gap-2" data-items>
            {doc.items.map((it, i) => {
              const line = t.lines.find((l) => l.item.id === it.id);
              const hrs = kind === 'timesheet' ? readHours(it.hours) : 0;
              return (
                <div key={it.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface2/40 p-2.5" data-item={i + 1}>
                  <div className="flex items-end gap-2">
                    {(kind === 'expense' || kind === 'timesheet') && <Txt className="w-[150px] flex-none" label="Date" type="date" value={it.date} onChange={(date) => setItem(it.id, { date })} />}
                    <Txt
                      className="flex-1"
                      label={kind === 'timesheet' ? 'Work done' : kind === 'expense' ? 'What for' : 'Description'}
                      value={it.desc}
                      list="biz-items"
                      onChange={(desc) => {
                        const prev = known.get(desc.trim());
                        setItem(it.id, prev && !Number.isFinite(it.price) ? { desc, price: prev.price, unit: prev.unit, hsn: prev.hsn, sku: prev.sku, tax: kind === 'gst' || doc.taxMode === 'line' ? prev.tax : it.tax } : { desc });
                      }}
                    />
                    <div className="flex flex-none items-center">
                      <IconBtn label={`Move line ${i + 1} up`} d={UP} onClick={() => move(i, -1)} disabled={i === 0} />
                      <IconBtn label={`Move line ${i + 1} down`} d={DOWN} onClick={() => move(i, 1)} disabled={i === doc.items.length - 1} />
                      {it.detail === '' && kind !== 'expense' && <IconBtn label={`Add detail to line ${i + 1}`} d="M4 6h16M4 12h10M4 18h7" onClick={() => setItem(it.id, { detail: ' ' })} />}
                      <IconBtn label={`Copy line ${i + 1}`} d={COPY} onClick={() => setDoc((d) => ({ items: [...d.items.slice(0, i + 1), { ...it, id: uid() }, ...d.items.slice(i + 1)] }))} />
                      <IconBtn label={`Remove line ${i + 1}`} d={BIN} onClick={() => setDoc((d) => ({ items: d.items.length > 1 ? d.items.filter((x) => x.id !== it.id) : [blankItem()] }))} />
                    </div>
                  </div>
                  <div className="grid items-end gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))' }}>
                    {kind === 'expense' && <Txt label="Category" value={it.category} list="biz-cats" onChange={(category) => setItem(it.id, { category })} />}
                    {kind === 'gst' && <Txt label="HSN/SAC" value={it.hsn} onChange={(hsn) => setItem(it.id, { hsn })} />}
                    {(kind === 'po' || kind === 'packing') && <Txt label="SKU" value={it.sku} onChange={(sku) => setItem(it.id, { sku })} />}
                    {kind === 'timesheet' && <Txt label="Hours" value={it.hours} placeholder="2:30" onChange={(hours) => setItem(it.id, { hours })} error={it.hours.trim() && !Number.isFinite(hrs) ? 'Try 2:30 or 2.5' : undefined} />}
                    {kind !== 'expense' && kind !== 'timesheet' && <Num label={qtyLabel} value={it.qty} onChange={(qty) => setItem(it.id, { qty })} />}
                    {kind === 'packing' && <Num label="Shipped" value={it.shipped} onChange={(shipped) => setItem(it.id, { shipped })} />}
                    {kind !== 'expense' && kind !== 'timesheet' && kind !== 'packing' && <Txt label="Unit" value={it.unit} placeholder="pcs, hrs, kg" onChange={(unit) => setItem(it.id, { unit })} />}
                    {k.money && <Num label={priceLabel} value={it.price} onChange={(price) => setItem(it.id, { price })} />}
                    {k.cols.includes('disc') && <Num label="Discount" unit="%" value={it.disc} onChange={(disc) => setItem(it.id, { disc })} />}
                    {showLineTax && <Num label={kind === 'gst' ? 'GST rate' : 'Tax rate'} unit="%" value={it.tax} onChange={(tax) => setItem(it.id, { tax })} />}
                    {k.money && (
                      <div className="flex h-9 items-center justify-end text-[14px] font-semibold tabular-nums text-ink" data-line-amount>
                        {kind === 'timesheet' && line ? <span className="mr-auto text-[12.5px] font-normal text-muted">{hoursText(line.qty)} h</span> : null}
                        {money(line?.amount ?? 0)}
                      </div>
                    )}
                  </div>
                  {it.detail !== '' ? (
                    <Txt label="More detail (smaller text under the line)" value={it.detail} onChange={(detail) => setItem(it.id, { detail })} area rows={2} />
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <SmallBtn label={kind === 'expense' ? 'Add expense' : kind === 'timesheet' ? 'Add entry' : 'Add line'} icon="M12 5v14M5 12h14" onClick={() => setDoc((d) => ({ items: [...d.items, blankItem({ tax: kind === 'gst' ? (d.items.at(-1)?.tax ?? 18) : d.items.at(-1)?.tax ?? 0, price: kind === 'timesheet' ? (d.items.at(-1)?.price ?? NaN) : NaN, date: kind === 'expense' || kind === 'timesheet' ? (d.items.at(-1)?.date ?? '') : '', shipped: kind === 'packing' ? 1 : NaN })] }))} />
          </div>
        </Section>

        {k.money && (
          <Section title={kind === 'expense' ? 'Totals' : 'Tax and totals'} id="totals">
            {k.tax && kind !== 'gst' && (
              <Segmented label="Tax" name="bd-taxmode" value={doc.taxMode} onChange={(taxMode) => setDoc({ taxMode })} options={[{ value: 'none', label: 'No tax' }, { value: 'overall', label: 'Same for all' }, { value: 'line', label: 'Per line' }]} />
            )}
            {k.tax && kind !== 'gst' && doc.taxMode === 'overall' && (
              <div className="flex flex-col gap-2">
                {doc.taxes.map((tx, i) => (
                  <div key={i} className="flex items-end gap-2" data-tax-row>
                    <Txt className="flex-1" label="Tax name" value={tx.name} placeholder="VAT, GST, CGST…" onChange={(name) => setDoc((d) => ({ taxes: d.taxes.map((x, j) => (j === i ? { ...x, name } : x)) }))} />
                    <Num className="w-28 flex-none" label="Rate" unit="%" value={tx.rate} onChange={(rate) => setDoc((d) => ({ taxes: d.taxes.map((x, j) => (j === i ? { ...x, rate } : x)) }))} />
                    <IconBtn label="Remove tax" d={BIN} disabled={doc.taxes.length === 1} onClick={() => setDoc((d) => ({ taxes: d.taxes.filter((_, j) => j !== i) }))} />
                  </div>
                ))}
                <div>
                  <SmallBtn label="Add another tax" icon="M12 5v14M5 12h14" onClick={() => setDoc((d) => ({ taxes: [...d.taxes, { name: '', rate: 0 }] }))} />
                </div>
              </div>
            )}
            {k.tax && kind !== 'gst' && doc.taxMode === 'line' && <Txt label="Tax name" value={doc.taxes[0]?.name ?? 'Tax'} onChange={(name) => setDoc((d) => ({ taxes: [{ name, rate: d.taxes[0]?.rate ?? 0 }, ...d.taxes.slice(1)] }))} />}
            <Grid>
              {kind !== 'expense' && (
                <div className="flex items-end gap-1.5">
                  <Num className="flex-1" label="Discount on the total" value={doc.discount} onChange={(discount) => setDoc({ discount })} />
                  <div className="seg flex-none" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="radiogroup" aria-label="Discount as">
                    {(['pct', 'amt'] as const).map((v) => (
                      <label key={v}>
                        <input type="radio" className="sr-only" name="bd-disc" checked={doc.discKind === v} onChange={() => setDoc({ discKind: v })} />
                        {v === 'pct' ? '%' : 'Amount'}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {kind !== 'expense' && kind !== 'credit' && <Num label="Shipping" value={doc.shipping} onChange={(shipping) => setDoc({ shipping })} />}
              {k.paid && <Num label="Already paid" value={doc.paid} onChange={(paid) => setDoc({ paid })} />}
              {kind === 'expense' && <Num label="Advance received" value={doc.advance} onChange={(advance) => setDoc({ advance })} />}
            </Grid>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {k.tax && (kind === 'gst' || doc.taxMode !== 'none') && <Check label="Prices include tax" checked={doc.inclusive} onChange={(inclusive) => setDoc({ inclusive })} />}
              <Check label="Round the total to a whole number" checked={doc.roundOff} onChange={(roundOff) => setDoc({ roundOff })} />
            </div>
            <dl className="m-0 grid gap-1 rounded-lg bg-surface2/60 p-3 text-[13.5px]" data-totals>
              {kind === 'timesheet' && <Line k="Hours" v={hoursText(t.hours)} id="hours" />}
              {(t.discount > 0 || t.taxLines.length > 0 || t.shipping > 0 || t.roundOff !== 0) && <Line k="Subtotal" v={money(t.subtotal)} id="subtotal" />}
              {t.discount > 0 && <Line k="Discount" v={`−${money(t.discount)}`} id="discount" />}
              {t.taxLines.map((x) => (
                <Line key={x.name + x.rate} k={`${x.name} ${x.rate}%`} v={money(x.amount)} id={`tax-${x.name}-${x.rate}`} />
              ))}
              {t.shipping > 0 && <Line k="Shipping" v={money(t.shipping)} id="shipping" />}
              {t.roundOff !== 0 && <Line k="Round off" v={`${t.roundOff > 0 ? '+' : '−'}${money(Math.abs(t.roundOff))}`} id="round" />}
              <Line k={kind === 'expense' ? 'Total expenses' : kind === 'credit' ? 'Total credit' : 'Total'} v={money(t.total)} id="total" strong />
              {kind !== 'expense' && t.paid > 0 && kind !== 'receipt' && <Line k="Balance due" v={money(t.balance)} id="balance" strong />}
              {kind === 'expense' && t.paid > 0 && <Line k={t.balance >= 0 ? 'To reimburse' : 'To return'} v={money(Math.abs(t.balance))} id="balance" strong />}
              {kind === 'gst' && doc.pos && doc.from.state && <p className="m-0 text-[12px] text-muted" data-gst-kind>{t.interState ? 'Different states: IGST' : 'Same state: CGST + SGST'}</p>}
            </dl>
          </Section>
        )}

        {k.pay && (
          <Section title="How to get paid" id="pay">
            <Grid min={220}>
              <Txt label="UPI ID" value={doc.upi} placeholder="name@bank" onChange={(upi) => setDoc({ upi })} error={doc.upi.trim() && !/^[\w.-]{2,}@[a-z][\w.-]*$/i.test(doc.upi.trim()) ? 'A UPI ID looks like name@bank' : undefined} />
              <Txt label="Payment link" value={doc.payLink} placeholder="https://…" onChange={(payLink) => setDoc({ payLink })} />
              <Txt label="Bank details" value={doc.bank} onChange={(bank) => setDoc({ bank })} area rows={3} placeholder={'Account name\nAccount no.\nIFSC / SWIFT'} />
            </Grid>
            {doc.upi.trim() && look.currency !== 'INR' && <p className="m-0 text-[12px] text-muted">UPI QR codes only work in rupees, so the code is left off.</p>}
          </Section>
        )}

        <Section title="Notes" id="notes">
          <Grid min={260}>
            <Txt label="Notes" value={doc.notes} onChange={(notes) => setDoc({ notes })} area rows={3} placeholder={kind === 'packing' ? 'Handle with care…' : 'Thank you for your business.'} />
            {kind !== 'packing' && kind !== 'expense' && <Txt label="Terms" value={doc.terms} onChange={(terms) => setDoc({ terms })} area rows={3} placeholder={kind === 'quote' ? 'Prices valid for 30 days. 50% advance.' : 'Payment due within 15 days.'} />}
          </Grid>
        </Section>

        {k.sign && (
          <Section title="Signature" id="sign">
            <Grid min={220}>
              <Txt label="Name" value={doc.signName} onChange={(signName) => setDoc({ signName })} />
              <ImagePick label="Signature picture" value={doc.signature} onChange={(signature) => setDoc({ signature })} />
            </Grid>
            {signing ? (
              <SignPad
                onDone={(signature) => {
                  setDoc({ signature });
                  setSigning(false);
                }}
                onCancel={() => setSigning(false)}
              />
            ) : (
              <div>
                <SmallBtn label="Sign here instead" icon="M3 17c3 0 4-6 6-6s1 5 3 5 3-4 5-4 2 2 4 2" onClick={() => setSigning(true)} />
              </div>
            )}
          </Section>
        )}
      </div>

      {full && (
        <Modal title="Preview" wide onClose={() => setFull(false)}>
          <Preview make={make} deps={[key, 'full']} />
        </Modal>
      )}
      {showSaved && (
        <SavedList
          kind={kind}
          list={mine}
          currency={look.currency}
          current={doc}
          onSaveCurrent={() => upsert(doc)}
          onOpen={(d) => {
            setDocRaw(d);
            setShowSaved(false);
          }}
          onDuplicate={(d) => {
            const best = mine.reduce((a, s) => (Number(/(\d+)\D*$/.exec(s.number)?.[1] ?? -1) > Number(/(\d+)\D*$/.exec(a)?.[1] ?? -1) ? s.number : a), doc.number);
            setDocRaw({ ...d, id: uid(), number: nextNumber(best, k.prefix), date: isoToday(), stamp: '', paid: 0 });
            setShowSaved(false);
          }}
          onDelete={(id) => setSaved((l) => l.filter((x) => x.id !== id))}
          onRestore={(docs) => setSaved((l) => [...docs.filter((d) => !l.some((x) => x.id === d.id)), ...l])}
          all={saved}
          onClose={() => setShowSaved(false)}
        />
      )}
    </ToolLayout>
  );
}

function Line({ k, v, id, strong }: { k: string; v: string; id: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'font-semibold text-ink' : 'text-ink2'}`} data-t={id}>
      <dt>{k}</dt>
      <dd className="m-0 tabular-nums">{v}</dd>
    </div>
  );
}

function StateSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={lab}>
      {label}
      <select className="h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-[14px] text-ink outline-none focus:border-accent-strong" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {GST_STATES.map(([c, n]) => (
          <option key={c} value={c}>
            {c} · {n}
          </option>
        ))}
      </select>
    </label>
  );
}

function SavedList(p: { kind: Kind; list: Doc[]; all: Doc[]; currency: string; current: Doc; onSaveCurrent: () => void; onOpen: (d: Doc) => void; onDuplicate: (d: Doc) => void; onDelete: (id: string) => void; onRestore: (d: Doc[]) => void; onClose: () => void }) {
  const [err, setErr] = useState('');
  const k = KINDS[p.kind];
  const isSaved = p.list.some((d) => d.id === p.current.id && JSON.stringify(d) === JSON.stringify(p.current));
  const csv = () => {
    const rows = [['Type', 'Number', 'Date', 'Client', 'Total', 'Paid', 'Balance', 'Status']];
    for (const d of p.all) {
      const t = totals(d, p.currency);
      rows.push([KINDS[d.kind].title, d.number, d.date, d.to.name, t.total.toFixed(2), t.paid.toFixed(2), t.balance.toFixed(2), d.stamp]);
    }
    downloadBlob(new Blob([rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')], { type: 'text/csv' }), 'sarva-documents.csv');
  };
  return (
    <Modal title={`Saved ${k.title.toLowerCase()}s`} onClose={p.onClose}>
      <div className="flex flex-col gap-3" data-saved>
        <div className="flex flex-wrap items-center gap-2">
          <SmallBtn label={isSaved ? 'This one is saved' : 'Save this one'} pressed={isSaved} onClick={p.onSaveCurrent} />
          <span className="text-[12px] text-muted">Kept in this browser only. Downloading also saves.</span>
        </div>
        {p.list.length ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-lg border border-line p-0">
            {p.list.map((d) => {
              const t = totals(d, p.currency);
              return (
                <li key={d.id} className="flex items-center gap-3 px-3 py-2" data-saved-doc={d.number}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium text-ink">
                      {d.number || '(no number)'} · {d.to.name || 'No client'}
                    </div>
                    <div className="text-[12px] text-muted">
                      {d.date} · {KINDS[d.kind].money ? fmtMoney(t.total, p.currency) : `${t.lines.length} lines`}
                      {d.stamp ? ` · ${d.stamp}` : ''}
                    </div>
                  </div>
                  <SmallBtn label="Open" onClick={() => p.onOpen(d)} />
                  <IconBtn label={`Make a copy of ${d.number}`} d={COPY} onClick={() => p.onDuplicate(d)} />
                  <IconBtn label={`Delete ${d.number}`} d={BIN} onClick={() => p.onDelete(d.id)} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="m-0 text-[13px] text-muted">Nothing saved yet.</p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <SmallBtn label="Back up everything" onClick={() => downloadBlob(new Blob([JSON.stringify({ sarva: 'business-documents', version: 1, docs: p.all }, null, 1)], { type: 'application/json' }), 'sarva-documents-backup.json')} />
          <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink">
            Restore a backup
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const j = JSON.parse(await f.text());
                  const docs = (Array.isArray(j) ? j : j.docs) as Doc[];
                  if (!Array.isArray(docs) || !docs.every((d) => d && typeof d.kind === 'string' && Array.isArray(d.items))) throw new Error();
                  p.onRestore(docs);
                  setErr(`${docs.length} restored`);
                } catch {
                  setErr('That file isn’t a Sarva backup.');
                }
              }}
            />
          </label>
          <SmallBtn label="List as CSV" onClick={csv} />
        </div>
        {err && <p className="m-0 text-[12.5px] text-ink2" role="status">{err}</p>}
      </div>
    </Modal>
  );
}
