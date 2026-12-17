import TextTool, { Pane } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import MdFrame from '../../ui/text/MdFrame.tsx';
import { renderMarkdown, sanitizeHtml, standaloneHtml, titleOf, type RenderOpts } from '../../lib/text/markdown.ts';

interface S extends RenderOpts {
  page: boolean;
  safe: boolean;
  preview: boolean;
}

function convert(t: string, s: S): string {
  if (!t.trim()) return '';
  let html = renderMarkdown(t, s);
  if (s.safe) html = sanitizeHtml(html);
  return s.page ? standaloneHtml(html, titleOf(t)) : html.trim();
}

export default function MarkdownToHtml() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:md"
      inputLabel="Markdown"
      resultLabel="HTML"
      placeholder="Paste Markdown here, or drop a .md file…"
      initial={{ gfm: true, breaks: false, headingIds: true, rawHtml: 'keep', page: false, safe: true, preview: true }}
      output={convert}
      saveName={(s) => (s.page ? 'page.html' : 'document.html')}
      saveType="text/html"
      panel={({ s, set }) => (
        <>
          <Segmented label="Make" name="page" value={s.page ? 'page' : 'part'} onChange={(v) => set({ page: v === 'page' })} options={[{ value: 'part', label: 'HTML to paste' }, { value: 'page', label: 'Whole web page' }]} />
          <Segmented label="HTML inside the Markdown" name="raw" value={s.rawHtml} onChange={(rawHtml) => set({ rawHtml })} options={[{ value: 'keep', label: 'Keep' }, { value: 'escape', label: 'Show as text' }, { value: 'remove', label: 'Remove' }]} />
          <Check label="Remove scripts and event handlers" hint="Safe to put on a website" checked={s.safe} onChange={(safe) => set({ safe })} />
          <Check label="GitHub extras" hint="Tables, task lists, ~~strikethrough~~, bare links" checked={s.gfm} onChange={(gfm) => set({ gfm })} />
          <Check label="Every new line is a line break" checked={s.breaks} onChange={(breaks) => set({ breaks })} />
          <Check label="Add ids to headings" hint="So #links to sections work" checked={s.headingIds} onChange={(headingIds) => set({ headingIds })} />
          <Check label="Show preview" checked={s.preview} onChange={(preview) => set({ preview })} />
        </>
      )}
      view={({ deferred, s }) => (s.preview && deferred.trim() ? <Pane title="Preview" className="min-h-[320px]"><MdFrame html={renderMarkdown(deferred, s)} /></Pane> : null)}
    />
  );
}
