import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';

interface S {
  restructure: boolean;
  licence: boolean;
}
type Csso = typeof import('csso');
let lib: Promise<Csso> | null = null;

export default function CssMinifier() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:css"
      inputLabel="CSS"
      resultLabel="Minified"
      placeholder="Paste CSS, or drop a .css file…"
      initial={{ restructure: true, licence: true }}
      saveName="styles.min.css"
      saveType="text/css"
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        lib ??= import('csso') as Promise<Csso>;
        const csso = await lib;
        try {
          const out = csso.minify(t, { restructure: s.restructure, comments: s.licence ? 'exclamation' : false }).css;
          const a = new Blob([t]).size;
          const b = new Blob([out]).size;
          return { text: out, info: `${(a / 1024).toFixed(1)} KB → ${(b / 1024).toFixed(1)} KB · ${Math.max(0, Math.round((1 - b / a) * 100))}% smaller` };
        } catch (e) {
          return { text: '', error: (e as Error).message.split('\n')[0] };
        }
      }}
      panel={({ s, set }) => (
        <>
          <Check label="Merge and reorder rules" hint="Smaller, and safe for most CSS" checked={s.restructure} onChange={(restructure) => set({ restructure })} />
          <Check label="Keep /*! licence */ comments" checked={s.licence} onChange={(licence) => set({ licence })} />
        </>
      )}
    />
  );
}
