import TextTool, { Card, Table } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { linksOf, type FoundLink } from '../../lib/text/markdown.ts';

interface S {
  images: boolean;
  anchors: boolean;
  unique: boolean;
  format: 'urls' | 'markdown' | 'csv';
}

const KIND: Record<FoundLink['kind'], string> = { link: 'Link', image: 'Picture', autolink: 'Bare link', reference: 'Reference' };

function pick(src: string, s: S): FoundLink[] {
  let list = linksOf(src).filter((l) => (s.images || l.kind !== 'image') && (s.anchors || !l.url.startsWith('#')));
  if (s.unique) {
    const seen = new Set<string>();
    list = list.filter((l) => !seen.has(l.url) && seen.add(l.url));
  }
  return list;
}

const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function format(list: FoundLink[], s: S): string {
  if (s.format === 'urls') return list.map((l) => l.url).join('\n');
  if (s.format === 'markdown') return list.map((l) => `- ${l.kind === 'image' ? '!' : ''}[${l.text || l.url}](${l.url})`).join('\n');
  return ['Kind,Text,URL,Line', ...list.map((l) => [KIND[l.kind], q(l.text), q(l.url), l.line].join(','))].join('\n');
}

export default function MarkdownLinkExtractor() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:md"
      inputLabel="Markdown"
      resultLabel="Links"
      placeholder="Paste Markdown, or drop a .md file…"
      initial={{ images: true, anchors: false, unique: true, format: 'urls' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const list = pick(t, s);
        return { text: format(list, s), info: `${list.length} link${list.length === 1 ? '' : 's'}` };
      }}
      saveName={(s) => (s.format === 'csv' ? 'links.csv' : s.format === 'markdown' ? 'links.md' : 'links.txt')}
      panel={({ s, set }) => (
        <>
          <Segmented label="List as" name="format" value={s.format} onChange={(format) => set({ format })} options={[{ value: 'urls', label: 'Addresses' }, { value: 'markdown', label: 'Markdown' }, { value: 'csv', label: 'CSV' }]} />
          <Check label="Include pictures" checked={s.images} onChange={(images) => set({ images })} />
          <Check label="Include links to sections" hint="Like #installation" checked={s.anchors} onChange={(anchors) => set({ anchors })} />
          <Check label="Remove repeats" checked={s.unique} onChange={(unique) => set({ unique })} />
        </>
      )}
      view={({ deferred, s }) => {
        const list = deferred.trim() ? pick(deferred, s) : [];
        if (!list.length) return null;
        const external = list.filter((l) => /^(https?:)?\/\//i.test(l.url)).length;
        return (
          <Card title={`Found (${list.length})`} right={<span className="text-xs text-muted">{external} to other sites · {list.length - external} local</span>}>
            <Table label="Links found" head={['Line', 'Kind', 'Text', 'Address']} align={['r', 'l', 'l', 'l']} rows={list.slice(0, 300).map((l) => [l.line, KIND[l.kind], l.text, <span className="break-all font-mono text-[12.5px]">{l.url}</span>])} />
          </Card>
        );
      }}
    />
  );
}
