import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { readJson } from '../../lib/data/readJson.ts';
import { jsonToTables, type Nested } from '../../lib/data/json.ts';
import { SQL_START, SqlPanel, sqlName, toSql, type SqlS } from './common.tsx';

interface S extends SqlS {
  nested: Nested;
}

const SAMPLE = JSON.stringify(
  [
    { id: 1, name: 'Asha Rao', email: 'asha@example.com', active: true, address: { city: 'Pune', zip: '411001' }, tags: ['pro'] },
    { id: 2, name: "Liam O'Neil", email: 'liam@example.com', active: false, address: { city: 'Cork', zip: 'T12' }, tags: [] },
  ],
  null,
  2,
);

function read(text: string, nested: Nested) {
  const j = readJson(text);
  if (!j.ok) return { error: `Line ${j.line}, column ${j.col}: ${j.message}` };
  const tables = jsonToTables(j.data, nested);
  return { table: tables[0], more: tables.length - 1 };
}

export default function JsonToSqlInsert() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:json"
      inputLabel="JSON"
      resultLabel="SQL"
      placeholder="Paste a JSON list of records, or drop a .json or .jsonl file…"
      initial={{ ...SQL_START, nested: 'json' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = read(t, s.nested);
        if (!r.table) return { text: '', error: r.error };
        if (!r.table.rows.length) return { text: '', error: 'The list is empty.' };
        const out = toSql(r.table.headers, r.table.rows, { ...s, table: s.table === SQL_START.table && r.table.name !== 'Data' ? r.table.name : s.table });
        return { text: out.text, info: out.info + (r.more ? ` · used “${r.table.name}”, ${r.more} more list${r.more > 1 ? 's' : ''} left out` : '') };
      }}
      saveName={sqlName}
      saveType="application/sql"
      panel={({ s, set, deferred }) => {
        const headers = s.conflict !== 'error' && deferred.trim() ? (read(deferred, s.nested).table?.headers ?? []) : [];
        return (
          <>
            <Segmented label="Nested objects" name="sql-nested" value={s.nested} onChange={(nested) => set({ nested })} options={[{ value: 'json', label: 'Keep as JSON' }, { value: 'flatten', label: 'Flatten' }]} />
            <SqlPanel s={s} set={set} headers={headers} />
          </>
        );
      }}
      top={({ text, setText }) =>
        !text.trim() ? (
          <button type="button" className="self-start text-[13px] text-ink2 underline hover:text-ink" onClick={() => setText(SAMPLE)}>
            Use an example
          </button>
        ) : null
      }
    />
  );
}
