import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { parseCsv, delimiterName } from '../../lib/data/csv.ts';
import { SQL_START, SqlPanel, sqlName, toSql, type SqlS } from './common.tsx';

interface S extends SqlS {
  header: boolean;
}

const SAMPLE = 'id,name,email,plan,signed_up,active\n1,Asha Rao,asha@example.com,pro,2024-03-02,true\n2,Liam O\'Neil,liam@example.com,free,2024-03-05,false\n3,Mei Chen,mei@example.com,team,2024-04-11,true';

function read(text: string, header: boolean) {
  const p = parseCsv(text.replace(/^﻿/, ''));
  const rows = p.rows.filter((r) => r.some((c) => c.trim() !== ''));
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const headers = header && rows.length ? rows[0].map((h) => h.trim()) : Array.from({ length: width }, (_, i) => `column_${i + 1}`);
  while (headers.length < width) headers.push(`column_${headers.length + 1}`);
  return { headers, body: header ? rows.slice(1) : rows, p };
}

export default function CsvToSqlInsert() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:csv"
      inputLabel="CSV"
      resultLabel="SQL"
      placeholder="Paste CSV here, or drop a .csv or .tsv file…"
      initial={{ ...SQL_START, header: true }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const { headers, body, p } = read(t, s.header);
        if (!body.length) return { text: '', error: 'There are no data rows under the headings.' };
        const r = toSql(headers, body, s);
        return { text: r.text, info: `${r.info} · ${delimiterName(p.delimiter)}` };
      }}
      saveName={sqlName}
      saveType="application/sql"
      panel={({ s, set, deferred }) => (
        <>
          <Check label="First row is headings" checked={s.header} onChange={(header) => set({ header })} />
          <SqlPanel s={s} set={set} headers={s.conflict !== 'error' && deferred.trim() ? read(deferred.split('\n', 2)[0], s.header).headers : []} />
        </>
      )}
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
