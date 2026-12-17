import type { ToolProps } from '../ToolHost.tsx';
import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { PickGrid } from '../../ui/calc/kit.tsx';
import { minifySql } from '../../lib/dev/format.ts';

type Dialect = 'sql' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlite' | 'transactsql' | 'plsql' | 'bigquery' | 'snowflake' | 'duckdb' | 'redshift' | 'clickhouse';
interface S {
  dialect: Dialect;
  keywords: 'upper' | 'lower' | 'preserve';
  indent: '2' | '4' | 'tab';
  layout: 'standard' | 'tabularLeft' | 'tabularRight';
  andOr: 'before' | 'after';
  dense: boolean;
  hints: boolean;
}

let lib: Promise<typeof import('sql-formatter')> | null = null;

/** SQL Formatter and SQL Minifier. */
export default function SqlTool({ slug }: ToolProps) {
  const minify = slug === 'sql-minifier';
  return (
    <TextTool<S>
      mono
      storageKey="sarva:sql"
      inputLabel="SQL"
      resultLabel={minify ? 'Minified' : 'Formatted'}
      placeholder="Paste SQL, or drop a .sql file…"
      initial={{ dialect: 'sql', keywords: 'upper', indent: '2', layout: 'standard', andOr: 'before', dense: false, hints: true }}
      saveName={minify ? 'query.min.sql' : 'query.sql'}
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        if (minify) {
          const out = minifySql(t, s.hints);
          return { text: out, info: `${t.length.toLocaleString()} → ${out.length.toLocaleString()} characters` };
        }
        lib ??= import('sql-formatter');
        const { format } = await lib;
        try {
          const out = format(t, {
            language: s.dialect,
            keywordCase: s.keywords,
            dataTypeCase: s.keywords,
            functionCase: s.keywords,
            tabWidth: s.indent === '4' ? 4 : 2,
            useTabs: s.indent === 'tab',
            indentStyle: s.layout,
            logicalOperatorNewline: s.andOr,
            denseOperators: s.dense,
            linesBetweenQueries: 1,
          });
          const n = (out.match(/;\s*(\n|$)/g) ?? []).length || 1;
          return { text: `${out}\n`, info: `${n} statement${n === 1 ? '' : 's'}` };
        } catch (e) {
          const m = (e as Error).message.split('\n')[0];
          return { text: '', error: m.replace(/^Parse error:\s*/i, '').replace(/^./, (c) => c.toUpperCase()) };
        }
      }}
      panel={({ s, set }) =>
        minify ? (
          <Check label="Keep /*! and /*+ hints" hint="MySQL version comments and optimizer hints do something" checked={s.hints} onChange={(hints) => set({ hints })} />
        ) : (
          <>
            <PickGrid
              label="Dialect"
              columns={2}
              value={s.dialect}
              onChange={(dialect) => set({ dialect })}
              options={[
                { value: 'sql', label: 'Standard' },
                { value: 'postgresql', label: 'PostgreSQL' },
                { value: 'mysql', label: 'MySQL' },
                { value: 'mariadb', label: 'MariaDB' },
                { value: 'sqlite', label: 'SQLite' },
                { value: 'transactsql', label: 'SQL Server' },
                { value: 'plsql', label: 'Oracle' },
                { value: 'bigquery', label: 'BigQuery' },
                { value: 'snowflake', label: 'Snowflake' },
                { value: 'duckdb', label: 'DuckDB' },
                { value: 'redshift', label: 'Redshift' },
                { value: 'clickhouse', label: 'ClickHouse' },
              ]}
            />
            <Segmented label="Keywords" name="sql-kw" value={s.keywords} onChange={(keywords) => set({ keywords })} options={[{ value: 'upper', label: 'UPPER' }, { value: 'lower', label: 'lower' }, { value: 'preserve', label: 'As written' }]} />
            <Segmented label="Indent" name="sql-indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }]} />
            <Segmented label="Layout" name="sql-layout" value={s.layout} onChange={(layout) => set({ layout })} options={[{ value: 'standard', label: 'Standard' }, { value: 'tabularLeft', label: 'Aligned' }, { value: 'tabularRight', label: 'Right' }]} />
            <Segmented label="AND / OR" name="sql-andor" value={s.andOr} onChange={(andOr) => set({ andOr })} options={[{ value: 'before', label: 'Start of line' }, { value: 'after', label: 'End of line' }]} />
            <Check label="No spaces round = + -" checked={s.dense} onChange={(dense) => set({ dense })} />
          </>
        )
      }
    />
  );
}
