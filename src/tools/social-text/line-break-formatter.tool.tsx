import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { BLANKS, keepBreaks, type BreakOpts } from '../../lib/social/text.ts';

export default function LineBreakFormatter() {
  return (
    <TextTool<BreakOpts>
      storageKey="sarva:social"
      placeholder="Paste your caption with its empty lines…"
      initial={{ filler: 'braille', maxBlank: 0, spread: false, bullets: false }}
      resultLabel="Ready to post"
      output={(t, s) => {
        const out = keepBreaks(t, s);
        const kept = out.split('\n').filter((l) => l === BLANKS[s.filler]).length;
        return { text: out, info: t.trim() ? `${kept} empty line${kept === 1 ? '' : 's'} kept` : undefined };
      }}
      saveName="caption.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Empty lines hold" name="lb-fill" value={s.filler} onChange={(filler) => set({ filler })} options={[{ value: 'braille', label: 'Blank sign' }, { value: 'invisible', label: 'Invisible' }, { value: 'dot', label: 'Dot' }]} />
          <Segmented label="Empty lines in a row" name="lb-max" value={s.maxBlank} onChange={(maxBlank) => set({ maxBlank })} options={[{ value: 0, label: 'As written' }, { value: 1, label: 'One' }, { value: 2, label: 'Two' }]} />
          <Check label="Space between every line" checked={s.spread} onChange={(spread) => set({ spread })} />
          <Check label="Turn - and 1. into •" checked={s.bullets} onChange={(bullets) => set({ bullets })} />
        </>
      )}
    />
  );
}
