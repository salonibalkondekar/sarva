import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { parseJson, printJson } from '../../lib/data/jsonparse.ts';
import { IndentField, indentOf, JSON_KEY, JSON_PLACEHOLDER, where, type Indent } from './shared.tsx';

interface S {
  indent: Indent;
  sort: boolean;
  inline: boolean;
  ascii: boolean;
  repair: boolean;
}

export function formatJson(text: string, s: S): { text: string; info?: string; error?: string } {
  if (!text.trim()) return { text: '' };
  const p = parseJson(text);
  const errors = p.issues.filter((i) => i.severity === 'error');
  const fatal = errors.find((i) => !i.fix);
  if (!p.node || fatal) return { text: '', error: `${fatal ? `${where(fatal)}: ${fatal.text}` : 'This is not JSON.'}` };
  if (errors.length && !s.repair) return { text: '', error: `${where(errors[0])}: ${errors[0].text}. Turn on “Mend common mistakes” to fix ${errors.length === 1 ? 'it' : `all ${errors.length}`}.` };
  const opts = { indent: indentOf(s.indent), sortKeys: s.sort, ascii: s.ascii, inline: s.inline ? 72 : 0 };
  // JSON Lines stay JSON Lines when written compactly, one record per line.
  const out = p.lines && s.indent === '0' && p.node.t === 'arr' ? p.node.e.map((n) => printJson(n, opts)).join('\n') : printJson(p.node, opts);
  const notes = [errors.length ? `${errors.length} mistake${errors.length === 1 ? '' : 's'} mended` : '', p.lines && s.indent !== '0' ? 'JSON Lines written as one list' : ''].filter(Boolean);
  return { text: out + (s.indent === '0' ? '' : '\n'), info: [`${(out.length / 1024).toFixed(out.length < 10240 ? 1 : 0)} KB`, ...notes].join(' · ') };
}

export default function JsonFormatter() {
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel="Formatted"
      placeholder={JSON_PLACEHOLDER}
      initial={{ indent: '2', sort: false, inline: false, ascii: false, repair: true }}
      output={(t, s) => formatJson(t, s)}
      saveName={(s) => (s.indent === '0' ? 'data.min.json' : 'data.json')}
      saveType="application/json"
      panel={({ s, set }) => (
        <>
          <IndentField value={s.indent} onChange={(indent) => set({ indent })} />
          <Check label="Sort keys A → Z" checked={s.sort} onChange={(sort) => set({ sort })} />
          <Check label="Short lists on one line" hint="[1, 2, 3] instead of one item per line" checked={s.inline} disabled={s.indent === '0'} onChange={(inline) => set({ inline })} />
          <Check label="Escape accents and symbols" hint={'é becomes \\u00e9'} checked={s.ascii} onChange={(ascii) => set({ ascii })} />
          <Check label="Mend common mistakes" hint="Comments, trailing commas, single quotes, bare keys" checked={s.repair} onChange={(repair) => set({ repair })} />
        </>
      )}
    />
  );
}
