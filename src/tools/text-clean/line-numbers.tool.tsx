import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import { splitLines } from '../../lib/text/transform.ts';

interface S {
  mode: 'add' | 'remove';
  start: number;
  step: number;
  sep: 'dot' | 'paren' | 'colon' | 'tab' | 'space' | 'pipe';
  pad: boolean;
  skipEmpty: boolean;
}

const SEP = { dot: '. ', paren: ') ', colon: ': ', tab: '\t', space: ' ', pipe: ' | ' };

export default function LineNumbers() {
  return (
    <TextTool<S>
      mono
      initial={{ mode: 'add', start: 1, step: 1, sep: 'dot', pad: true, skipEmpty: false }}
      output={(t, s) => {
        if (!t) return '';
        const ls = splitLines(t);
        const nl = t.includes('\r\n') ? '\r\n' : '\n';
        if (s.mode === 'remove') return ls.map((l) => l.replace(/^\s*\d+(?:[.):|]\s?|\t|\s+\|\s|\s)/, '')).join(nl);
        const counted = s.skipEmpty ? ls.filter((l) => l.trim()).length : ls.length;
        const width = String(s.start + (counted - 1) * s.step).length;
        let n = s.start;
        return ls
          .map((l) => {
            if (s.skipEmpty && !l.trim()) return l;
            const label = s.pad ? String(n).padStart(width, ' ') : String(n);
            n += s.step;
            return `${label}${SEP[s.sep]}${l}`;
          })
          .join(nl);
      }}
      saveName="numbered.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Line numbers" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'add', label: 'Add' }, { value: 'remove', label: 'Remove' }]} />
          {s.mode === 'add' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Start at" value={s.start} onChange={(start) => set({ start })} />
                <NumberField label="Count by" value={s.step} min={1} onChange={(step) => set({ step })} />
              </div>
              <Segmented label="After the number" name="sep" value={s.sep} onChange={(sep) => set({ sep })} columns={3} options={[{ value: 'dot', label: '1.' }, { value: 'paren', label: '1)' }, { value: 'colon', label: '1:' }, { value: 'pipe', label: '1 |' }, { value: 'space', label: 'Space' }, { value: 'tab', label: 'Tab' }]} />
              <Check label="Line up the numbers" hint="Pad with spaces so text starts in one column" checked={s.pad} onChange={(pad) => set({ pad })} />
              <Check label="Skip empty lines" checked={s.skipEmpty} onChange={(skipEmpty) => set({ skipEmpty })} />
            </>
          )}
        </>
      )}
    />
  );
}
