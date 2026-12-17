import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { formatXml, type XmlProblem } from '../../lib/dev/format.ts';

interface S {
  indent: '2' | '4' | 'tab' | '0';
  attrs: 0 | 3;
  selfClose: boolean;
  comments: boolean;
}

export default function XmlFormatter() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:xml"
      inputLabel="XML"
      resultLabel="Formatted"
      placeholder="Paste XML, or drop an .xml, .svg or .plist file…"
      initial={{ indent: '2', attrs: 0, selfClose: true, comments: true }}
      saveName={(s) => (s.indent === '0' ? 'data.min.xml' : 'data.xml')}
      saveType="application/xml"
      output={(t, s) => {
        if (!t.trim()) return '';
        try {
          const out = formatXml(t, { indent: s.indent === 'tab' ? '\t' : s.indent === '0' ? '' : ' '.repeat(Number(s.indent)), attrsOver: s.attrs, selfClose: s.selfClose, comments: s.comments });
          return { text: out, info: `${(new Blob([t]).size / 1024).toFixed(1)} KB → ${(new Blob([out]).size / 1024).toFixed(1)} KB` };
        } catch (e) {
          const p = e as XmlProblem;
          return { text: '', error: 'line' in p ? `Line ${p.line}, column ${p.col}: ${p.text}` : String(e) };
        }
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Indent" name="xf-indent" columns={4} value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }, { value: '0', label: 'Minify' }]} />
          <Segmented label="Attributes" name="xf-attrs" value={s.attrs} onChange={(attrs) => set({ attrs })} options={[{ value: 0, label: 'Same line' }, { value: 3, label: 'Own lines if 4+' }]} />
          <Check label="Empty tags as <tag/>" checked={s.selfClose} onChange={(selfClose) => set({ selfClose })} />
          <Check label="Keep comments" checked={s.comments} onChange={(comments) => set({ comments })} />
        </>
      )}
    />
  );
}
