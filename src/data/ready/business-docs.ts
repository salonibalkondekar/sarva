import type { ReadyInfo } from '../ready.ts';

const t = (description: string, icon: string): ReadyInfo => ({ impl: 'business-document', description, icon });
const doc = 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7';

const tools: Record<string, ReadyInfo> = {
  'invoice-generator': t('Invoices as real PDFs: your logo, any currency with its proper symbol, tax per line or on the total, discounts, a UPI QR code and the total in words. Saved on this device.', doc),
  'gst-invoice-generator': t('GST tax invoices: GSTIN checked as you type, CGST + SGST or IGST picked from the place of supply, HSN summary, round off, and original/duplicate copies.', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17l6-6'),
  'receipt-generator': t('Receipts for money received: who paid, how, and for what. A4 or an 80 mm till roll.', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3'),
  'quote-generator': t('Quotes and estimates with a valid-until date and a line for the client to accept. Turn one into an invoice later.', doc),
  'bill-generator': t('A quick bill for a shop or stall: items, quantities, total. Prints on A4 or an 80 mm till roll, with a UPI QR to pay.', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'),
  'proforma-invoice': t('Proforma invoices to send before the sale: same layout as an invoice, clearly marked as not a demand for payment.', doc),
  'credit-note': t('Credit notes for refunds and corrections, tied to the original invoice number with the reason.', 'M6 3h9l4 4v14H6zM14 3v5h5M9 14h7'),
  'purchase-order-generator': t('Purchase orders for suppliers: SKUs, quantities, prices, delivery date and address, signed off.', 'M3 5h2l2 11h11l2-8H6M9 20h.01M17 20h.01'),
  'packing-slip': t('Packing slips that list what’s in the box without prices: ordered against shipped, and what’s still to follow.', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'),
  'expense-report': t('Expense reports: dated expenses by category, advance taken off, the amount to reimburse, and lines to sign.', 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'),
  'timesheet-to-invoice': t('Turn hours into an invoice: type 2:30 or 2.5, round up to 6, 15 or 30 minutes, and bill at your rate.', 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'),
};

export default tools;
