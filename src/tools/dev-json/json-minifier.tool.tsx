import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { printJson } from '../../lib/data/jsonparse.ts';
import { JSON_KEY, JSON_PLACEHOLDER, kb, mendedNote, readNode } from './common.tsx';

interface S {
  ascii: boolean;
  lines: boolean;
}

export default function JsonMinifier() {
  return (
    <TextTool<S>
      mono
      storageKey={JSON_KEY}
      inputLabel="JSON"
      resultLabel="Minified"
      placeholder={JSON_PLACEHOLDER}
      initial={{ ascii: false, lines: true }}
      saveName="data.min.json"
      saveType="application/json"
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = readNode(t);
        if ('error' in r) return { text: '', error: r.error };
        const out = r.lines && s.lines && r.node.t === 'arr' ? r.node.e.map((n) => printJson(n, { indent: 0, ascii: s.ascii })).join('\n') : printJson(r.node, { indent: 0, ascii: s.ascii });
        const before = new Blob([t]).size;
        const after = new Blob([out]).size;
        const saved = before ? Math.round((1 - after / before) * 100) : 0;
        return { text: out, info: [`${kb(t)} → ${kb(out)}`, saved > 0 ? `${saved}% smaller` : '', mendedNote(r.mended)].filter(Boolean).join(' · ') };
      }}
      panel={({ s, set }) => (
        <>
          <Check label="Escape accents and symbols" hint={'é becomes \\u00e9'} checked={s.ascii} onChange={(ascii) => set({ ascii })} />
          <Check label="Keep JSON Lines as lines" checked={s.lines} onChange={(lines) => set({ lines })} />
        </>
      )}
    />
  );
}
