import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { findHashtags } from './extract.ts';

interface S extends Base {
  keepMark: boolean;
  lower: boolean;
}

export default function ExtractHashtags() {
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, keepMark: true, lower: false }}
      extract={(t, s) => findHashtags(t, s)}
      noun={['hashtag', 'hashtags']}
      header="Hashtag"
      saveBase="hashtags"
      panel={({ s, set }) => (
        <>
          <Check label="Keep the # sign" checked={s.keepMark} onChange={(keepMark) => set({ keepMark })} />
          <Check label="Lowercase" hint="#Travel and #travel count once" checked={s.lower} onChange={(lower) => set({ lower })} />
        </>
      )}
    />
  );
}
