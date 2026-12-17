import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { groupNames, RegexTimeout, runRegex } from '../../lib/dev/regex.ts';
import { RegexInput, sharedPattern } from './common.tsx';

interface S {
  pattern: string;
  flags: string;
  take: 'all' | 'g1' | 'g2' | 'groups';
  unique: boolean;
  sort: boolean;
  as: 'lines' | 'comma' | 'json' | 'csv';
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export default function RegexMatchExtractor() {
  return (
    <TextTool<S>
      placeholder="Paste text to pull matches out of…"
      resultLabel="Matches"
      initial={{ ...sharedPattern({ pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', flags: 'g' }), take: 'all', unique: true, sort: false, as: 'lines' }}
      top={({ s, set }) => <RegexInput pattern={s.pattern} flags={s.flags} only="imsu" onChange={set} />}
      outputAsync={async (t, s) => {
        if (!t || !s.pattern) return '';
        try {
          const r = await runRegex({ pattern: s.pattern, flags: `g${s.flags.replace(/[gy]/g, '')}`, text: t, op: 'match', limit: 200000 });
          if (r.error) return { text: '', error: r.error };
          const ms = r.matches ?? [];
          if (s.take === 'groups') {
            const n = Math.max(0, ...ms.map((m) => m.groups.length));
            if (!n) return { text: '', error: 'This pattern has no ( ) groups to split into columns.' };
            let rows = ms.map((m) => m.groups.map((g) => g ?? ''));
            if (s.unique) rows = [...new Map(rows.map((r) => [JSON.stringify(r), r])).values()];
            if (s.sort) rows.sort((a, b) => a.join('\u0000').localeCompare(b.join('\u0000'), undefined, { numeric: true }));
            const names = groupNames(s.pattern);
            const head = [...Array(n).keys()].map((i) => names[i] ?? `group${i + 1}`);
            const text = s.as === 'json' ? JSON.stringify(rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))), null, 2) : [head, ...rows].map((r) => r.map(csvCell).join(s.as === 'lines' ? '\t' : ',')).join('\n');
            return { text, info: `${rows.length.toLocaleString()} row${rows.length === 1 ? '' : 's'}` };
          }
          const idx = s.take === 'g1' ? 0 : s.take === 'g2' ? 1 : -1;
          let vals = ms.map((m) => (idx < 0 ? m.text : (m.groups[idx] ?? ''))).filter((v) => v !== '');
          const found = vals.length;
          if (s.unique) vals = [...new Set(vals)];
          if (s.sort) vals.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          const text = s.as === 'json' ? JSON.stringify(vals, null, 2) : s.as === 'comma' ? vals.join(', ') : s.as === 'csv' ? vals.map(csvCell).join('\n') : vals.join('\n');
          return { text, info: `${found.toLocaleString()} found${s.unique ? ` · ${vals.length.toLocaleString()} different` : ''}` };
        } catch (e) {
          return { text: '', error: e instanceof RegexTimeout ? e.message : String(e) };
        }
      }}
      saveName={(s) => (s.as === 'json' ? 'matches.json' : s.as === 'csv' || s.take === 'groups' ? 'matches.csv' : 'matches.txt')}
      panel={({ s, set }) => (
        <>
          <Segmented label="Take" name="rx-take" columns={2} value={s.take} onChange={(take) => set({ take })} options={[{ value: 'all', label: 'Whole match' }, { value: 'g1', label: 'Group 1' }, { value: 'g2', label: 'Group 2' }, { value: 'groups', label: 'Columns' }]} />
          <Check label="Only different ones" checked={s.unique} onChange={(unique) => set({ unique })} />
          <Check label="Sort A to Z" checked={s.sort} onChange={(sort) => set({ sort })} />
          <Segmented label="Write as" name="rx-as" columns={2} value={s.as} onChange={(as) => set({ as })} options={[{ value: 'lines', label: 'One per line' }, { value: 'comma', label: 'Commas' }, { value: 'json', label: 'JSON' }, { value: 'csv', label: 'CSV' }]} />
        </>
      )}
    />
  );
}
