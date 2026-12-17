import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { stripHtml } from '../../lib/text/transform.ts';

interface S {
  keepBreaks: boolean;
  links: boolean;
  images: boolean;
  bullets: boolean;
}

export default function StripHtmlTags() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:html"
      inputLabel="HTML"
      placeholder="Paste HTML here, or drop an .html file…"
      initial={{ keepBreaks: true, links: false, images: false, bullets: true }}
      output={(t, s) => (t.trim() ? stripHtml(t, s) : '')}
      saveName="text.txt"
      panel={({ s, set }) => (
        <>
          <Check label="Keep paragraphs and line breaks" checked={s.keepBreaks} onChange={(keepBreaks) => set({ keepBreaks })} />
          <Check label="Bullets for list items" checked={s.bullets} disabled={!s.keepBreaks} onChange={(bullets) => set({ bullets })} />
          <Check label="Keep link addresses" hint="Text (https://…)" checked={s.links} disabled={!s.keepBreaks} onChange={(links) => set({ links })} />
          <Check label="Keep picture descriptions" hint="The alt text, in [brackets]" checked={s.images} disabled={!s.keepBreaks} onChange={(images) => set({ images })} />
        </>
      )}
    />
  );
}
