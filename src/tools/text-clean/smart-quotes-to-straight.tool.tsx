import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { smartenQuotes, straightenQuotes } from '../../lib/text/transform.ts';

interface S {
  dir: 'straight' | 'smart';
  quotes: boolean;
  dashes: boolean;
  ellipsis: boolean;
  spaces: boolean;
  other: boolean;
}

export default function SmartQuotes() {
  return (
    <TextTool<S>
      initial={{ dir: 'straight', quotes: true, dashes: true, ellipsis: true, spaces: true, other: false }}
      output={(t, s) => (s.dir === 'smart' ? smartenQuotes(t) : straightenQuotes(t, s))}
      saveName="text.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Change to" name="dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'straight', label: 'Straight " \'' }, { value: 'smart', label: 'Curly “ ’' }]} />
          {s.dir === 'straight' && (
            <>
              <Check label="Quotes and apostrophes" hint="“ ” ‘ ’ « » to &quot; and '" checked={s.quotes} onChange={(quotes) => set({ quotes })} />
              <Check label="Dashes" hint="– to -, — to --" checked={s.dashes} onChange={(dashes) => set({ dashes })} />
              <Check label="Ellipsis" hint="… to ..." checked={s.ellipsis} onChange={(ellipsis) => set({ ellipsis })} />
              <Check label="Special spaces" hint="Non-breaking and zero-width spaces" checked={s.spaces} onChange={(spaces) => set({ spaces })} />
              <Check label="Other symbols" hint="• × © ® ™ to keyboard text" checked={s.other} onChange={(other) => set({ other })} />
            </>
          )}
        </>
      )}
    />
  );
}
