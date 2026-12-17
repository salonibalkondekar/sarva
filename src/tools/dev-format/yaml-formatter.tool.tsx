import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { yamlDocs, yamlError } from './yaml-common.ts';

interface S {
  indent: 2 | 4;
  seq: 'indent' | 'flush';
  width: 80 | 120 | 0;
  quotes: 'PLAIN' | 'QUOTE_SINGLE' | 'QUOTE_DOUBLE';
  sort: boolean;
  comments: boolean;
}

export default function YamlFormatter() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:yaml"
      inputLabel="YAML"
      resultLabel="Formatted"
      placeholder="Paste YAML, or drop a .yml file…"
      initial={{ indent: 2, seq: 'indent', width: 80, quotes: 'PLAIN', sort: false, comments: true }}
      saveName="config.yaml"
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        const Y = await import('yaml');
        const docs = await yamlDocs(t);
        const bad = docs.find((d) => d.errors.length);
        if (bad) return { text: '', error: yamlError(bad.errors[0]) };
        for (const d of docs) {
          if (s.sort)
            Y.visit(d, {
              Map(_, map) {
                map.items.sort((a, b) => String(Y.isScalar(a.key) ? a.key.value : a.key).localeCompare(String(Y.isScalar(b.key) ? b.key.value : b.key), undefined, { numeric: true }));
              },
            });
          if (!s.comments) {
            d.commentBefore = null;
            d.comment = null;
            Y.visit(d, (_, node) => {
              if (Y.isNode(node)) {
                node.commentBefore = null;
                node.comment = null;
              }
            });
          }
        }
        const out = docs
          .map((d, i) => {
            const t = d.toString({ indent: s.indent, indentSeq: s.seq === 'indent', lineWidth: s.width, defaultStringType: s.quotes, defaultKeyType: 'PLAIN' });
            return i && !t.startsWith('---') ? `---\n${t}` : t;
          })
          .join('');
        const warn = docs.flatMap((d) => d.warnings).length;
        return { text: out, info: [`${docs.length} document${docs.length === 1 ? '' : 's'}`, warn ? `${warn} warning${warn === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Indent" name="yf-indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: 2, label: '2' }, { value: 4, label: '4' }]} />
          <Segmented label="Lists under a key" name="yf-seq" value={s.seq} onChange={(seq) => set({ seq })} options={[{ value: 'indent', label: 'Indented' }, { value: 'flush', label: 'Flush' }]} />
          <Segmented label="Long lines" name="yf-width" value={s.width} onChange={(width) => set({ width })} options={[{ value: 80, label: 'Wrap 80' }, { value: 120, label: 'Wrap 120' }, { value: 0, label: 'Never' }]} />
          <Segmented label="Text values" name="yf-q" value={s.quotes} onChange={(quotes) => set({ quotes })} options={[{ value: 'PLAIN', label: 'No quotes' }, { value: 'QUOTE_SINGLE', label: "'Single'" }, { value: 'QUOTE_DOUBLE', label: '"Double"' }]} />
          <Check label="Sort keys A → Z" checked={s.sort} onChange={(sort) => set({ sort })} />
          <Check label="Keep comments" checked={s.comments} onChange={(comments) => set({ comments })} />
        </>
      )}
    />
  );
}
