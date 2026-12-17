import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { DIALECTS, inClause, splitValues, type Dialect, type InQuote } from '../../lib/dev/sql.ts';

interface S {
  column: string;
  quote: InQuote;
  dedupe: boolean;
  chunk: '0' | '1000';
  perLine: boolean;
  dialect: Dialect;
  not: boolean;
}

const fieldCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent-strong';

export default function SqlInClauseGenerator() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:sql-in"
      inputLabel="Values"
      resultLabel="IN clause"
      placeholder={'One value per line, or separated by commas:\n\n1042\n1043\nanna@example.com'}
      initial={{ column: 'id', quote: 'auto', dedupe: true, chunk: '1000', perLine: false, dialect: 'postgres', not: false }}
      output={(t, s) => {
        const vals = splitValues(t);
        if (!vals.length) return '';
        const r = inClause(vals, { ...s, chunk: Number(s.chunk) });
        const parts = [`${r.count.toLocaleString()} value${r.count === 1 ? '' : 's'}`];
        if (r.dropped) parts.push(`${r.dropped} repeat${r.dropped === 1 ? '' : 's'} dropped`);
        if (s.chunk === '1000' && r.count > 1000) parts.push(`${Math.ceil(r.count / 1000)} lists`);
        return { text: r.sql, info: parts.join(' · ') };
      }}
      saveName="in-clause.sql"
      panel={({ s, set }) => (
        <>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Column
            <input className={fieldCls} value={s.column} spellCheck={false} autoComplete="off" placeholder="Leave empty for just the list" onChange={(e) => set({ column: e.target.value })} />
          </label>
          <Segmented label="Values are" name="in-quote" value={s.quote} onChange={(quote) => set({ quote })} options={[{ value: 'auto', label: 'Auto' }, { value: 'text', label: 'Text' }, { value: 'number', label: 'Numbers' }]} />
          <Segmented label="Database" name="in-dialect" columns={3} value={s.dialect} onChange={(dialect) => set({ dialect })} options={DIALECTS} />
          <Segmented label="Most per list" name="in-chunk" value={s.chunk} onChange={(chunk) => set({ chunk })} options={[{ value: '1000', label: '1000' }, { value: '0', label: 'No limit' }]} />
          <Check label="NOT IN" checked={s.not} onChange={(not) => set({ not })} />
          <Check label="Drop repeats" checked={s.dedupe} onChange={(dedupe) => set({ dedupe })} />
          <Check label="One value per line" checked={s.perLine} onChange={(perLine) => set({ perLine })} />
        </>
      )}
    />
  );
}
