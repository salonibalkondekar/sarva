import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import { fromValue, parseJson, printJson, toValue } from '../../lib/data/jsonparse.ts';
import { makeSchema, type SchemaOpts } from '../../lib/data/jsontools.ts';
import { JSON_KEY, JSON_PLACEHOLDER, where } from './shared.tsx';

export default function JsonSchemaGenerator() {
  return (
    <TextTool<SchemaOpts>
      mono
      storageKey={JSON_KEY}
      inputLabel="Example JSON"
      resultLabel="JSON Schema"
      placeholder={JSON_PLACEHOLDER}
      initial={{ draft: '2020-12', required: 'all', formats: true, strict: false, enums: false, title: '' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const p = parseJson(t);
        const bad = p.issues.find((i) => i.severity === 'error' && !i.fix);
        if (!p.node) return { text: '', error: bad ? `${where(bad)}: ${bad.text}` : 'This is not JSON.' };
        const schema = makeSchema(toValue(p.node), s);
        const n = (JSON.stringify(schema).match(/"properties"/g) ?? []).length;
        return { text: printJson(fromValue(schema), { indent: 2 }) + '\n', info: `${p.lines ? 'Each line is one example · ' : ''}${n ? `${n} object${n === 1 ? '' : 's'}` : ''}` };
      }}
      saveName="schema.json"
      saveType="application/schema+json"
      panel={({ s, set }) => (
        <>
          <Segmented label="Version" name="draft" value={s.draft} onChange={(draft) => set({ draft })} options={[{ value: '2020-12', label: '2020-12' }, { value: '07', label: 'Draft 7' }]} />
          <Check label="Required keys" hint="Keys found in every example are marked required" checked={s.required === 'all'} onChange={(v) => set({ required: v ? 'all' : 'none' })} />
          <Check label="Spot formats" hint="Dates, times, emails, web addresses, UUIDs" checked={s.formats} onChange={(formats) => set({ formats })} />
          <Check label="List allowed values" hint="When text repeats a few set values" checked={s.enums} onChange={(enums) => set({ enums })} />
          <Check label="No other keys allowed" checked={s.strict} onChange={(strict) => set({ strict })} />
          <TextField label="Title" value={s.title} placeholder="Optional" onChange={(title) => set({ title })} />
        </>
      )}
    />
  );
}
