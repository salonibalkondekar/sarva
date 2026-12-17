import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { asCode, GROUPS, PATTERNS, patternFor, type Pattern } from '../../lib/dev/patterns.ts';
import { keepPattern } from './common.tsx';

type Lang = 'js' | 'python' | 'php' | 'go' | 'java';
const test = (p: Pattern, s: string) => {
  try {
    return new RegExp(patternFor(p, true), (p.flags ?? '').replace('g', '')).test(s);
  } catch {
    return false;
  }
};

function Card({ p, whole, lang, hit }: { p: Pattern; whole: boolean; lang: Lang; hit: boolean | null }) {
  const src = patternFor(p, whole);
  const code = asCode(p, whole, lang);
  return (
    <li className={`card flex flex-col gap-2 p-3.5 ${hit ? 'ring-2 ring-accent' : ''}`} data-pattern={p.id}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="m-0 text-[14.5px] font-semibold text-ink">{p.name}</h3>
        {hit ? (
          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-accent-strong" data-hit>
            Fits
          </span>
        ) : (
          <span className="shrink-0 text-[11px] font-medium text-muted">{p.group}</span>
        )}
      </div>
      {p.note && <p className="m-0 text-[12.5px] text-ink2">{p.note}</p>}
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 max-h-[96px] overflow-auto rounded-lg bg-surface2 px-2.5 py-1.5 font-mono text-[12.5px] break-all text-ink" data-code>
          {code}
        </code>
        <CopyBtn small text={() => code} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
        {p.good.map((g) => (
          <span key={g} className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-ink" title="Matches">✓ {g.replace(/\n/g, '⏎')}</span>
        ))}
        {p.bad.map((b) => (
          <span key={b} className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-muted line-through decoration-muted/60" title="Doesn't match">✗ {b || '(empty)'}</span>
        ))}
        <a
          className="ml-auto text-[12.5px] font-medium text-accent-strong underline"
          href={`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}tools/regex-tester/`}
          onClick={() => keepPattern(src, p.flags ?? (whole ? '' : 'g'))}
        >
          Try in Regex Tester
        </a>
      </div>
    </li>
  );
}

export default function RegexPatterns() {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string>('All');
  const [whole, setWhole] = useState(true);
  const [lang, setLang] = useState<Lang>('js');
  const [sample, setSample] = useState('');
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = PATTERNS.filter((p) => (group === 'All' || p.group === group) && words.every((w) => `${p.name} ${p.note ?? ''} ${p.group}`.toLowerCase().includes(w)));
    if (!sample.trim()) return shown.map((p) => ({ p, hit: null as boolean | null }));
    return shown.map((p) => ({ p, hit: test(p, sample.trim()) })).sort((a, b) => Number(b.hit) - Number(a.hit));
  }, [q, group, sample]);
  return (
    <ToolLayout
      mainLabel="Patterns"
      panelTitle="Options"
      panel={
        <>
          <Check label="Whole value only (^…$)" checked={whole} onChange={setWhole} />
          <Segmented label="Write for" name="rp-lang" columns={3} value={lang} onChange={setLang} options={[{ value: 'js', label: 'JavaScript' }, { value: 'python', label: 'Python' }, { value: 'php', label: 'PHP' }, { value: 'go', label: 'Go' }, { value: 'java', label: 'Java' }]} />
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="field" type="search" aria-label="Search patterns" placeholder="Search: email, date, IP…" value={q} onChange={(e) => setQ(e.target.value)} />
          <input className="field font-mono" aria-label="Which pattern fits this?" placeholder="Or paste a value to see which patterns fit it" value={sample} onChange={(e) => setSample(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
          {['All', ...GROUPS].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={`h-8 rounded-full border px-3 text-[13px] ${group === g ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <ul className="m-0 grid list-none gap-3 p-0 xl:grid-cols-2" aria-label="Patterns">
          {list.map(({ p, hit }) => (
            <Card key={p.id} p={p} whole={whole} lang={lang} hit={hit} />
          ))}
          {!list.length && <li className="text-sm text-muted">No pattern by that name.</li>}
        </ul>
      </div>
    </ToolLayout>
  );
}
