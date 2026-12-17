import { AdMaths } from './ad-maths.tsx';
import { num } from './common.tsx';

type K = 'cpc' | 'cost' | 'clicks';
export default function CpcCalculator() {
  return (
    <AdMaths<K>
      id="cpc"
      fields={[{ key: 'cpc', label: 'CPC', money: true }, { key: 'cost', label: 'Total cost', money: true }, { key: 'clicks', label: 'Clicks', integer: true }]}
      initial={{ find: 'cpc', cpc: 12, cost: 25000, clicks: 1850 }}
      solve={(f, v) => (f === 'cpc' ? v.cost / v.clicks : f === 'cost' ? v.cpc * v.clicks : v.cost / v.cpc)}
      show={(k, x, m) => (k === 'clicks' ? num(Math.floor(x + 1e-9)) : m(x, 2))}
      answerLabel={(f) => (f === 'cpc' ? 'Cost per click' : f === 'cost' ? 'Budget needed' : 'Clicks you’d get')}
      extra={(v) => [['Clicks per 1,000 spent', num((v.clicks / v.cost) * 1000, 1), 'per']]}
    />
  );
}
