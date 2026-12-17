import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { minifyHtml, type HtmlMinOpts } from '../../lib/dev/format.ts';

type Csso = typeof import('csso');
let lib: Promise<Csso> | null = null;

export default function HtmlMinifier() {
  return (
    <TextTool<HtmlMinOpts>
      mono
      storageKey="sarva:html"
      inputLabel="HTML"
      resultLabel="Minified"
      placeholder="Paste HTML, or drop an .html file…"
      initial={{ comments: true, whitespace: true, quotes: false, css: true, booleans: true }}
      saveName="page.min.html"
      saveType="text/html"
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        lib ??= import('csso') as Promise<Csso>;
        const csso = await lib;
        const minCss = (css: string) => {
          try {
            return csso.minify(css, { restructure: false, comments: 'exclamation' }).css;
          } catch {
            return css;
          }
        };
        const out = await minifyHtml(t, s, minCss);
        const a = new Blob([t]).size;
        const b = new Blob([out]).size;
        return { text: out, info: `${(a / 1024).toFixed(1)} KB → ${(b / 1024).toFixed(1)} KB · ${Math.max(0, Math.round((1 - b / a) * 100))}% smaller` };
      }}
      panel={({ s, set }) => (
        <>
          <Check label="Remove comments" hint="Conditional comments are kept" checked={s.comments} onChange={(comments) => set({ comments })} />
          <Check label="Collapse spaces" hint="Not inside pre, textarea or scripts" checked={s.whitespace} onChange={(whitespace) => set({ whitespace })} />
          <Check label="Minify CSS in <style> and style=" checked={s.css} onChange={(css) => set({ css })} />
          <Check label="Shorten attributes" hint={'disabled="disabled" → disabled; drop type="text/javascript"'} checked={s.booleans} onChange={(booleans) => set({ booleans })} />
          <Check label="Drop quotes where safe" checked={s.quotes} onChange={(quotes) => set({ quotes })} />
        </>
      )}
    />
  );
}
