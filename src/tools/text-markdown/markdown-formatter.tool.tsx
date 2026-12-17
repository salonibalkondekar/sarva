import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';

interface S {
  wrap: 'preserve' | 'always' | 'never';
  width: number;
  tabs: 2 | 4;
  bullets: boolean;
  emphasis: boolean;
}

type Prettier = { format: (src: string, opts: Record<string, unknown>) => Promise<string> };
let engine: Promise<[Prettier, unknown]> | null = null;
const load = () => (engine ??= Promise.all([import('prettier/standalone'), import('prettier/plugins/markdown')]) as unknown as Promise<[Prettier, unknown]>);

async function format(src: string, s: S) {
  if (!src.trim()) return '';
  const [prettier, md] = await load();
  try {
    let out = await prettier.format(src, { parser: 'markdown', plugins: [md], proseWrap: s.wrap, printWidth: s.width, tabWidth: s.tabs });
    // Prettier keeps * bullets and * emphasis as written; make them match if asked.
    if (s.bullets) out = out.replace(/^(\s*)[*+] (?!\[)/gm, '$1- ').replace(/^(\s*)[*+] (\[[ xX]\])/gm, '$1- $2');
    if (s.emphasis) out = out.replace(/(^|[^*\w])\*(?!\*|\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, '$1_$2_');
    const changed = out !== src;
    return { text: out, info: changed ? 'Tidied' : 'Already tidy' };
  } catch (e) {
    const msg = e instanceof Error ? e.message.split('\n')[0] : '';
    return { text: '', error: `This Markdown could not be formatted. ${msg}` };
  }
}

export default function MarkdownFormatter() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:md"
      inputLabel="Markdown"
      resultLabel="Formatted"
      placeholder="Paste messy Markdown, or drop a .md file…"
      initial={{ wrap: 'preserve', width: 80, tabs: 2, bullets: true, emphasis: true }}
      outputAsync={format}
      saveName="formatted.md"
      saveType="text/markdown"
      panel={({ s, set }) => (
        <>
          <Segmented label="Long lines" name="wrap" value={s.wrap} onChange={(wrap) => set({ wrap })} options={[{ value: 'preserve', label: 'Leave' }, { value: 'always', label: 'Wrap' }, { value: 'never', label: 'Unwrap' }]} />
          {s.wrap === 'always' && <Segmented label="Wrap at" name="width" value={s.width} onChange={(width) => set({ width })} options={[60, 80, 100, 120].map((v) => ({ value: v, label: `${v}` }))} />}
          <Segmented label="Indent" name="tabs" value={s.tabs} onChange={(tabs) => set({ tabs })} options={[{ value: 2, label: '2 spaces' }, { value: 4, label: '4 spaces' }]} />
          <Check label="Use - for every bullet" checked={s.bullets} onChange={(bullets) => set({ bullets })} />
          <Check label="Use _ for italic" hint="And ** for bold" checked={s.emphasis} onChange={(emphasis) => set({ emphasis })} />
          <p className="m-0 text-xs text-muted">Also lines up tables, numbers lists, fixes heading and code-block spacing.</p>
        </>
      )}
    />
  );
}
