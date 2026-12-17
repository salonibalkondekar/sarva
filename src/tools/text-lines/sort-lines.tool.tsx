import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { sortLines, type SortMode } from '../../lib/text/transform.ts';

interface S {
  mode: SortMode;
  ignoreCase: boolean;
  dedupe: boolean;
  skipEmpty: boolean;
  header: boolean;
}

export default function SortLines() {
  return (
    <TextTool<S>
      mono
      placeholder="Paste a list, one item per line…"
      initial={{ mode: 'natural', ignoreCase: true, dedupe: false, skipEmpty: true, header: false }}
      output={(t, s) => sortLines(t, s)}
      saveName="sorted.txt"
      panel={({ s, set }) => (
        <>
          <Segmented
            label="Order"
            name="mode"
            value={s.mode}
            onChange={(mode) => set({ mode })}
            columns={2}
            options={[
              { value: 'natural', label: 'A to Z (2 before 10)' },
              { value: 'az', label: 'A to Z (strict)' },
              { value: 'za', label: 'Z to A' },
              { value: 'number', label: 'By number' },
              { value: 'length', label: 'Shortest first' },
              { value: 'lengthDesc', label: 'Longest first' },
            ]}
          />
          <Check label="Ignore upper and lower case" checked={s.ignoreCase} onChange={(ignoreCase) => set({ ignoreCase })} />
          <Check label="Remove duplicates" checked={s.dedupe} onChange={(dedupe) => set({ dedupe })} />
          <Check label="Remove empty lines" checked={s.skipEmpty} onChange={(skipEmpty) => set({ skipEmpty })} />
          <Check label="Keep the first line on top" hint="For lists with a heading row" checked={s.header} onChange={(header) => set({ header })} />
        </>
      )}
    />
  );
}
