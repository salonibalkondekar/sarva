import { useMemo } from 'react';
import { Answer, CalcLayout, CopyBtn, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { bump, describeRange, fmt, parse, parseRange, satisfies, sortVersions, type Bump, type Ver } from '../../lib/dev/semver.ts';

interface S {
  mode: 'bump' | 'range' | 'sort';
  version: string;
  preid: string;
  range: string;
  list: string;
  pre: boolean;
  desc: boolean;
  dedupe: boolean;
}

const BUMPS: { k: Bump; label: string }[] = [
  { k: 'major', label: 'Major' },
  { k: 'minor', label: 'Minor' },
  { k: 'patch', label: 'Patch' },
  { k: 'premajor', label: 'Pre-major' },
  { k: 'preminor', label: 'Pre-minor' },
  { k: 'prepatch', label: 'Pre-patch' },
  { k: 'prerelease', label: 'Pre-release' },
  { k: 'release', label: 'Release it' },
];

const LIST = '1.0.0\n1.2.3\n1.2.10\n1.3.0-beta.1\n1.3.0\n1.10.0\n2.0.0-rc.1\n2.0.0\nv0.9.1';

function readList(text: string) {
  const ok: Ver[] = [];
  const bad: string[] = [];
  for (const line of text.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean)) {
    const p = parse(line);
    if (p.version) ok.push(p.version);
    else bad.push(line);
  }
  return { ok, bad };
}

function Bad({ list }: { list: string[] }) {
  return list.length ? (
    <p className="m-0 text-[13px] text-[var(--warn)]" data-invalid>
      Skipped, not valid SemVer: <span className="font-mono">{list.join(', ')}</span>
    </p>
  ) : null;
}

