import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { trimLines } from '../../lib/text/transform.ts';

interface S {
  side: 'both' | 'start' | 'end';
  whole: boolean;
  tabs: boolean;
}

export default function TrimWhitespace() {
  return (
    <TextTool<S>
      mono
      initial={{ side: 'both', whole: true, tabs: true }}
      output={(t, s) => trimLines(t, { start: s.side !== 'end', end: s.side !== 'start', whole: s.whole, tabs: s.tabs })}
      saveName="trimmed.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Trim each line at" name="side" value={s.side} onChange={(side) => set({ side })} options={[{ value: 'both', label: 'Both ends' }, { value: 'start', label: 'Start' }, { value: 'end', label: 'End' }]} />
          <Check label="Also trim tabs at the start" hint="Off keeps tab indents" checked={s.tabs} onChange={(tabs) => set({ tabs })} />
          <Check label="Remove empty lines at the top and bottom" checked={s.whole} onChange={(whole) => set({ whole })} />
        </>
      )}
    />
  );
}
