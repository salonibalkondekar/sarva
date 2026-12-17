import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { headingsOf } from '../../lib/text/markdown.ts';

interface S {
  min: number;
  max: number;
  style: '-' | '*' | '1.';
  indent: 2 | 4;
  links: boolean;
  skipTitle: boolean;
  insert: boolean;
}

const MARK_START = '<!-- toc -->';
const MARK_END = '<!-- tocstop -->';

export function makeToc(src: string, s: S): string {
  let hs = headingsOf(src).filter((h) => h.depth >= s.min && h.depth <= s.max);
  if (s.skipTitle && hs.length && hs[0].depth === Math.min(...hs.map((h) => h.depth)) && hs.filter((h) => h.depth === hs[0].depth).length === 1) hs = hs.slice(1);
  if (!hs.length) return '';
  const top = Math.min(...hs.map((h) => h.depth));
  const counters: number[] = [];
  return hs
    .map((h) => {
      const lvl = h.depth - top;
      counters[lvl] = (counters[lvl] ?? 0) + 1;
      counters.length = lvl + 1;
      const bullet = s.style === '1.' ? `${counters[lvl]}.` : s.style;
      const label = s.links ? `[${h.text.replace(/[[\]]/g, '\\$&')}](#${h.slug})` : h.text;
      return `${' '.repeat(lvl * s.indent)}${bullet} ${label}`;
    })
    .join('\n');
}

/** Puts the contents list between <!-- toc --> markers, or under the first heading. */
function insertToc(src: string, toc: string): string {
  const block = `${MARK_START}\n\n${toc}\n\n${MARK_END}`;
  const re = /<!--\s*toc\s*-->[\s\S]*?(<!--\s*tocstop\s*-->|$)/i;
  if (/<!--\s*toc\s*-->/i.test(src)) return src.replace(re, block);
  const lines = src.split('\n');
  const h = lines.findIndex((l) => /^#{1,6}\s/.test(l));
  if (h < 0) return `${block}\n\n${src}`;
  // After the title and the paragraph that follows it.
  let at = h + 1;
  while (at < lines.length && !lines[at].trim()) at += 1;
  while (at < lines.length && lines[at].trim() && !/^#{1,6}\s/.test(lines[at])) at += 1;
  return [...lines.slice(0, at), '', block, '', ...lines.slice(at)].join('\n').replace(/\n{3,}/g, '\n\n');
}

export default function MarkdownToc() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:md"
      inputLabel="Markdown"
      resultLabel="Contents"
      placeholder="Paste Markdown with # headings, or drop a .md file…"
      initial={{ min: 1, max: 3, style: '-', indent: 2, links: true, skipTitle: true, insert: false }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const toc = makeToc(t, s);
        if (!toc) return { text: '', info: 'No headings found' };
        const n = toc.split('\n').length;
        return { text: s.insert ? insertToc(t, toc) : toc, info: `${n} heading${n === 1 ? '' : 's'}` };
      }}
      saveName={(s) => (s.insert ? 'document.md' : 'contents.md')}
      saveType="text/markdown"
      panel={({ s, set }) => (
        <>
          <Segmented label="Result" name="insert" value={s.insert ? 'doc' : 'toc'} onChange={(v) => set({ insert: v === 'doc' })} options={[{ value: 'toc', label: 'Contents only' }, { value: 'doc', label: 'Document with contents' }]} />
          <Segmented label="From heading level" name="min" value={s.min} onChange={(min) => set({ min, max: Math.max(min, s.max) })} columns={6} options={[1, 2, 3, 4, 5, 6].map((v) => ({ value: v, label: `H${v}` }))} />
          <Segmented label="To heading level" name="max" value={s.max} onChange={(max) => set({ max, min: Math.min(max, s.min) })} columns={6} options={[1, 2, 3, 4, 5, 6].map((v) => ({ value: v, label: `H${v}` }))} />
          <Segmented label="List style" name="style" value={s.style} onChange={(style) => set({ style })} options={[{ value: '-', label: '- bullets' }, { value: '*', label: '* bullets' }, { value: '1.', label: '1. numbers' }]} />
          <Segmented label="Indent" name="indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: 2, label: '2 spaces' }, { value: 4, label: '4 spaces' }]} />
          <Check label="Link to each section" hint="Anchors work on GitHub, GitLab and most sites" checked={s.links} onChange={(links) => set({ links })} />
          <Check label="Leave out the document title" hint="The single top heading" checked={s.skipTitle} onChange={(skipTitle) => set({ skipTitle })} />
          {s.insert && <p className="m-0 text-xs text-muted">Goes between &lt;!-- toc --&gt; markers if the document has them, otherwise under the title. Run it again to update.</p>}
        </>
      )}
    />
  );
}
