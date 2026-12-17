import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { Stats } from '../../ui/text/kit.tsx';
import { findNumbers, type NumOpts } from './extract.ts';

interface S extends Base, NumOpts {
  asValue: boolean;
}

const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 6 });

export default function ExtractNumbers() {
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, unique: false, decimal: 'dot', percent: true, negatives: true, integersOnly: false, asValue: false }}
      extract={(t, s) => findNumbers(t, s).map((n) => (s.asValue ? String(n.value) : n.raw))}
      noun={['number', 'numbers']}
      header="Number"
      saveBase="numbers"
      panel={({ s, set }) => (
        <>
          <Segmented label="Decimal mark" name="decimal" value={s.decimal} onChange={(decimal) => set({ decimal })} options={[{ value: 'dot', label: '1,234.5' }, { value: 'comma', label: '1.234,5' }]} />
          <Check label="Plain values" hint="1,234.50 → 1234.5, ready for a spreadsheet" checked={s.asValue} onChange={(asValue) => set({ asValue })} />
          <Check label="Include minus signs" checked={s.negatives} onChange={(negatives) => set({ negatives })} />
          <Check label="Include percentages" checked={s.percent} onChange={(percent) => set({ percent })} />
          <Check label="Whole numbers only" checked={s.integersOnly} onChange={(integersOnly) => set({ integersOnly })} />
        </>
      )}
      view={({ deferred, s }) => {
        const vals = deferred.trim() ? findNumbers(deferred, s).map((n) => n.value) : [];
        if (!vals.length) return null;
        const sum = vals.reduce((a, b) => a + b, 0);
        return (
          <div>
            <Stats
              items={[
                { label: 'Count', value: fmt(vals.length) },
                { label: 'Sum', value: fmt(sum) },
                { label: 'Average', value: fmt(sum / vals.length) },
                { label: 'Smallest', value: fmt(Math.min(...vals)) },
                { label: 'Largest', value: fmt(Math.max(...vals)) },
              ]}
            />
          </div>
        );
      }}
    />
  );
}
