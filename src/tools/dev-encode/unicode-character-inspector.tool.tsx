import { useEffect, useState } from 'react';
import TextTool, { Card, CopyBtn, fmt, Stats } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { charInfo, loadNames } from '../../lib/dev/unicode.ts';
import { graphemes } from '../../lib/social/text.ts';

interface S {
  odd: boolean;
}
type Db = Awaited<ReturnType<typeof loadNames>>;
const MAX = 2000;

/** Shows invisible characters as their code so the row isn't empty. */
const shown = (ch: string, cat: string) => (/^(Cc|Cf|Zs|Zl|Zp|Mn|Me|Cn|Cs)$/.test(cat) ? (cat.startsWith('M') ? `◌${ch}` : '') : ch);

export default function UnicodeInspector() {
  const [db, setDb] = useState<Db | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    loadNames().then(setDb, (e) => setErr(e.message));
  }, []);
  return (
    <TextTool<S>
      initial={{ odd: false }}
      layout="below"
      placeholder="Paste text to see every character in it: names, codes, and anything hidden…"
      primary={({ deferred }) => <CopyBtn primary label="Copy as table" disabled={!deferred} text={() => [...deferred].map((c) => { const i = charInfo(c, db); return `${i.ch}\tU+${i.hex}\t${i.name}\t${i.catName}\t${i.utf8}`; }).join('\n')} />}
      panel={({ s, set }) => <Check label="Only unusual characters" checked={s.odd} onChange={(odd) => set({ odd })} />}
      view={({ deferred, s }) => {
        const chars = [...deferred];
        const infos = chars.slice(0, MAX).map((c) => charInfo(c, db));
        const odd = infos.filter((i) => i.warn);
        const rows = (s.odd ? odd : infos).slice(0, MAX);
        return (
          <>
            <Stats
              items={[
                { label: 'Characters', value: fmt(chars.length), hint: 'code points' },
                { label: 'As people see them', value: fmt(graphemes(deferred).length) },
                { label: 'UTF-8 bytes', value: fmt(new TextEncoder().encode(deferred).length) },
                { label: 'UTF-16 units', value: fmt(deferred.length), hint: 'JavaScript length' },
                { label: 'Unusual', value: fmt(odd.length) },
              ]}
            />
            {err && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm text-danger">{err}</p>}
            {deferred && (
              <Card title="Characters" right={chars.length > MAX ? <span className="text-xs text-muted">first {fmt(MAX)} shown</span> : db ? <span className="text-xs text-muted">Unicode {db.version}</span> : null}>
                <div className="max-h-[560px] overflow-auto">
                  <table className="w-full border-collapse text-left text-[13px]" aria-label="Characters">
                    <thead className="sticky top-0 bg-surface text-xs text-muted">
                      <tr>
                        {['', 'Code', 'Name', 'Kind', 'UTF-8', 'Escape'].map((h) => (
                          <th key={h} className="border-b border-line px-3 py-2 font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((i, k) => (
                        <tr key={k} data-char={i.hex} className={`border-b border-line last:border-b-0 ${i.warn ? 'bg-[color-mix(in_srgb,var(--danger-soft)_55%,transparent)]' : ''}`}>
                          <td className="w-10 px-3 py-1.5 text-center text-lg leading-none">{shown(i.ch, i.cat)}</td>
                          <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">U+{i.hex}</td>
                          <td className="px-3 py-1.5">
                            <span className="block text-[12.5px]" data-name>{i.name}</span>
                            {i.warn && <span className="block text-xs font-semibold text-danger" data-warn>{i.warn}</span>}
                          </td>
                          <td className="px-3 py-1.5 text-xs whitespace-nowrap text-ink2">{i.catName}</td>
                          <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{i.utf8}</td>
                          <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap text-ink2">{i.js}</td>
                        </tr>
                      ))}
                      {!rows.length && (
                        <tr>
                          <td colSpan={6} className="px-3 py-3 text-sm text-muted">Nothing unusual here.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        );
      }}
    />
  );
}
