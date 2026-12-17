import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const pctI = 'M19 5L5 19M7 7h.01M17 17h.01';
const chart = 'M4 20V10M10 20V4M16 20v-7M22 20H2';
const ad = 'M3 11l18-7v16L3 13zM7 13v5h3';

const tools: Record<string, ReadyInfo> = {
  'profit-margin-calculator': t('profit-margin-calculator', 'Margin and profit from cost and price, the price you need for a target margin, or the most you can pay. Shows markup alongside.', pctI),
  'markup-calculator': t('markup-calculator', 'Selling price from cost and markup, or the markup and cost from a price. With the margin each markup gives you.', pctI),
  'break-even-calculator': t('break-even-calculator', 'Units and sales needed to cover your fixed costs, how many more for the profit you want, and your margin of safety.', chart),
  'revenue-calculator': t('revenue-calculator', 'Revenue from units and price after discounts and refunds, or a month-by-month projection with growth. CSV export.', chart),
  'commission-calculator': t('commission-calculator', 'Sales commission at one rate or in slabs (3% to 2 lakh, then 5%…), with base pay added.', 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'),
  'salary-calculator': t('salary-calculator', 'Hourly, daily, weekly, monthly and yearly pay from any one of them, for your hours and paid weeks.', 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'),
  'freelance-rate-calculator': t('freelance-rate-calculator', 'The hourly and day rate you need for the take-home pay you want, after tax, costs, time off and unbillable hours.', 'M4 7h16v13H4zM9 7V4h6v3M4 12h16'),
  'roi-calculator': t('roi-calculator', 'Return on investment, money multiple and yearly return (CAGR) from what you put in and got back.', chart),
  'roas-calculator': t('roas-calculator', 'Return on ad spend, the break-even ROAS for your margin, and profit after the ads.', ad),
  'conversion-rate-calculator': t('conversion-rate-calculator', 'Conversion rate, value per visitor, conversions needed for a target, and an A/B comparison that says if the difference is real.', 'M3 4h18l-7 8v6l-4 2v-8z'),
  'ctr-calculator': t('ctr-calculator', 'Click-through rate from clicks and impressions, or either of those from the other two.', 'M9 9l11 4-5 2-2 5zM4 4l2 2M10 3v2M3 10h2'),
  'cpm-calculator': t('cpm-calculator', 'Cost per thousand impressions, the budget for a reach, or the reach for a budget.', ad),
  'cpc-calculator': t('cpc-calculator', 'Cost per click, the budget for a number of clicks, or clicks for a budget.', ad),
};

export default tools;
