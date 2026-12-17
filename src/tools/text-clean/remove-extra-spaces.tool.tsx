import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { removeExtraSpaces } from '../../lib/text/transform.ts';

interface S {
  keepIndent: boolean;
  tabs: boolean;
  punctuation: boolean;
  nbsp: boolean;
  trim: boolean;
}

export default function RemoveExtraSpaces() {
  return (
    <TextTool<S>
      initial={{ keepIndent: false, tabs: true, punctuation: true, nbsp: true, trim: true }}
      output={(t, s) => {
        const out = removeExtraSpaces(t, s);
        const n = t.length - out.length;
        return { text: out, info: t ? `${n.toLocaleString()} space${n === 1 ? '' : 's'} removed` : undefined };
      }}
      saveName="text.txt"
      panel={({ s, set }) => (
        <>
          <Check label="Spaces before punctuation" hint={'"word ," becomes "word,"'} checked={s.punctuation} onChange={(punctuation) => set({ punctuation })} />
          <Check label="Tabs become spaces" checked={s.tabs} onChange={(tabs) => set({ tabs })} />
          <Check label="Special spaces become normal ones" hint="Non-breaking, thin and wide spaces" checked={s.nbsp} onChange={(nbsp) => set({ nbsp })} />
          <Check label="Trim line ends" checked={s.trim} onChange={(trim) => set({ trim })} />
          <Check label="Keep indents" hint="Leave spaces at the start of lines" checked={s.keepIndent} onChange={(keepIndent) => set({ keepIndent })} />
        </>
      )}
    />
  );
}
