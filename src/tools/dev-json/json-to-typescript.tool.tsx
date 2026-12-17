import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { TextIn } from '../../ui/calc/kit.tsx';
import { toValue } from '../../lib/data/jsonparse.ts';
import { toTypes, type TsOpts } from '../../lib/dev/json.ts';
import { JSON_KEY, JSON_PLACEHOLDER, mendedNote, readNode } from './common.tsx';

export default function JsonToTypescript() {
  return (
    <TextTool<TsOpts>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel="Types"
      placeholder={JSON_PLACEHOLDER}
      initial={{ root: 'Root', kind: 'interface', exported: true, optional: true, readonly: false, lang: 'ts' }}
      saveName={(s) => (s.lang === 'zod' ? 'schema.ts' : 'types.ts')}
      saveType="text/plain"
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = readNode(t);
        if ('error' in r) return { text: '', error: r.error };
        const out = toTypes(toValue(r.node, true), s);
        const n = (out.match(s.lang === 'zod' ? /z\.object\(/g : /^(?:export )?(?:interface|type) /gm) ?? []).length;
        return { text: out, info: [`${n} ${s.lang === 'zod' ? 'schema' : 'type'}${n === 1 ? '' : 's'}`, r.lines ? 'each line is one example' : '', mendedNote(r.mended)].filter(Boolean).join(' · ') };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Write" name="ts-lang" value={s.lang} onChange={(lang) => set({ lang })} options={[{ value: 'ts', label: 'TypeScript' }, { value: 'zod', label: 'Zod' }]} />
          <TextIn label="Name of the top type" value={s.root} onChange={(root) => set({ root })} />
          {s.lang === 'ts' && <Segmented label="As" name="ts-kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'interface', label: 'interface' }, { value: 'type', label: 'type' }]} />}
          <Check label="Keys missing somewhere are optional" checked={s.optional} onChange={(optional) => set({ optional })} />
          <Check label="export" checked={s.exported} onChange={(exported) => set({ exported })} />
          {s.lang === 'ts' && <Check label="readonly" checked={s.readonly} onChange={(readonly) => set({ readonly })} />}
        </>
      )}
    />
  );
}
