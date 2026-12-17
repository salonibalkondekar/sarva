import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons, SelectField } from '../../ui/fields.tsx';
import CsvTool from '../../ui/data/CsvTool.tsx';
import { ColumnSelect } from '../../ui/data/columns.tsx';
import { sortFilter, type Op, type Rule, type SortKey } from '../../lib/data/ops.ts';

interface S {
  keys: SortKey[];
  rules: Rule[];
  any: boolean;
}
const OPS: { value: Op; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not-contains', label: 'does not contain' },
  { value: 'equals', label: 'is' },
  { value: 'not-equals', label: 'is not' },
  { value: 'starts', label: 'starts with' },
  { value: 'ends', label: 'ends with' },
  { value: 'gt', label: 'is more than' },
  { value: 'gte', label: 'is at least' },
  { value: 'lt', label: 'is less than' },
  { value: 'lte', label: 'is at most' },
  { value: 'empty', label: 'is empty' },
  { value: 'filled', label: 'is not empty' },
  { value: 'regex', label: 'matches pattern' },
];

export default function CsvSortFilter() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to sort and filter"
      suffix="sorted"
      wide
      initial={{ keys: [{ col: 0, desc: false }], rules: [], any: false }}
      transform={({ table, s, header }) => {
        const { table: t, kept } = sortFilter(table, s.keys, s.rules, s.any);
        const live = s.rules.filter((r) => r.op === 'empty' || r.op === 'filled' || r.value !== '').length;
        return { table: t, rowLabel: (r) => kept[r] + (header ? 2 : 1), note: `${live ? `${t.rows.length.toLocaleString()} of ${table.rows.length.toLocaleString()} rows match` : `${t.rows.length.toLocaleString()} rows`}${s.keys.length ? `, sorted by ${s.keys.map((k) => `${table.headers[k.col]} ${k.desc ? '(high to low)' : '(low to high)'}`).join(', then ')}` : ''}.`, empty: !t.rows.length };
      }}
      panel={({ s, set, table }) => (
        <>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Sort by</legend>
            {s.keys.map((k, i) => (
              <div key={i} className="flex items-end gap-1.5" data-sort={i}>
                <div className="min-w-0 flex-1"><ColumnSelect label={i ? 'Then by' : 'Column'} headers={table.headers} value={k.col} onChange={(col) => set({ keys: s.keys.map((x, j) => (j === i ? { ...x, col } : x)) })} /></div>
                <button type="button" className="btn btn-ghost h-[38px] w-[74px] flex-none px-2 text-xs" aria-label={`Order for ${table.headers[k.col]}`} onClick={() => set({ keys: s.keys.map((x, j) => (j === i ? { ...x, desc: !x.desc } : x)) })}>{k.desc ? 'Z → A' : 'A → Z'}</button>
                <button type="button" className="icon-quiet h-[38px] w-8 flex-none" aria-label="Remove this sort" onClick={() => set({ keys: s.keys.filter((_, j) => j !== i) })}><Icon d={icons.x} size={13} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost h-8 self-start px-2.5 text-xs" onClick={() => set({ keys: [...s.keys, { col: 0, desc: false }] })}><Icon d={icons.plus} size={13} />Add sort</button>
          </fieldset>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Only rows where</legend>
            {s.rules.map((r, i) => (
              <div key={i} className="flex flex-col gap-1.5 rounded-lg border border-line p-2" data-rule={i}>
                <div className="flex items-end gap-1.5">
                  <div className="min-w-0 flex-1"><ColumnSelect label="Column" headers={table.headers} value={r.col} onChange={(col) => set({ rules: s.rules.map((x, j) => (j === i ? { ...x, col } : x)) })} /></div>
                  <button type="button" className="icon-quiet h-[38px] w-8 flex-none" aria-label="Remove this filter" onClick={() => set({ rules: s.rules.filter((_, j) => j !== i) })}><Icon d={icons.x} size={13} /></button>
                </div>
                <SelectField label="Condition" value={r.op} onChange={(op) => set({ rules: s.rules.map((x, j) => (j === i ? { ...x, op } : x)) })} options={OPS} />
                {r.op !== 'empty' && r.op !== 'filled' && (
                  <input aria-label="Value" className="field" value={r.value} placeholder={r.op === 'regex' ? 'e.g. ^A.*' : 'Value'} onChange={(e) => set({ rules: s.rules.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                )}
              </div>
            ))}
            <button type="button" className="btn btn-ghost h-8 self-start px-2.5 text-xs" onClick={() => set({ rules: [...s.rules, { col: 0, op: 'contains', value: '' }] })}><Icon d={icons.plus} size={13} />Add filter</button>
            {s.rules.length > 1 && <Segmented label="Rows must match" name="any" value={s.any ? 'any' : 'all'} onChange={(v) => set({ any: v === 'any' })} options={[{ value: 'all', label: 'Every filter' }, { value: 'any', label: 'Any filter' }]} />}
          </fieldset>
        </>
      )}
    />
  );
}
