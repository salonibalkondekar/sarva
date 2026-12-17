// Sample documents for screenshots and tests.
let n = 0;
const item = (o) => ({ id: `i${++n}`, desc: '', detail: '', qty: 1, unit: '', price: null, disc: 0, tax: 0, hsn: '', sku: '', date: '', category: '', hours: '', shipped: null, ...o });
const party = (o) => ({ name: '', address: '', email: '', phone: '', taxId: '', state: '', ...o });
export function sample(kind, over = {}) {
  return {
    id: `d-${kind}`, kind, number: 'INV-0042', date: '2026-12-15', date2: '2026-12-30',
    from: party({ name: 'Kavya Design Studio', address: '4th floor, Lotus Court\nBandra West, Mumbai 400050', email: 'hello@kavyadesign.in', phone: '+91 98200 12345', taxId: '27AAPFU0939F1ZV', state: '27' }),
    to: party({ name: 'Nilgiri Foods Pvt Ltd', address: '12 MG Road\nBengaluru 560001', email: 'accounts@nilgiri.example', taxId: '29AAGCB7383J1Z4', state: '29' }),
    shipTo: party({}), useShipTo: false,
    items: [
      item({ desc: 'Brand identity design', detail: 'Logo, colours, type and a 12-page brand book', qty: 1, price: 85000, tax: 18, hsn: '998391' }),
      item({ desc: 'Website design (5 pages)', qty: 5, unit: 'pages', price: 12000, disc: 10, tax: 18, hsn: '998314' }),
      item({ desc: 'Printed business cards', qty: 500, unit: 'pcs', price: 4.5, tax: 12, hsn: '4911' }),
    ],
    taxMode: 'overall', taxes: [{ name: 'GST', rate: 18 }], inclusive: false, discKind: 'pct', discount: 0, shipping: 0, paid: 0, roundOff: false, advance: 0,
    fields: [], taxLabel: 'GSTIN', notes: 'Thank you for working with us.', terms: 'Payment due within 15 days. Late payments attract 1.5% a month.',
    upi: 'kavyadesign@okhdfc', bank: 'Kavya Design Studio\nA/c 50200012345678 · HDFC Bank\nIFSC HDFC0000123', payLink: '', method: 'UPI', ref: '', refDate: '', reason: '', pos: '29', reverse: false,
    logo: '', signature: '', signName: 'Kavya Iyer', stamp: '', copies: 1, roundTo: 0, ...over,
  };
}
