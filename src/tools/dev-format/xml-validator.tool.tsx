import TextTool, { Card, fmt, Stats, Table } from '../../ui/text/kit.tsx';
import { parseXml, xmlStats } from '../../lib/dev/format.ts';
import { goTo } from '../data-json/shared.tsx';

export default function XmlValidator() {
  return (
    <TextTool<Record<string, never>>
      mono
      storageKey="sarva:xml"
      inputLabel="XML"
      placeholder="Paste XML to check it, or drop a file…"
      initial={{}}
      view={({ deferred }) => {
        if (!deferred.trim()) return null;
        const r = parseXml(deferred);
        if ('problem' in r) {
          const { line, col, text } = r.problem;
          const src = deferred.split('\n')[line - 1] ?? '';
          const at = deferred.split('\n').slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0) + col - 1;
          return (
            <section className="card flex flex-col gap-3 border-danger/40 p-4" data-verdict="bad">
              <p className="m-0 flex items-center gap-2 text-[15px] font-semibold text-danger">
                <span aria-hidden="true">✕</span> Not well-formed
              </p>
              <p className="m-0 text-sm text-ink" data-problem>
                <span className="font-medium">Line {line}, column {col}:</span> {text}
              </p>
              <pre className="m-0 overflow-x-auto rounded-lg bg-surface2 p-3 font-mono text-[12.5px] leading-relaxed">
                {src}
                {'\n'}
                <span className="text-danger">{' '.repeat(Math.max(0, col - 1))}^</span>
              </pre>
              <button type="button" className="btn self-start" onClick={() => goTo('XML', Math.max(0, at - 1), at)}>
                Show me in the text
              </button>
            </section>
          );
        }
        const st = xmlStats(r.doc);
        return (
          <>
            <section className="card flex flex-col gap-1 p-4" data-verdict="good">
              <p className="m-0 flex items-center gap-2 text-[15px] font-semibold text-accent-strong">
                <span aria-hidden="true">✓</span> Well-formed XML
              </p>
              <p className="m-0 text-sm text-ink2">
                Root element <code className="font-mono">&lt;{st.root}&gt;</code>
                {st.namespaces.length ? ` · ${st.namespaces.length} namespace${st.namespaces.length === 1 ? '' : 's'}` : ''}
              </p>
              {st.dupIds.length > 0 && (
                <p className="m-0 text-sm font-medium text-warn" data-dup-ids>
                  The same id is used more than once: {st.dupIds.slice(0, 6).join(', ')}
                </p>
              )}
            </section>
            <Stats
              items={[
                { label: 'Elements', value: fmt(st.elements) },
                { label: 'Attributes', value: fmt(st.attributes) },
                { label: 'Deepest level', value: fmt(st.depth) },
                { label: 'Different tags', value: fmt(st.tags.length) },
              ]}
            />
            <Card title="Tags">
              <Table label="Tags" head={['Tag', 'Count']} align={['l', 'r']} rows={st.tags.slice(0, 30).map(([t, n]) => [<code className="font-mono text-xs">{t}</code>, fmt(n)])} />
            </Card>
          </>
        );
      }}
    />
  );
}
