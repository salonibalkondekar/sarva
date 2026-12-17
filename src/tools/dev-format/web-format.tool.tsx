import type { ToolProps } from '../ToolHost.tsx';
import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { loadPrettier, prettierError } from '../../lib/dev/format.ts';

interface S {
  indent: '2' | '4' | 'tab';
  width: 80 | 100 | 120;
  lang: 'css' | 'scss' | 'less';
  attrLines: boolean;
  spaces: 'css' | 'ignore';
}

/** HTML Formatter and CSS Formatter, both laid out by Prettier. */
export default function WebFormat({ slug }: ToolProps) {
  const css = slug === 'css-formatter';
  return (
    <TextTool<S>
      mono
      storageKey={css ? 'sarva:css' : 'sarva:html'}
      inputLabel={css ? 'CSS' : 'HTML'}
      resultLabel="Formatted"
      placeholder={css ? 'Paste CSS, SCSS or Less, or drop a file…' : 'Paste HTML, or drop an .html file…'}
      initial={{ indent: '2', width: 100, lang: 'css', attrLines: false, spaces: 'css' }}
      saveName={(s) => (css ? `styles.${s.lang}` : 'page.html')}
      outputAsync={async (t, s) => {
        if (!t.trim()) return '';
        const { p, plugins } = await loadPrettier();
        try {
          const out = await p.format(t, {
            parser: css ? s.lang : 'html',
            plugins: plugins as never,
            tabWidth: s.indent === '4' ? 4 : 2,
            useTabs: s.indent === 'tab',
            printWidth: s.width,
            singleAttributePerLine: s.attrLines,
            htmlWhitespaceSensitivity: s.spaces,
          });
          return { text: out, info: `${out.split('\n').length - 1} lines` };
        } catch (e) {
          return { text: '', error: prettierError(e) };
        }
      }}
      panel={({ s, set }) => (
        <>
          {css && <Segmented label="Language" name="wf-lang" value={s.lang} onChange={(lang) => set({ lang })} options={[{ value: 'css', label: 'CSS' }, { value: 'scss', label: 'SCSS' }, { value: 'less', label: 'Less' }]} />}
          <Segmented label="Indent" name="wf-indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }]} />
          <Segmented label="Line width" name="wf-width" value={s.width} onChange={(width) => set({ width })} options={[{ value: 80, label: '80' }, { value: 100, label: '100' }, { value: 120, label: '120' }]} />
          {!css && (
            <>
              <Check label="Each attribute on its own line" checked={s.attrLines} onChange={(attrLines) => set({ attrLines })} />
              <Segmented label="Spaces between inline tags" name="wf-ws" value={s.spaces} onChange={(spaces) => set({ spaces })} options={[{ value: 'css', label: 'Keep them safe' }, { value: 'ignore', label: 'Free to move' }]} />
            </>
          )}
        </>
      )}
    />
  );
}
