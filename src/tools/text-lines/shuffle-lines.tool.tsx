import TextTool from '../../ui/text/kit.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { shuffle, splitLines } from '../../lib/text/transform.ts';

interface S {
  round: number;
  header: boolean;
  skipEmpty: boolean;
}

export default function ShuffleLines() {
  return (
    <TextTool<S>
      mono
      placeholder="Paste a list, one item per line…"
      initial={{ round: 0, header: false, skipEmpty: true }}
      output={(t, s) => {
        void s.round;
        let ls = splitLines(t);
        const head = s.header && ls.length ? ls.splice(0, 1) : [];
        if (s.skipEmpty) ls = ls.filter((l) => l.trim());
        return [...head, ...shuffle(ls)].join(t.includes('\r\n') ? '\r\n' : '\n');
      }}
      saveName="shuffled.txt"
      actions={({ s, set, text }) => (
        <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!text} onClick={() => set({ round: s.round + 1 })}>
          <Icon d={icons.rotate} />
          Shuffle again
        </button>
      )}
      panel={({ s, set }) => (
        <>
          <Check label="Keep the first line on top" hint="For lists with a heading row" checked={s.header} onChange={(header) => set({ header })} />
          <Check label="Remove empty lines" checked={s.skipEmpty} onChange={(skipEmpty) => set({ skipEmpty })} />
        </>
      )}
    />
  );
}
