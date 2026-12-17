import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { findMentions } from './extract.ts';

interface S extends Base {
  keepMark: boolean;
  lower: boolean;
}

export default function ExtractMentions() {
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, keepMark: true, lower: true }}
      extract={(t, s) => findMentions(t, s)}
      noun={['mention', 'mentions']}
      header="Handle"
      saveBase="mentions"
      panel={({ s, set }) => (
        <>
          <Check label="Keep the @ sign" checked={s.keepMark} onChange={(keepMark) => set({ keepMark })} />
          <Check label="Lowercase" hint="@Ann and @ann count once" checked={s.lower} onChange={(lower) => set({ lower })} />
        </>
      )}
    />
  );
}
