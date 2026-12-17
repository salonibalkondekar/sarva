import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { findTags, formatTags, joinTags, type TagOpts } from '../../lib/social/text.ts';

export default function HashtagFormatter() {
  return (
    <TextTool<TagOpts>
      storageKey="sarva:social-tags"
      placeholder="Paste a caption with #tags, or a list of words and phrases…"
      initial={{ from: 'tags', style: 'camel', unique: true, sort: false, limit: 0, sep: 'space' }}
      resultLabel="Hashtags"
      output={(t, s) => {
        if (!t.trim()) return '';
        const from = s.from === 'tags' && !findTags(t).length ? 'lines' : s.from;
        const r = formatTags(t, { ...s, from });
        const bits = [`${r.tags.length} tag${r.tags.length === 1 ? '' : 's'}`];
        if (from !== s.from) bits.push('no #tags found, so each line became one');
        if (r.dupes) bits.push(`${r.dupes} repeat${r.dupes === 1 ? '' : 's'} removed`);
        if (r.dropped) bits.push(`${r.dropped} over the limit left out`);
        return { text: joinTags(r.tags, s.sep), info: bits.join(' · ') };
      }}
      saveName="hashtags.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Take" name="ht-from" value={s.from} onChange={(from) => set({ from })} options={[{ value: 'tags', label: '#tags' }, { value: 'lines', label: 'Each line' }, { value: 'words', label: 'Each word' }]} />
          <Segmented label="Letters" name="ht-style" value={s.style} onChange={(style) => set({ style })} options={[{ value: 'camel', label: 'EachWord' }, { value: 'lower', label: 'lowercase' }, { value: 'keep', label: 'As written' }]} />
          <Segmented label="Keep at most" name="ht-limit" value={s.limit} onChange={(limit) => set({ limit })} options={[{ value: 0, label: 'All' }, { value: 3, label: '3' }, { value: 5, label: '5' }, { value: 10, label: '10' }, { value: 30, label: '30' }]} />
          <Segmented label="Between tags" name="ht-sep" value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: 'space', label: 'Space' }, { value: 'line', label: 'New line' }, { value: 'comma', label: 'Comma' }]} />
          <Check label="Remove repeats" checked={s.unique} onChange={(unique) => set({ unique })} />
          <Check label="Sort A to Z" checked={s.sort} onChange={(sort) => set({ sort })} />
        </>
      )}
    />
  );
}
