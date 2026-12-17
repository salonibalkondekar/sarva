import { AdMaths } from './ad-maths.tsx';
import { num } from './common.tsx';


type K = 'cpm' | 'cost' | 'impressions';
export default function CpmCalculator() {
  return (
    <AdMaths<K>
      id="cpm"
      fields={[{ key: 'cpm', label: 'CPM', money: true }, { key: 'cost', label: 'Total cost', money: true }, { key: 'impressions', label: 'Impressions', integer: true }]}
      initial={{ find: 'cpm', cpm: 120, cost: 25000, impressions: 200000 }}
      solve={(f, v) => (f === 'cpm' ? (v.cost / v.impressions) * 1000 : f === 'cost' ? (v.cpm * v.impressions) / 1000 : (v.cost / v.cpm) * 1000)}
      show={(k, x, m) => (k === 'impressions' ? num(Math.round(x)) : m(x, 2))}
      answerLabel={(f) => (f === 'cpm' ? 'Cost per 1,000 impressions' : f === 'cost' ? 'Budget needed' : 'Impressions you’d get')}
      extra={(v, m) => [['Cost per impression', m(v.cost / v.impressions, 4), 'each']]}
    />
  );
}
