import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, useSaved } from '../../ui/calc/kit.tsx';
import type { Currency } from '../../lib/calc/format.ts';
import { ok, useMoney } from './common.tsx';

export interface Field {
  key: string;
  label: string;
  money?: boolean;
  unit?: string;
  integer?: boolean;
}

/** Three linked numbers where any one follows from the other two. */
export function AdMaths<K extends string>(p: {
  id: string;
  fields: [Field & { key: K }, Field & { key: K }, Field & { key: K }];
  initial: Record<K, number> & { find: K };
  solve: (find: K, v: Record<K, number>) => number;
  show: (key: K, v: number, m: (x: number, places?: number) => string) => string;
  answerLabel: (find: K) => string;
  extra?: (v: Record<K, number>, m: (x: number, places?: number) => string, cur: Currency) => [string, string, string][];
}) {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<Record<K, number> & { find: K }>(p.id, p.initial);
  const v = { ...s } as Record<K, number>;
  const ans = p.solve(s.find, v);
  v[s.find] = ans;
  const good = ok(ans) && ans >= 0;
  const text = good ? p.show(s.find, ans, m) : '';
  const extra = good && p.extra ? p.extra(v, m, cur) : [];
  return (
    <CalcLayout onReset={reset} copy={() => text} panel={<CurrencyPick value={cur} onChange={setCur} />}>
      <Segmented label="Work out" hideLabel name={`${p.id}-find`} value={s.find} onChange={(find) => set({ find } as Partial<Record<K, number> & { find: K }>)} options={p.fields.map((f) => ({ value: f.key, label: f.label }))} />
      <Inputs cols={2}>
        {p.fields
          .filter((f) => f.key !== s.find)
          .map((f) => (
            <NumInput key={f.key} label={f.label} money={f.money ? cur : undefined} unit={f.unit} integer={f.integer} value={s[f.key]} onChange={(x) => set({ [f.key]: x } as Partial<Record<K, number> & { find: K }>)} min={0} />
          ))}
      </Inputs>
      {good && <Answer label={p.answerLabel(s.find)} value={text} copy={text} />}
      {extra.length > 0 && <Rows rows={extra} />}
    </CalcLayout>
  );
}
