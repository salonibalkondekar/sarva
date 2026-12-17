import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { printJson } from '../../lib/data/jsonparse.ts';
import { sortNode, type SortOpts } from '../../lib/dev/json.ts';
import { IndentField, indentOf, JSON_KEY, JSON_PLACEHOLDER, mendedNote, readNode, type Indent } from './common.tsx';

interface S extends SortOpts {
  indent: Indent;
}

export default function JsonSortKeys() {
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel="Sorted"
      placeholder={JSON_PLACEHOLDER}
      initial={{ desc: false, natural: true, caseless: true, arrays: false, topOnly: false, indent: '2' }}
      saveName="sorted.json"
      saveType="application/json"
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = readNode(t);
        if ('error' in r) return { text: '', error: r.error };
        const out = printJson(sortNode(r.node, s), { indent: indentOf(s.indent) });
        return { text: out + (s.indent === '0' ? '' : '\n'), info: mendedNote(r.mended) || undefined };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Order" name="sk-order" value={s.desc ? 'desc' : 'asc'} onChange={(v) => set({ desc: v === 'desc' })} options={[{ value: 'asc', label: 'A → Z' }, { value: 'desc', label: 'Z → A' }]} />
          <Check label="Numbers in order" hint="item2 before item10" checked={s.natural} onChange={(natural) => set({ natural })} />
          <Check label="Ignore capitals" checked={s.caseless} onChange={(caseless) => set({ caseless })} />
          <Check label="Sort lists of plain values too" checked={s.arrays} onChange={(arrays) => set({ arrays })} />
          <Check label="Only the top level" checked={s.topOnly} onChange={(topOnly) => set({ topOnly })} />
          <IndentField value={s.indent} onChange={(indent) => set({ indent })} />
        </>
      )}
    />
  );
}
