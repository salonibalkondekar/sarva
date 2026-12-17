import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { queryToJson, splitQuery } from '../../lib/dev/urls.ts';

interface S {
  nested: boolean;
  dots: boolean;
  types: boolean;
  plus: boolean;
}

const queryOf = (t: string) => {
  const s = t.trim();
  const q = s.includes('?') ? s.slice(s.indexOf('?') + 1) : s;
  return q.split('#')[0];
};

export default function QueryStringParser() {
  return (
    <TextTool<S>
      mono
      inputLabel="Query string or link"
      resultLabel="JSON"
      placeholder="?q=red+shoes&size=42&filter[colour]=red&tags[]=sale&tags[]=new"
      initial={{ nested: true, dots: false, types: true, plus: true }}
      output={(t, s) => {
        const ps = splitQuery(queryOf(t), s.plus);
        if (!ps.length) return '';
        return { text: JSON.stringify(queryToJson(ps, s), null, 2), info: `${ps.length} parameter${ps.length > 1 ? 's' : ''}` };
      }}
      saveName="query.json"
      view={({ deferred, s }) => {
        const ps = splitQuery(queryOf(deferred), s.plus);
        if (!ps.length) return null;
        return (
          <section className="card overflow-hidden">
            <table className="w-full border-collapse text-[13px]" aria-label="Parameters">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="border-b border-line px-3.5 py-2 font-medium">Name</th>
                  <th className="border-b border-line px-3 py-2 font-medium">Value</th>
                  <th className="border-b border-line px-3 py-2 font-medium">As sent</th>
                </tr>
              </thead>
              <tbody>
                {ps.map((p, i) => (
                  <tr key={i} className="border-b border-line last:border-b-0" data-param={p.key}>
                    <td className="px-3.5 py-1.5 font-mono font-medium break-all">{p.key}</td>
                    <td className="px-3 py-1.5 font-mono break-all" data-v>{p.bare ? <span className="text-muted">(no value)</span> : p.value}</td>
                    <td className="px-3 py-1.5 font-mono text-[12px] break-all text-muted">{p.bare ? p.rawKey : `${p.rawKey}=${p.rawValue}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      }}
      panel={({ s, set }) => (
        <>
          <Check label="Nest a[b]=1 and a[]=1" checked={s.nested} onChange={(nested) => set({ nested })} />
          <Check label="Nest a.b=1 too" checked={s.dots} disabled={!s.nested} onChange={(dots) => set({ dots })} />
          <Check label="Numbers and true/false" checked={s.types} onChange={(types) => set({ types })} />
          <Check label="+ means a space" checked={s.plus} onChange={(plus) => set({ plus })} />
        </>
      )}
    />
  );
}
