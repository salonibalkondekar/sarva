import { Answer, CalcLayout, Inputs, PickGrid, Rows, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { bump, compare, fmt, parse, whyOrder } from '../../lib/dev/semver.ts';

const TRY = [
  { value: '1.4.2', label: '1.4.2' },
  { value: '2.0.0-beta.3', label: '2.0.0-beta.3' },
  { value: '1.0.0-rc.1+build.42', label: '1.0.0-rc.1+build.42' },
  { value: 'v3.4.5', label: 'v3.4.5' },
];

export default function SemverParser() {
  const [s, set, reset] = useSaved('dev-semver-parse', { text: '2.0.0-beta.3+exp.sha.5114f85', other: '2.0.0' });
  const a = parse(s.text);
  const b = s.other.trim() ? parse(s.other) : null;
  const v = a.version;
  const order = v && b?.version ? compare(v, b.version) : null;
  return (
    <CalcLayout
      onReset={reset}
      copy={v ? () => fmt(v) : undefined}
      copyLabel="Copy version"
      panel={<PickGrid label="Try" value={TRY.some((t) => t.value === s.text) ? s.text : ''} onChange={(text) => set({ text })} options={TRY} columns={1} />}
    >
      <Inputs cols={2}>
        <TextIn label="Version" value={s.text} onChange={(text) => set({ text })} big mono error={s.text.trim() ? a.error : undefined} placeholder="1.4.2" />
        <TextIn label="Compare with" value={s.other} onChange={(other) => set({ other })} mono error={b?.error} placeholder="Another version" />
      </Inputs>
      {v && (
        <>
          <Answer
            label={v.pre.length ? 'Valid pre-release' : 'Valid release'}
            tone="good"
            value={<span className="font-mono">{fmt(v)}</span>}
            sub={a.cleaned ? `Read without the leading “${s.text.trim().slice(0, s.text.trim().length - a.cleaned.length).trim()}”. SemVer itself has no v; tags often do.` : v.major === 0 ? 'Major 0 means early work: anything may change in any release.' : undefined}
          />
          <Rows
            title="Parts"
            rows={[
              ['Major', <span data-part="major">{v.major}</span>, 'major'],
              ['Minor', <span data-part="minor">{v.minor}</span>, 'minor'],
              ['Patch', <span data-part="patch">{v.patch}</span>, 'patch'],
              ['Pre-release', <span data-part="pre" className="font-mono">{v.pre.length ? v.pre.join(' · ') : '—'}</span>, 'pre'],
              ['Build', <span data-part="build" className="font-mono">{v.build.length ? `${v.build.join(' · ')} (not used for ordering)` : '—'}</span>, 'build'],
            ]}
          />
          {b?.version && order !== null && (
            <section className="card flex flex-col gap-1 p-4" data-order={order < 0 ? 'older' : order > 0 ? 'newer' : 'same'}>
              <p className="m-0 text-[16px] font-semibold">
                <code className="font-mono">{fmt(v)}</code> {order < 0 ? 'is older than' : order > 0 ? 'is newer than' : 'ranks the same as'} <code className="font-mono">{fmt(b.version)}</code>
              </p>
              <p className="m-0 text-[13px] text-ink2" data-why>{whyOrder(v, b.version)}</p>
            </section>
          )}
          <Rows
            title="Next versions"
            rows={
              v.pre.length
                ? [
                    ['Release', <code className="font-mono" data-next="release">{fmt(bump(v, 'release'))}</code>, 'release'],
                    ['Next pre-release', <code className="font-mono" data-next="prerelease">{fmt(bump(v, 'prerelease'))}</code>, 'prerelease'],
                  ]
                : (['major', 'minor', 'patch'] as const).map((k) => [`Next ${k}`, <code className="font-mono" data-next={k}>{fmt(bump(v, k))}</code>, k])
            }
          />
        </>
      )}
    </CalcLayout>
  );
}