export default function SemverCalculator() {
  const [s, set, reset] = useSaved<S>('dev-semver-calc', { mode: 'bump', version: '1.4.2', preid: 'beta', range: '^1.2.3', list: LIST, pre: false, desc: true, dedupe: true });
  const v = parse(s.version);
  const range = useMemo(() => {
    try {
      const r = parseRange(s.range);
      return { r, d: describeRange(r), error: '' };
    } catch (e) {
      return { r: null, d: null, error: (e as Error).message };
    }
  }, [s.range]);
  const list = useMemo(() => readList(s.list), [s.list]);
  const sorted = useMemo(() => {
    let out = sortVersions(list.ok, s.desc);
    if (s.dedupe) out = out.filter((x, i) => out.findIndex((y) => fmt(y) === fmt(x)) === i);
    return out;
  }, [list, s.desc, s.dedupe]);
  const fits = range.r ? list.ok.map((x) => ({ v: x, ok: satisfies(x, range.r!, s.pre) })) : [];
  const best = sortVersions(fits.filter((f) => f.ok).map((f) => f.v), true)[0];
  const preid = s.preid.trim().replace(/[^0-9A-Za-z-]/g, '');

  const copy = s.mode === 'bump' ? undefined : s.mode === 'range' ? () => range.d?.comparators ?? '' : () => sorted.map((x) => x.raw).join('\n');
  return (
    <CalcLayout
      onReset={reset}
      copy={copy}
      copyLabel={s.mode === 'range' ? 'Copy comparators' : 'Copy list'}
      panel={
        <>
          <Segmented label="Work out" name="sv-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'bump', label: 'Bump' }, { value: 'range', label: 'Range' }, { value: 'sort', label: 'Sort' }]} />
          {s.mode === 'range' && <Check label="Let pre-releases match" checked={s.pre} onChange={(pre) => set({ pre })} />}
          {s.mode === 'sort' && (
            <>
              <Segmented label="Order" name="sv-order" value={s.desc ? 'desc' : 'asc'} onChange={(o) => set({ desc: o === 'desc' })} options={[{ value: 'desc', label: 'Newest first' }, { value: 'asc', label: 'Oldest first' }]} />
              <Check label="Drop repeats" checked={s.dedupe} onChange={(dedupe) => set({ dedupe })} />
            </>
          )}
        </>
      }
    >
      {s.mode === 'bump' && (
        <>
          <Inputs cols={2}>
            <TextIn label="Version" value={s.version} onChange={(version) => set({ version })} big mono error={s.version.trim() ? v.error : undefined} placeholder="1.4.2" />
            <TextIn label="Pre-release name" value={s.preid} onChange={(p) => set({ preid: p })} mono placeholder="beta, rc, alpha" hint="Leave empty for plain numbers (1.5.0-0)." />
          </Inputs>
          {v.version && (
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3" data-bumps>
              {BUMPS.filter((b) => b.k !== 'release' || v.version!.pre.length).map((b) => {
                const out = fmt(bump(v.version!, b.k, preid));
                const npm = `npm version ${b.k}${b.k.startsWith('pre') && preid ? ` --preid ${preid}` : ''}`;
                return (
                  <li key={b.k} className="card flex min-w-0 flex-col gap-1 p-3" data-bump={b.k}>
                    <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink2">
                      {b.label}
                      <span className="ml-auto">
                        <CopyBtn small label="Copy" text={() => out} />
                      </span>
                    </span>
                    <code className="truncate font-mono text-[18px] font-semibold text-ink" data-v title={out}>
                      {out}
                    </code>
                    <code className="truncate font-mono text-[11.5px] text-muted" title={npm}>
                      {b.k === 'release' ? 'drops the pre-release' : npm}
                    </code>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {s.mode === 'range' && (
        <>
          <Inputs cols={2}>
            <TextIn label="Range" value={s.range} onChange={(r) => set({ range: r })} big mono error={range.error || undefined} placeholder="^1.2.3" />
            <TextIn label="Versions to test" value={s.list} onChange={(l) => set({ list: l })} area rows={4} mono placeholder="One per line" />
          </Inputs>
          {range.d && (
            <Answer label="Allows" value={<span className="text-[clamp(1.2rem,2.2vw,1.6rem)]">{range.d.words}</span>} sub={<code className="font-mono" data-comparators>{range.d.comparators}</code>}>
              {list.ok.length > 0 && (
                <p className="m-0 mt-1 text-[13px] text-ink2" data-best>
                  {best ? (
                    <>
                      Highest that fits: <code className="font-mono font-semibold text-ink">{best.raw}</code>
                    </>
                  ) : (
                    'None of the versions fit.'
                  )}
                </p>
              )}
            </Answer>
          )}
          {range.d && fits.length > 0 && (
            <section className="card overflow-hidden">
              <ul className="m-0 grid list-none grid-cols-2 gap-px bg-line p-0 sm:grid-cols-3">
                {fits.map((f, i) => (
                  <li key={i} className="flex items-center gap-2 bg-surface px-3 py-1.5" data-fit={f.ok ? 'yes' : 'no'}>
                    <span className={f.ok ? 'text-accent-strong' : 'text-muted'} aria-hidden>
                      {f.ok ? '✓' : '✗'}
                    </span>
                    <code className={`truncate font-mono text-[13.5px] ${f.ok ? 'text-ink' : 'text-muted'}`}>{f.v.raw}</code>
                    {!f.ok && f.v.pre.length > 0 && !s.pre && range.r && satisfies(f.v, range.r, true) && <span className="ml-auto text-[11px] whitespace-nowrap text-muted">pre-release</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Bad list={list.bad} />
        </>
      )}

      {s.mode === 'sort' && (
        <>
          <Inputs cols={1}>
            <TextIn label="Versions" value={s.list} onChange={(l) => set({ list: l })} area rows={5} mono placeholder="One per line, or separated by commas" />
          </Inputs>
          {sorted.length > 0 && (
            <section className="card overflow-hidden">
              <div className="flex items-center border-b border-line px-3.5 py-2">
                <h2 className="m-0 text-[13px] font-semibold">
                  {s.desc ? 'Newest first' : 'Oldest first'} · {sorted.length}
                </h2>
              </div>
              <ol className="m-0 list-none divide-y divide-line p-0" data-sorted>
                {sorted.map((x, i) => (
                  <li key={i} className="flex items-baseline gap-3 px-3.5 py-1.5" data-item>
                    <span className="w-6 text-right text-xs tabular-nums text-muted">{i + 1}</span>
                    <code className="font-mono text-[14px]">{x.raw}</code>
                    {x.pre.length > 0 && <span className="text-[11px] text-muted">pre-release</span>}
                  </li>
                ))}
              </ol>
            </section>
          )}
          <Bad list={list.bad} />
        </>
      )}
    </CalcLayout>
  );
}
