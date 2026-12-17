import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, SelectField } from '../../ui/fields.tsx';
import { parseJson, toValue } from '../../lib/data/jsonparse.ts';
import { jsonToTables, type Nested, type Table } from '../../lib/data/json.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { JSON_KEY, JSON_PLACEHOLDER, where } from './shared.tsx';

interface S {
  nested: Nested;
  delimiter: ',' | ';' | '\t';
  header: boolean;
  bom: boolean;
  table: string;
}

const cache = new Map<string, { tables: Table[] } | { error: string }>();
function tablesOf(text: string, nested: Nested) {
  const k = `${nested}\u0000${text}`;
  let r = cache.get(k);
  if (!r) {
    const p = parseJson(text);
    const bad = p.issues.find((i) => i.severity === 'error' && !i.fix);
    r = p.node ? { tables: jsonToTables(toValue(p.node), nested) } : { error: bad ? `${where(bad)}: ${bad.text}` : 'This is not JSON.' };
    cache.clear();
    cache.set(k, r);
  }
  return r;
}

export default function JsonToCsv() {
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel="CSV"
      placeholder={JSON_PLACEHOLDER}
      initial={{ nested: 'flatten', delimiter: ',', header: true, bom: false, table: '' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = tablesOf(t, s.nested);
        if ('error' in r) return { text: '', error: r.error };
        const tb = r.tables.find((x) => x.name === s.table) ?? r.tables[0];
        const rows = tb.rows.map((row) => row.map((v) => (v === null ? '' : String(v))));
        const out = toCsv(s.header ? [tb.headers, ...rows] : rows, { delimiter: s.delimiter, bom: s.bom });
        return { text: out, info: `${rows.length.toLocaleString()} rows × ${tb.headers.length} columns${r.tables.length > 1 ? ` · table “${tb.name}” of ${r.tables.length}` : ''}` };
      }}
      saveName={(s) => (s.delimiter === '\t' ? 'data.tsv' : 'data.csv')}
      saveType="text/csv"
      panel={({ s, set, deferred }) => {
        const r = deferred.trim() ? tablesOf(deferred, s.nested) : null;
        const names = r && 'tables' in r ? r.tables.map((x) => x.name) : [];
        return (
          <>
            {names.length > 1 && <SelectField label="Table" value={names.includes(s.table) ? s.table : names[0]} onChange={(table) => set({ table })} options={names.map((n) => ({ value: n, label: n }))} />}
            <Segmented label="Nested data" name="nested" value={s.nested} onChange={(nested) => set({ nested })} options={[{ value: 'flatten', label: 'Own columns' }, { value: 'json', label: 'JSON text' }]} />
            <Segmented label="Separator" name="delimiter" columns={3} value={s.delimiter} onChange={(delimiter) => set({ delimiter })} options={[{ value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }]} />
            <Check label="Heading row" checked={s.header} onChange={(header) => set({ header })} />
            <Check label="Byte-order mark" hint="Helps Excel read accents correctly" checked={s.bom} onChange={(bom) => set({ bom })} />
          </>
        );
      }}
    />
  );
}
