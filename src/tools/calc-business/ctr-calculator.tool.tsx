import { AdMaths } from './ad-maths.tsx';
import { num, pct } from './common.tsx';

type K = 'ctr' | 'clicks' | 'impressions';
export default function CtrCalculator() {
  return (
    <AdMaths<K>
      id="ctr"
      fields={[{ key: 'ctr', label: 'CTR', unit: '%' }, { key: 'clicks', label: 'Clicks', integer: true }, { key: 'impressions', label: 'Impressions', integer: true }]}
      initial={{ find: 'ctr', ctr: 2, clicks: 840, impressions: 56000 }}
      solve={(f, v) => (f === 'ctr' ? (v.clicks / v.impressions) * 100 : f === 'clicks' ? (v.impressions * v.ctr) / 100 : (v.clicks / v.ctr) * 100)}
      show={(k, x) => (k === 'ctr' ? pct(x / 100) : num(Math.round(x)))}
      answerLabel={(f) => (f === 'ctr' ? 'Click-through rate' : f === 'clicks' ? 'Clicks you’d get' : 'Impressions needed')}
      extra={(v) => [['One click in every', `${num(v.impressions / v.clicks, 1)} impressions`, 'every']]}
    />
  );
}
