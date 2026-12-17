import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import { slugify, splitLines } from '../../lib/text/transform.ts';

interface S {
  sep: '-' | '_' | '.' | '';
  lower: boolean;
  ascii: boolean;
  stop: boolean;
  max: number;
}

export default function SlugGenerator() {
  return (
    <TextTool<S>
      mono
      placeholder="Type a title, or paste many, one per line…"
      initial={{ sep: '-', lower: true, ascii: true, stop: false, max: 0 }}
      output={(t, s) => splitLines(t).map((l) => (l.trim() ? slugify(l, s) : '')).join('\n')}
      resultLabel="Slugs"
      saveName="slugs.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Join words with" name="sep" value={s.sep} onChange={(sep) => set({ sep })} columns={4} options={[{ value: '-', label: '-' }, { value: '_', label: '_' }, { value: '.', label: '.' }, { value: '', label: 'None' }]} />
          <Check label="Lowercase" checked={s.lower} onChange={(lower) => set({ lower })} />
          <Check label="Plain letters only" hint="Café Noël → cafe-noel" checked={s.ascii} onChange={(ascii) => set({ ascii })} />
          <Check label="Leave out small words" hint="a, the, and, of…" checked={s.stop} onChange={(stop) => set({ stop })} />
          <NumberField label="Longest slug" value={s.max} min={0} max={200} unit="characters" hint="0 for no limit; cuts at a whole word" onChange={(max) => set({ max })} />
        </>
      )}
    />
  );
}
