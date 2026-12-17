import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { escapeRegex, unescapeRegex, type EscTarget } from '../../lib/dev/regex.ts';

interface S {
  dir: 'esc' | 'unesc';
  to: EscTarget;
}

export default function RegexEscape() {
  return (
    <TextTool<S>
      mono
      placeholder="Paste text to match literally, like a file name, price or URL…"
      resultLabel="Escaped"
      initial={{ dir: 'esc', to: 'js' }}
      output={(t, s) => (s.dir === 'esc' ? escapeRegex(t, s.to) : unescapeRegex(t, s.to === 'jsString' || s.to === 'java'))}
      panel={({ s, set }) => (
        <>
          <Segmented label="Direction" name="re-dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'esc', label: 'Escape' }, { value: 'unesc', label: 'Unescape' }]} />
          <Segmented
            label="For"
            name="re-to"
            columns={2}
            value={s.to}
            onChange={(to) => set({ to })}
            options={[
              { value: 'js', label: 'JS /…/' },
              { value: 'jsString', label: 'JS string' },
              { value: 'python', label: 'Python' },
              { value: 'posix', label: 'grep / sed' },
              { value: 'java', label: 'Java string' },
            ]}
          />
        </>
      )}
    />
  );
}
