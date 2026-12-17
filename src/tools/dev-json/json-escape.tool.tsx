import type { ToolProps } from '../ToolHost.tsx';
import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { parseJson, printJson } from '../../lib/data/jsonparse.ts';
import { jsonEscape, jsonUnescape } from '../../lib/dev/json.ts';

interface S {
  quotes: boolean;
  ascii: boolean;
  deep: boolean;
  pretty: boolean;
}

/** Escape and Unescape: one page each. */
export default function JsonEscape({ slug }: ToolProps) {
  const un = slug === 'json-unescape';
  return (
    <TextTool<S>
      mono
      inputLabel={un ? 'Escaped' : 'Text'}
      resultLabel={un ? 'Unescaped' : 'Escaped'}
      placeholder={un ? 'Paste an escaped string like {\\"name\\":\\"Asha\\"} or "line one\\nline two"…' : 'Paste text or JSON to put inside a JSON string…'}
      initial={{ quotes: false, ascii: false, deep: true, pretty: true }}
      saveName={un ? 'unescaped.txt' : 'escaped.txt'}
      output={(t, s) => {
        if (!t) return '';
        if (!un) return jsonEscape(t, s);
        try {
          const r = jsonUnescape(t, s.deep);
          let out = r.text;
          let formatted = false;
          if (s.pretty && /^\s*[[{]/.test(out)) {
            const p = parseJson(out);
            if (p.valid && p.node) {
              out = printJson(p.node, { indent: 2 });
              formatted = true;
            }
          }
          return { text: out, info: [r.levels > 1 ? `${r.levels} levels unescaped` : '', formatted ? 'JSON laid out' : ''].filter(Boolean).join(' · ') || undefined };
        } catch (e) {
          return { text: '', error: (e as Error).message };
        }
      }}
      panel={({ s, set }) =>
        un ? (
          <>
            <Check label="Unescape every level" hint={'For text escaped twice, like \\\\\\"'} checked={s.deep} onChange={(deep) => set({ deep })} />
            <Check label="Lay out JSON nicely" checked={s.pretty} onChange={(pretty) => set({ pretty })} />
          </>
        ) : (
          <>
            <Check label="Add the quotes around it" checked={s.quotes} onChange={(quotes) => set({ quotes })} />
            <Check label="Escape accents and symbols" hint={'é becomes \\u00e9'} checked={s.ascii} onChange={(ascii) => set({ ascii })} />
          </>
        )
      }
    />
  );
}
