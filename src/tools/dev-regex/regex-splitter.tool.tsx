import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { RegexTimeout, runRegex } from '../../lib/dev/regex.ts';
import { RegexInput, sharedPattern } from './common.tsx';

interface S {
  pattern: string;
  flags: string;
  keep: boolean;
  empty: boolean;
  trim: boolean;
  as: 'lines' | 'json';
}

export default function RegexSplitter() {
  return (
    <TextTool<S>
      placeholder="Paste text to split…"
      resultLabel="Parts"
      initial={{ ...sharedPattern({ pattern: '\\s*[,;|]\\s*', flags: '' }), keep: false, empty: true, trim: true, as: 'lines' }}
      top={({ s, set }) => <RegexInput pattern={s.pattern} flags={s.flags} only="imsu" onChange={set} />}
      outputAsync={async (t, s) => {
        if (!t || !s.pattern) return '';
        try {
          const r = await runRegex({ pattern: s.keep ? `(${s.pattern})` : s.pattern, flags: s.flags.replace(/[gy]/g, ''), text: t, op: 'split' });
          if (r.error) return { text: '', error: r.error };
          let parts = (r.parts ?? []).map((p) => p ?? '');
          if (s.trim) parts = parts.map((p) => p.trim());
          if (s.empty) parts = parts.filter((p) => p !== '');
          return { text: s.as === 'json' ? JSON.stringify(parts, null, 2) : parts.join('\n'), info: `${parts.length.toLocaleString()} part${parts.length === 1 ? '' : 's'}` };
        } catch (e) {
          return { text: '', error: e instanceof RegexTimeout ? e.message : String(e) };
        }
      }}
      saveName={(s) => (s.as === 'json' ? 'parts.json' : 'parts.txt')}
      panel={({ s, set }) => (
        <>
          <Check label="Keep the separators as parts" checked={s.keep} onChange={(keep) => set({ keep })} />
          <Check label="Trim spaces off each part" checked={s.trim} onChange={(trim) => set({ trim })} />
          <Check label="Drop empty parts" checked={s.empty} onChange={(empty) => set({ empty })} />
          <Segmented label="Write as" name="rs-as" value={s.as} onChange={(as) => set({ as })} options={[{ value: 'lines', label: 'One per line' }, { value: 'json', label: 'JSON list' }]} />
        </>
      )}
    />
  );
}
