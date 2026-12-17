import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { dedupeLines, type DedupeOpts } from '../../lib/text/transform.ts';

export default function RemoveDuplicateLines() {
  return (
    <TextTool<DedupeOpts>
      mono
      placeholder="Paste a list, one item per line…"
      initial={{ ignoreCase: false, trim: true, keep: 'first', keepEmpty: false }}
      output={(t, s) => {
        const r = dedupeLines(t, s);
        return { text: r.text, info: t ? `${r.removed} line${r.removed === 1 ? '' : 's'} removed` : undefined };
      }}
      saveName="unique-lines.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Keep" name="keep" value={s.keep} onChange={(keep) => set({ keep })} options={[{ value: 'first', label: 'First copy' }, { value: 'last', label: 'Last copy' }, { value: 'unique', label: 'Only unique' }]} />
          <Check label="Ignore upper and lower case" checked={s.ignoreCase} onChange={(ignoreCase) => set({ ignoreCase })} />
          <Check label="Ignore spaces at line ends" checked={s.trim} onChange={(trim) => set({ trim })} />
          <Check label="Keep empty lines" hint="Leave blank lines where they are" checked={s.keepEmpty} onChange={(keepEmpty) => set({ keepEmpty })} />
        </>
      )}
    />
  );
}
