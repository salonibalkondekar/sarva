import type { ToolProps } from '../ToolHost.tsx';
import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { fromValue, printJson, toValue } from '../../lib/data/jsonparse.ts';
import { flattenNode, unflattenValue } from '../../lib/dev/json.ts';
import { IndentField, indentOf, JSON_KEY, JSON_PLACEHOLDER, mendedNote, readNode, type Indent } from './common.tsx';

interface S {
  sep: string;
  brackets: boolean;
  keepArrays: boolean;
  lists: boolean;
  indent: Indent;
}

/** Flatten and Unflatten: one page each, the same options. */
export default function JsonFlatten({ slug }: ToolProps) {
  const un = slug === 'json-unflatten';
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel={un ? 'Nested' : 'Flat'}
      placeholder={un ? 'Paste flat JSON like {"user.name": "Asha", "user.tags.0": "admin"}…' : JSON_PLACEHOLDER}
      initial={{ sep: '.', brackets: false, keepArrays: false, lists: true, indent: '2' }}
      saveName={un ? 'nested.json' : 'flat.json'}
      saveType="application/json"
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = readNode(t);
        if ('error' in r) return { text: '', error: r.error };
        try {
          const node = un ? fromValue(unflattenValue(toValue(r.node, true), { sep: s.sep, lists: s.lists })) : flattenNode(r.node, s);
          const n = node.t === 'obj' ? node.e.length : 0;
          return { text: printJson(node, { indent: indentOf(s.indent) }) + (s.indent === '0' ? '' : '\n'), info: [un ? '' : `${n.toLocaleString()} key${n === 1 ? '' : 's'}`, mendedNote(r.mended)].filter(Boolean).join(' · ') || undefined };
        } catch (e) {
          return { text: '', error: (e as Error).message };
        }
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Join keys with" name="fl-sep" columns={4} value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: '.', label: '.' }, { value: '/', label: '/' }, { value: '_', label: '_' }, { value: '__', label: '__' }]} />
          {!un && <Segmented label="List items as" name="fl-arr" value={s.brackets ? 'b' : 'd'} onChange={(v) => set({ brackets: v === 'b' })} options={[{ value: 'd', label: `a${s.sep}0` }, { value: 'b', label: 'a[0]' }]} />}
          {!un && <Check label="Keep lists whole" checked={s.keepArrays} onChange={(keepArrays) => set({ keepArrays })} />}
          {un && <Check label="Number keys make lists" hint={`tags${s.sep}0, tags${s.sep}1 become a list`} checked={s.lists} onChange={(lists) => set({ lists })} />}
          <IndentField value={s.indent} onChange={(indent) => set({ indent })} />
        </>
      )}
    />
  );
}
