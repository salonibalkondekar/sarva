import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { buildInsert, conflictSupport, DIALECTS, type Cell, type Dialect, type OnConflict } from '../../lib/dev/sql.ts';

export interface SqlS {
  dialect: Dialect;
  table: string;
  batch: '1' | '100' | '1000' | 'all';
  create: boolean;
  transaction: boolean;
  quoteAll: boolean;
  conflict: OnConflict;
  key: string;
  emptyNull: boolean;
}

export const SQL_START: SqlS = { dialect: 'postgres', table: 'my_table', batch: '100', create: true, transaction: false, quoteAll: false, conflict: 'error', key: '', emptyNull: true };

export function toSql(headers: string[], rows: Cell[][], s: SqlS) {
  const key = headers.includes(s.key) ? s.key : (headers[0] ?? '');
  const r = buildInsert(headers, rows, { ...s, key, batch: s.batch === 'all' ? Math.max(1, rows.length) : Number(s.batch) });
  const info = [`${rows.length.toLocaleString()} rows`, `${r.statements.toLocaleString()} INSERT${r.statements === 1 ? '' : 's'}`, ...r.notes].join(' · ');
  return { text: r.sql, info, types: r.types };
}

const fieldCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent-strong';

/** The options every “to SQL” tool shares. Headers let the user pick the key column. */
export function SqlPanel({ s, set, headers }: { s: SqlS; set: (p: Partial<SqlS>) => void; headers: string[] }) {
  const can = conflictSupport(s.dialect);
  return (
    <>
      <Segmented label="Database" name="sql-dialect" columns={3} value={s.dialect} onChange={(dialect) => set({ dialect })} options={DIALECTS} />
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Table name
        <input className={fieldCls} value={s.table} spellCheck={false} autoComplete="off" placeholder="schema.table" onChange={(e) => set({ table: e.target.value })} />
      </label>
      <Segmented label="Rows per INSERT" name="sql-batch" value={s.batch} onChange={(batch) => set({ batch })} options={[{ value: '1', label: '1' }, { value: '100', label: '100' }, { value: '1000', label: '1000' }, { value: 'all', label: 'All' }]} />
      {can.length > 1 && <Segmented label="If the row exists" name="sql-conflict" value={s.conflict} onChange={(conflict) => set({ conflict })} options={[{ value: 'error', label: 'Fail' }, { value: 'skip', label: 'Skip' }, { value: 'update', label: 'Update' }]} />}
      {can.length > 1 && s.conflict !== 'error' && headers.length > 0 && <PickGrid label="Key column" value={headers.includes(s.key) ? s.key : headers[0]} onChange={(key) => set({ key })} options={headers.slice(0, 24).map((h) => ({ value: h, label: h }))} columns={2} />}
      <Check label="Add CREATE TABLE" checked={s.create} onChange={(create) => set({ create })} />
      <Check label="Wrap in a transaction" checked={s.transaction} onChange={(transaction) => set({ transaction })} />
      <Check label="Empty cells as NULL" checked={s.emptyNull} onChange={(emptyNull) => set({ emptyNull })} />
      <Check label="Quote every name" checked={s.quoteAll} onChange={(quoteAll) => set({ quoteAll })} />
    </>
  );
}

export const sqlName = (s: SqlS) => `${(s.table.split('.').pop() || 'data').replace(/[^\w-]+/g, '_')}.sql`;
