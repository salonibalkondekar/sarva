import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { toPlain, type PlainOpts } from '../../lib/text/fancy.ts';

export default function FancyToPlain() {
  return (
    <TextTool<PlainOpts>
      storageKey="sarva:fancy"
      placeholder="Paste 𝐟𝐚𝐧𝐜𝐲 𝓽𝓮𝔁𝓽, ⓑⓤⓑⓑⓛⓔⓢ or ʇxǝʇ uʍop ǝpısdn…"
      initial={{ keepAccents: true, unflip: true, keepEmoji: true }}
      output={(t, s) => toPlain(t, s)}
      resultLabel="Plain text"
      saveName="plain.txt"
      panel={({ s, set }) => (
        <>
          <Check label="Turn upside-down text back" checked={s.unflip} onChange={(unflip) => set({ unflip })} />
          <Check label="Keep accents" hint="Off: é → e" checked={s.keepAccents} onChange={(keepAccents) => set({ keepAccents })} />
          <Check label="Keep emoji" checked={s.keepEmoji} onChange={(keepEmoji) => set({ keepEmoji })} />
        </>
      )}
    />
  );
}
