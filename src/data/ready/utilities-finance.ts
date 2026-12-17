import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const coins = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.5 9a2.5 2 0 0 0-5 0c0 3 5 1.5 5 4.5a2.5 2 0 0 1-5 0M12 6v1.5M12 16.5V18';
const growth = 'M3 17l6-6 4 4 8-8M15 7h6v6';
const home = 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6';

const tools: Record<string, ReadyInfo> = {
  'compound-interest': t('compound-interest', 'See money grow with interest on interest: yearly to daily compounding, monthly top-ups that can rise each year, and a year-by-year chart.', growth),
  'simple-interest': t('simple-interest', 'Interest on a fixed amount over years, months or days (365 or 360-day year), with the compound-interest difference shown.', coins),
  'cagr-calculator': t('cagr-calculator', 'Compound annual growth rate between two values, or the end value for a rate, with the steady path year by year.', growth),
  'loan-calculator': t('loan-calculator', 'Monthly payment, total interest and payoff date for any loan, with a full schedule you can save. See what paying extra saves.', coins),
  'emi-calculator': t('loan-calculator', 'EMI for home, car or personal loans with total interest, payoff month and a monthly or yearly schedule. Type 25L or 1.2cr.', coins),
  'mortgage-calculator': t('loan-calculator', 'Monthly mortgage payment from home price and down payment, with property tax, insurance and HOA, plus the effect of overpaying.', home),
  'sip-calculator': t('sip-calculator', 'What a monthly SIP or a one-time investment could grow to, with yearly step-up and a chart of invested vs returns.', growth),
  'inflation-calculator': t('inflation-calculator', 'What something will cost in future years, or what a future sum is worth in today’s money.', 'M4 20V10M10 20V4M16 20v-8M22 20H2'),
  'savings-goal-calculator': t('savings-goal-calculator', 'How much to save each month to reach a goal by a date, counting what you have and the return it earns.', 'M12 2a10 10 0 1 0 10 10M12 6a6 6 0 1 0 6 6M12 10a2 2 0 1 0 2 2M12 12l9-9'),
  'rule-of-72': t('rule-of-72', 'How long money takes to double at a rate (or the rate to double in a time), next to the exact answer.', 'M7 17L17 7M8 7h.01M16 17h.01'),
  'discount-calculator': t('discount-calculator', 'Sale price and savings from % or amount off, an extra coupon on top, and tax after, with the true total discount.', 'M20 12l-8 8-9-9V3h8zM7.5 7.5h.01'),
  'tip-calculator': t('tip-calculator', 'Tip, total and each person’s share, with round-up options and a quick table of other tip amounts.', 'M4 4h16v16H4zM8 9h8M8 13h5'),
  'split-bill-calculator': t('split-bill-calculator', 'Split a bill equally or by what each person had, with tax and service shared fairly and shares rounded up if you like.', 'M3 6h18M3 12h18M3 18h18M12 3v18'),
  'unit-price-comparison': t('unit-price-comparison', 'Which pack is cheaper per 100 g, litre or piece. Type sizes like 2 x 450 g and see the best value at a glance.', 'M4 20V8l8-5 8 5v12M9 20v-6h6v6'),
  'gst-vat-calculator': t('gst-vat-calculator', 'Add or remove GST, VAT or sales tax. India GST shows CGST and SGST or IGST as they appear on an invoice.', 'M9 14l6-6M9.5 8.5h.01M14.5 13.5h.01M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z'),
};

export default tools;
