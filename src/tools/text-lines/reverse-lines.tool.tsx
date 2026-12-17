import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { splitLines } from '../../lib/text/transform.ts';

interface S {
  what: 'lines' | 'words' | 'chars' | 'all';
}

const g = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const rev = (s: string) => (g ? [...g.segment(s)].map((x) => x.segment) : [...s]).reverse().join('');

export default function ReverseLines() {
  return (
    <TextTool<S>
      mono
      initial={{ what: 'lines' }}
      output={(t, s) => {
        const nl = t.includes('\r\n') ? '\r\n' : '\n';
        const ls = splitLines(t);
        if (s.what === 'lines') return ls.reverse().join(nl);
        if (s.what === 'words') return ls.map((l) => l.split(/(\s+)/).reverse().join('')).join(nl);
        if (s.what === 'chars') return ls.map(rev).join(nl);
        return rev(t);
      }}
      saveName="reversed.txt"
      panel={({ s, set }) => (
        <Segmented
          label="Reverse"
          name="what"
          value={s.what}
          onChange={(what) => set({ what })}
          columns={2}
          options={[
            { value: 'lines', label: 'Line order' },
            { value: 'words', label: 'Words in each line' },
            { value: 'chars', label: 'Letters in each line' },
            { value: 'all', label: 'Whole text' },
          ]}
        />
      )}
    />
  );
}
