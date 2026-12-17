// Writing SQL INSERT statements for five databases, with types worked out from the data.

export type Dialect = 'postgres' | 'mysql' | 'sqlite' | 'sqlserver' | 'oracle';
export const DIALECTS: { value: Dialect; label: string }[] = [
  { value: 'postgres', label: 'Postgres' },
  { value: 'mysql', label: 'MySQL' },
  { value: 'sqlite', label: 'SQLite' },
  { value: 'sqlserver', label: 'SQL Server' },
  { value: 'oracle', label: 'Oracle' },
];

export type Cell = string | number | boolean | null;
export type ColType = 'int' | 'bigint' | 'decimal' | 'bool' | 'date' | 'timestamp' | 'text' | 'json';

// Words every one of the five reserves, plus the ones people often use as column names.
const RESERVED = new Set(
  'add all alter and any as asc between by case check column constraint create cross current current_date current_time current_timestamp current_user database default delete desc distinct drop else end except exists false fetch for foreign from full grant group having in index inner insert intersect into is join key left like limit natural not null of offset on or order outer primary references right rollback row rows select session_user set some table then to top true union unique update user using values view when where with comment date level number size uid file mode access resource start'.split(' '),
);

export function quoteIdent(name: string, d: Dialect, always = false): string {
  const plain = /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !RESERVED.has(name.toLowerCase());
  if (plain && !always) return name;
  if (d === 'mysql') return '`' + name.replace(/`/g, '``') + '`';
  if (d === 'sqlserver') return '[' + name.replace(/]/g, ']]') + ']';
  return '"' + name.replace(/"/g, '""') + '"';
}

/** A table name may be schema.table; each part is quoted on its own. */
export function quoteTable(name: string, d: Dialect, always = false): string {
  const parts = name.trim().split('.').filter(Boolean);
  return (parts.length ? parts : ['my_table']).map((p) => quoteIdent(p, d, always)).join('.');
}

function str(s: string, d: Dialect): string {
  let t = s.replace(/'/g, "''");
  if (d === 'mysql') t = t.replace(/\\/g, '\\\\');
  // eslint-disable-next-line no-control-regex
  const wide = d === 'sqlserver' && /[^\x00-\x7f]/.test(s);
  return `${wide ? 'N' : ''}'${t}'`;
}

export function literal(v: Cell, type: ColType, d: Dialect): string {
  if (v === null) return 'NULL';
  if (type === 'bool') {
    const b = typeof v === 'boolean' ? v : /^(true|t|yes|y|1)$/i.test(String(v).trim());
    return d === 'postgres' || d === 'mysql' ? (b ? 'TRUE' : 'FALSE') : b ? '1' : '0';
  }
  if ((type === 'int' || type === 'bigint' || type === 'decimal') && (typeof v === 'number' || /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(String(v).trim()))) return String(v).trim();
  if (type === 'date' && d === 'oracle') return `DATE ${str(String(v), d)}`;
  if (type === 'timestamp' && (d === 'oracle' || d === 'mysql' || d === 'sqlserver')) {
    // 2024-01-31T10:20Z → 2024-01-31 10:20:00 (Oracle needs the seconds)
    let t = String(v).trim().replace('T', ' ').replace(/Z$/, '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += ' 00:00:00';
    else if (/ \d{2}:\d{2}$/.test(t)) t += ':00';
    return d === 'oracle' ? `TIMESTAMP ${str(t, d)}` : str(t, d);
  }
  return str(typeof v === 'object' ? JSON.stringify(v) : String(v), d);
}

const INT = /^-?(0|[1-9]\d*)$/;
const DEC = /^-?(0|[1-9]\d*)\.\d+$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const STAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const BOOL = /^(true|false)$/i;

/** The narrowest type that fits every non-empty value in the column. */
export function inferType(values: Cell[]): { type: ColType; maxLen: number; scale: number } {
  const vals = values.filter((v) => v !== null && v !== '');
  let maxLen = 0;
  let scale = 0;
  for (const v of vals) {
    maxLen = Math.max(maxLen, String(v).length);
    const m = /\.(\d+)$/.exec(String(v));
    if (m) scale = Math.max(scale, m[1].length);
  }
  if (!vals.length) return { type: 'text', maxLen, scale };
  const all = (f: (v: Cell) => boolean) => vals.every(f);
  if (all((v) => typeof v === 'boolean' || (typeof v === 'string' && BOOL.test(v)))) return { type: 'bool', maxLen, scale };
  if (all((v) => (typeof v === 'number' && Number.isInteger(v)) || (typeof v === 'string' && INT.test(v)))) {
    const big = vals.some((v) => Math.abs(Number(v)) > 2147483647);
    return { type: big ? 'bigint' : 'int', maxLen, scale };
  }
  if (all((v) => typeof v === 'number' || (typeof v === 'string' && (INT.test(v) || DEC.test(v))))) return { type: 'decimal', maxLen, scale };
  if (all((v) => typeof v === 'string' && DATE.test(v))) return { type: 'date', maxLen, scale };
  if (all((v) => typeof v === 'string' && (STAMP.test(v) || DATE.test(v)))) return { type: 'timestamp', maxLen, scale };
  if (all((v) => typeof v === 'string' && /^[[{]/.test(v.trim()) && isJson(v))) return { type: 'json', maxLen, scale };
  return { type: 'text', maxLen, scale };
}

function isJson(s: string) {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

export function sqlType(c: { type: ColType; maxLen: number; scale: number }, d: Dialect): string {
  const len = Math.max(1, c.maxLen);
  const varchar = len <= 255 ? Math.min(255, Math.max(50, 2 ** Math.ceil(Math.log2(len)) - 1 || 50)) : 0;
  switch (c.type) {
    case 'int':
      return d === 'oracle' ? 'NUMBER(10)' : d === 'sqlite' ? 'INTEGER' : 'INT';
    case 'bigint':
      return d === 'oracle' ? 'NUMBER(19)' : d === 'sqlite' ? 'INTEGER' : 'BIGINT';
    case 'decimal': {
      const sc = Math.min(Math.max(c.scale, 2), 10);
      return d === 'sqlite' ? 'REAL' : d === 'oracle' ? `NUMBER(18,${sc})` : `DECIMAL(18,${sc})`;
    }
    case 'bool':
      return d === 'postgres' ? 'BOOLEAN' : d === 'mysql' ? 'BOOLEAN' : d === 'sqlserver' ? 'BIT' : d === 'oracle' ? 'NUMBER(1)' : 'INTEGER';
    case 'date':
      return d === 'sqlite' ? 'TEXT' : 'DATE';
    case 'timestamp':
      return d === 'postgres' ? 'TIMESTAMP' : d === 'mysql' ? 'DATETIME' : d === 'sqlserver' ? 'DATETIME2' : d === 'oracle' ? 'TIMESTAMP' : 'TEXT';
    case 'json':
      return d === 'postgres' ? 'JSONB' : d === 'mysql' ? 'JSON' : d === 'sqlserver' ? 'NVARCHAR(MAX)' : d === 'oracle' ? 'CLOB' : 'TEXT';
    default:
      if (d === 'postgres' || d === 'sqlite') return 'TEXT';
      if (d === 'mysql') return varchar ? `VARCHAR(${varchar})` : 'TEXT';
      if (d === 'sqlserver') return varchar ? `NVARCHAR(${varchar})` : 'NVARCHAR(MAX)';
      return varchar ? `VARCHAR2(${varchar})` : 'CLOB';
  }
}

export type OnConflict = 'error' | 'skip' | 'update';

export interface InsertOpts {
  dialect: Dialect;
  table: string;
  /** Rows in one INSERT; 1 writes one statement per row. */
  batch: number;
  create: boolean;
  transaction: boolean;
  quoteAll: boolean;
  conflict: OnConflict;
  /** Column used to spot an existing row (for skip with a key, and update). */
  key: string;
  /** Empty text becomes NULL. */
  emptyNull: boolean;
  /** Override inferred types: column → type. */
  types?: Partial<Record<string, ColType>>;
}

export interface Insert {
  sql: string;
  types: { name: string; type: ColType; sql: string }[];
  statements: number;
  notes: string[];
}

/** Which conflict choices each database can express in plain INSERT. */
export function conflictSupport(d: Dialect): OnConflict[] {
  return d === 'sqlserver' || d === 'oracle' ? ['error'] : ['error', 'skip', 'update'];
}

export function buildInsert(headers: string[], rows: Cell[][], o: InsertOpts): Insert {
  const d = o.dialect;
  const notes: string[] = [];
  const cols = headers.map((h, i) => h.trim() || `column_${i + 1}`);
  const seen = new Map<string, number>();
  const names = cols.map((c) => {
    const n = (seen.get(c.toLowerCase()) ?? 0) + 1;
    seen.set(c.toLowerCase(), n);
    return n > 1 ? `${c}_${n}` : c;
  });
  if (names.some((n, i) => n !== cols[i])) notes.push('Repeated column names were numbered.');
  const data = rows.map((r) => names.map((_, i) => {
    const v = r[i] ?? null;
    return o.emptyNull && v === '' ? null : v;
  }));
  const info = names.map((n, i) => {
    const inf = inferType(data.map((r) => r[i]));
    const type = o.types?.[n] ?? inf.type;
    return { name: n, ...inf, type };
  });
  const table = quoteTable(o.table, d, o.quoteAll);
  const colList = names.map((n) => quoteIdent(n, d, o.quoteAll)).join(', ');
  const lit = (r: Cell[]) => r.map((v, i) => literal(v, info[i].type, d)).join(', ');
  const out: string[] = [];
  const conflict = conflictSupport(d).includes(o.conflict) ? o.conflict : 'error';
  if (conflict !== o.conflict) notes.push(`${DIALECTS.find((x) => x.value === d)?.label} has no short way to skip or update existing rows; use MERGE.`);
  const keyIdx = names.indexOf(o.key);
  const needKey = conflict === 'update' || (conflict === 'skip' && d !== 'mysql');
  const useKey = keyIdx >= 0;
  if (conflict === 'update' && !useKey) notes.push('Pick the key column to update existing rows.');

  if (o.transaction) out.push(d === 'sqlserver' ? 'BEGIN TRANSACTION;' : d === 'oracle' ? '' : d === 'mysql' ? 'START TRANSACTION;' : 'BEGIN;');
  if (o.create) {
    const defs = info.map((c) => `  ${quoteIdent(c.name, d, o.quoteAll)} ${sqlType(c, d)}${useKey && c.name === o.key && (needKey || conflict !== 'error') ? ' PRIMARY KEY' : ''}`);
    const ifNot = d === 'sqlserver' || d === 'oracle' ? '' : ' IF NOT EXISTS';
    out.push(`CREATE TABLE${ifNot} ${table} (\n${defs.join(',\n')}\n);`, '');
  }
  const verb = conflict === 'skip' && d === 'mysql' ? 'INSERT IGNORE INTO' : conflict === 'skip' && d === 'sqlite' && !useKey ? 'INSERT OR IGNORE INTO' : 'INSERT INTO';
  const tail = (() => {
    if (conflict === 'error') return '';
    const others = names.filter((n) => n !== o.key);
    if (d === 'mysql') return conflict === 'update' && useKey ? `\nON DUPLICATE KEY UPDATE ${others.map((n) => `${quoteIdent(n, d, o.quoteAll)} = VALUES(${quoteIdent(n, d, o.quoteAll)})`).join(', ')}` : '';
    if (conflict === 'skip') return useKey ? `\nON CONFLICT (${quoteIdent(o.key, d, o.quoteAll)}) DO NOTHING` : d === 'postgres' ? '\nON CONFLICT DO NOTHING' : '';
    if (!useKey) return '';
    const ex = d === 'postgres' ? 'EXCLUDED' : 'excluded';
    return `\nON CONFLICT (${quoteIdent(o.key, d, o.quoteAll)}) DO UPDATE SET ${others.map((n) => `${quoteIdent(n, d, o.quoteAll)} = ${ex}.${quoteIdent(n, d, o.quoteAll)}`).join(', ')}`;
  })();
  let size = Math.max(1, o.batch);
  if (d === 'sqlserver' && size > 1000) {
    size = 1000;
    notes.push('SQL Server takes at most 1000 rows per VALUES list, so rows are split into 1000s.');
  }
  let statements = 0;
  for (let i = 0; i < data.length; i += size) {
    const chunk = data.slice(i, i + size);
    statements++;
    if (d === 'oracle' && chunk.length > 1) {
      out.push(`INSERT ALL\n${chunk.map((r) => `  INTO ${table} (${colList}) VALUES (${lit(r)})`).join('\n')}\nSELECT 1 FROM DUAL;`);
    } else if (chunk.length === 1) {
      out.push(`${verb} ${table} (${colList}) VALUES (${lit(chunk[0])})${tail};`);
    } else {
      out.push(`${verb} ${table} (${colList}) VALUES\n${chunk.map((r) => `  (${lit(r)})`).join(',\n')}${tail};`);
    }
  }
  if (o.transaction) out.push('COMMIT;');
  return { sql: out.filter((l, i) => l !== '' || i > 0).join('\n') + '\n', types: info.map((c) => ({ name: c.name, type: c.type, sql: sqlType(c, d) })), statements, notes };
}

// ---- IN lists

export type InQuote = 'auto' | 'text' | 'number';

export interface InOpts {
  column: string;
  quote: InQuote;
  dedupe: boolean;
  /** Most values per IN (Oracle stops at 1000). 0 means no limit. */
  chunk: number;
  perLine: boolean;
  dialect: Dialect;
  not: boolean;
}

export function splitValues(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  const sep = /\n/.test(t) ? /\r?\n/ : /,/.test(t) ? /,/ : /\t/.test(t) ? /\t/ : /\s+/;
  return t
    .split(sep)
    .map((v) => v.trim().replace(/^(['"])(.*)\1$/, '$2'))
    .filter((v) => v !== '');
}

export function inClause(values: string[], o: InOpts): { sql: string; count: number; dropped: number; numeric: boolean } {
  let vals = values;
  const before = vals.length;
  if (o.dedupe) vals = [...new Set(vals)];
  const numeric = vals.length > 0 && vals.every((v) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v));
  const asNum = o.quote === 'number' || (o.quote === 'auto' && numeric);
  const lits = vals.map((v) => (asNum && /^-?\d+(\.\d+)?$/.test(v) ? v : str(v, o.dialect)));
  const col = o.column.trim() ? o.column.trim().split('.').map((p) => quoteIdent(p, o.dialect)).join('.') : '';
  const size = o.chunk > 0 ? o.chunk : lits.length || 1;
  const groups: string[][] = [];
  for (let i = 0; i < lits.length; i += size) groups.push(lits.slice(i, i + size));
  const join = (g: string[]) => (o.perLine ? `(\n  ${g.join(',\n  ')}\n)` : `(${g.join(', ')})`);
  const op = o.not ? 'NOT IN' : 'IN';
  let sql: string;
  if (!groups.length) sql = '';
  else if (!col) sql = groups.map(join).join(o.perLine ? '\n' : ' ');
  else if (groups.length === 1) sql = `${col} ${op} ${join(groups[0])}`;
  else sql = `(${groups.map((g) => `${col} ${op} ${join(g)}`).join(o.not ? '\n AND ' : '\n OR ')})`;
  return { sql, count: vals.length, dropped: before - vals.length, numeric };
}
