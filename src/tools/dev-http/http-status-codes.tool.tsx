import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { STATUS_GROUPS, STATUSES, type Status } from '../../lib/dev/httpref.ts';

const CHIPS = ['All', '1xx', '2xx', '3xx', '4xx', '5xx', 'Unofficial'] as const;
type Chip = (typeof CHIPS)[number];
const toneOf = (c: number) => (c < 200 ? 'text-ink2' : c < 300 ? 'text-accent-strong' : c < 400 ? 'text-[#2563eb]' : c < 500 ? 'text-[var(--warn)]' : 'text-danger');

function Tags({ s }: { s: Status }) {
  const tags = [s.unofficial && `${s.unofficial} only`, s.cacheable && 'cached by default', s.retry && 'worth retrying'].filter(Boolean) as string[];
  return tags.length ? (
    <span className="flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t} className="rounded bg-surface2 px-1.5 py-px text-[11px] font-medium text-muted">
          {t}
        </span>
      ))}
    </span>
  ) : null;
}

export default function HttpStatusCodes() {
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<Chip>('All');
  const exact = /^\d{3}$/.test(q.trim()) ? STATUSES.find((s) => s.code === Number(q.trim())) : undefined;
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return STATUSES.filter((s) => {
      if (chip === 'Unofficial' ? !s.unofficial : chip !== 'All' && (String(s.code)[0] !== chip[0] || s.unofficial)) return false;
      const hay = `${s.code} ${s.name} ${s.text} ${s.unofficial ?? ''}`.toLowerCase();
      return words.every((w) => (/^\d+$/.test(w) ? String(s.code).startsWith(w) : hay.includes(w)));
    });
  }, [q, chip]);
  const groups = exact ? [] : [...new Set(list.map((s) => Math.floor(s.code / 100)))];
  return (
    <ToolLayout mainLabel="Status codes">
      <div className="flex flex-col gap-3">
        <input className="field h-11 text-[15px]" type="search" aria-label="Search status codes" placeholder="A code like 404, or words like “too many”" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
          {CHIPS.map((c) => (
            <button key={c} type="button" aria-pressed={chip === c} className={`h-8 rounded-full border px-3 text-[13px] ${chip === c ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setChip(c)}>
              {c}
            </button>
          ))}
        </div>
        {exact && (
          <section className="card flex flex-col gap-2 p-4" data-exact>
            <div className="flex items-baseline gap-3">
              <span className={`h-display text-[2.4rem] leading-none font-semibold ${toneOf(exact.code)}`}>{exact.code}</span>
              <span className="text-[20px] font-semibold">{exact.name}</span>
              <span className="ml-auto">
                <CopyBtn small text={() => `${exact.code} ${exact.name}`} />
              </span>
            </div>
            <p className="m-0 text-[14.5px] text-ink">{exact.text}</p>
            <p className="m-0 text-[13px] text-muted">
              {STATUS_GROUPS[Math.floor(exact.code / 100)].name}: {STATUS_GROUPS[Math.floor(exact.code / 100)].text}
            </p>
            <Tags s={exact} />
          </section>
        )}
        {groups.map((g) => (
          <section key={g} className="card overflow-hidden" data-group={`${g}xx`}>
            <div className="flex items-baseline gap-2 border-b border-line px-3.5 py-2">
              <h2 className="m-0 text-[13px] font-semibold">
                {g}xx · {STATUS_GROUPS[g].name}
              </h2>
              <span className="text-xs text-muted">{STATUS_GROUPS[g].text}</span>
            </div>
            <ul className="m-0 list-none divide-y divide-line p-0">
              {list
                .filter((s) => Math.floor(s.code / 100) === g)
                .map((s) => (
                  <li key={s.code} className="flex gap-3 px-3.5 py-2" data-code={s.code}>
                    <span className={`w-10 flex-none font-mono text-[15px] font-semibold ${toneOf(s.code)}`}>{s.code}</span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[14px] font-semibold">{s.name}</span>
                      <span className="text-[13px] text-ink2">{s.text}</span>
                      <Tags s={s} />
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))}
        {!list.length && <p className="m-0 text-sm text-muted">No status code matches that.</p>}
      </div>
    </ToolLayout>
  );
}
