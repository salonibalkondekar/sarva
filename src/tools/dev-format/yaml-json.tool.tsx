import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { BigNum, fromValue, parseJson, printJson, toValue } from '../../lib/data/jsonparse.ts';
import { yamlDocs, yamlError } from './yaml-common.ts';

interface S {
  dir: 'auto' | 'y2j' | 'j2y';
  indent: '2' | '4';
  many: 'list' | 'lines';
}

/** bigint from YAML → exact JSON numbers; BigNum from JSON → bigint for YAML. */
const fromYaml = (v: unknown): unknown => (typeof v === 'bigint' ? new BigNum(v.toString()) : Array.isArray(v) ? v.map(fromYaml) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, fromYaml(x)])) : v instanceof Date ? v.toISOString() : v);
const toYaml = (v: unknown): unknown => (v instanceof BigNum ? (/^-?\d+$/.test(v.raw) ? BigInt(v.raw) : Number(v.raw)) : Array.isArray(v) ? v.map(toYaml) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, toYaml(x)])) : v);

export default function YamlJson() {
  return (
    <TextTool<S>
      mono
      inputLabel="YAML or JSON"
      placeholder="Paste YAML to get JSON, or JSON to get YAML…"
      initial={{ dir: 'auto', indent: '2', many: 'list' }}
      saveName={(s) => (s.dir === 'j2y' ? 'data.yaml' : 'data.json')}
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        const j = parseJson(t);
        const isJson = s.dir === 'j2y' || (s.dir === 'auto' && /^\s*[[{]/.test(t) && !!j.node && !j.issues.some((i) => i.severity === 'error' && !i.fix));
        const indent = Number(s.indent);
        if (isJson) {
          if (!j.node || j.issues.some((i) => i.severity === 'error' && !i.fix)) {
            const e = j.issues.find((i) => i.severity === 'error');
            return { text: '', error: e ? `Line ${e.line}, column ${e.col}: ${e.text}` : 'This is not JSON.' };
          }
          const Y = await import('yaml');
          const vals = j.lines && j.node.t === 'arr' ? j.node.e.map((n) => toValue(n, true)) : [toValue(j.node, true)];
          // YAML 1.1 rules for quoting, so yes, no, on and dates stay text for older readers too.
          const out = vals.map((v) => new Y.Document(toYaml(v), { version: '1.1' }).toString({ indent, lineWidth: 0 })).join('---\n');
          return { text: out, info: 'JSON → YAML' };
        }
        const docs = await yamlDocs(t);
        const bad = docs.find((d) => d.errors.length);
        if (bad) return { text: '', error: yamlError(bad.errors[0]) };
        const vals = docs.map((d) => fromYaml(d.toJS({ maxAliasCount: 10000 })));
        const out = vals.length > 1 && s.many === 'lines' ? vals.map((v) => printJson(fromValue(v), { indent: 0 })).join('\n') : printJson(fromValue(vals.length > 1 ? vals : vals[0]), { indent });
        const comments = /(^|\s)#/.test(t.replace(/(["'])(?:\\.|(?!\1).)*\1/g, ''));
        return { text: `${out}\n`, info: ['YAML → JSON', vals.length > 1 ? `${vals.length} documents` : '', comments ? 'comments can’t go into JSON' : ''].filter(Boolean).join(' · ') };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Direction" name="yj-dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'auto', label: 'Auto' }, { value: 'y2j', label: 'YAML → JSON' }, { value: 'j2y', label: 'JSON → YAML' }]} />
          <Segmented label="Indent" name="yj-indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }]} />
          <Segmented label="Several YAML documents" name="yj-many" value={s.many} onChange={(many) => set({ many })} options={[{ value: 'list', label: 'One JSON list' }, { value: 'lines', label: 'JSON Lines' }]} />
        </>
      )}
    />
  );
}
