import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { removeEmptyLines } from '../../lib/text/transform.ts';

interface S {
  whitespaceOnly: boolean;
  mode: 'all' | 'collapse' | 'ends';
}

export default function RemoveEmptyLines() {
  return (
    <TextTool<S>
      mono
      initial={{ whitespaceOnly: true, mode: 'all' }}
      output={(t, s) => {
        const r = removeEmptyLines(t, s);
        return { text: r.text, info: t ? `${r.removed} empty line${r.removed === 1 ? '' : 's'} removed` : undefined };
      }}
      saveName="text.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Remove" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'all', label: 'All' }, { value: 'collapse', label: 'Keep one' }, { value: 'ends', label: 'Start and end' }]} />
          <Check label="Lines with only spaces count as empty" checked={s.whitespaceOnly} onChange={(whitespaceOnly) => set({ whitespaceOnly })} />
        </>
      )}
    />
  );
}
