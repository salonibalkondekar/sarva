import { useMemo } from 'react';
import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtN, mergeRanges, NetError, netText, parseRange, plural, rangeToCidrs, type Net, type V } from '../../lib/dev/net.ts';

interface S {
  text: string;
  mode: 'each' | 'merge';
}

interface Row {
  line: string;
  error?: string;
  v?: V;
  start?: bigint;
  end?: bigint;
  cidrs?: Net[];
}

export default function IpRangeToCidr() {
  const [s, set, reset] = useSaved<S>('dev-range-cidr', { text: '192.168.1.10 - 192.168.1.100\n10.0.0.0 - 10.0.3.255\n172.16.5.0/23', mode: 'each' });
  const rows = useMemo<Row[]>(
    () =>
      s.text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          try {
            const r = parseRange(line);
            return { line, ...r, cidrs: rangeToCidrs(r.v, r.start, r.end) };
          } catch (e) {
            return { line, error: e instanceof NetError ? e.message : 'Can’t read this line.' };
          }
        }),
    [s.text],
  );
  const good = rows.filter((r) => r.cidrs);
  const merged = useMemo(() => (s.mode === 'merge' ? mergeRanges(good.map((r) => ({ v: r.v!, start: r.start!, end: r.end! }))) : []), [s.mode, good]);
  const all = s.mode === 'merge' ? merged : good.flatMap((r) => r.cidrs!);
  const total = (s.mode === 'merge' ? merged : all).reduce((a, n) => a + (1n << BigInt((n.v === 4 ? 32 : 128) - n.prefix)), 0n);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => all.map(netText).join('\n')}
      copyLabel="Copy CIDRs"
      panel={<Segmented label="Show" name="rc-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'each', label: 'Line by line' }, { value: 'merge', label: 'Merged' }]} />}
    >
      <Inputs cols={1}>
        <TextIn label="Ranges" value={s.text} onChange={(text) => set({ text })} area rows={4} mono placeholder={'10.0.0.5 - 10.0.0.40\n10.0.1.0/24\n2001:db8::1 - 2001:db8::ff'} />
      </Inputs>
      {all.length > 0 && <Answer label={s.mode === 'merge' ? 'Merged into' : 'Written as'} value={`${all.length} CIDR block${all.length === 1 ? '' : 's'}`} sub={`${plural(total)} addresses in all`} />}
      {s.mode === 'each' ? (
        rows.map((r, i) => (
          <section key={i} className="card overflow-hidden" data-range={i}>
            <div className="flex items-baseline gap-2 border-b border-line px-3.5 py-2 text-[13px]">
              <span className="font-mono font-medium">{r.line}</span>
              {r.cidrs && r.start !== undefined && (
                <span className="ml-auto text-xs text-muted">
                  {fmtN(r.v!, r.start)} – {fmtN(r.v!, r.end!)} · {plural(r.end! - r.start + 1n)}
                </span>
              )}
            </div>
            {r.error ? (
              <p className="m-0 px-3.5 py-2 text-[13px] text-danger">{r.error}</p>
            ) : (
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-3 pt-2.5">
                {r.cidrs!.map((n) => (
                  <li key={netText(n)} className="rounded-md bg-surface2 px-2 py-0.5 font-mono text-[13px]" data-cidr>
                    {netText(n)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))
      ) : (
        <section className="card p-3" data-merged>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {merged.map((n) => (
              <li key={netText(n)} className="rounded-md bg-surface2 px-2 py-0.5 font-mono text-[13px]" data-cidr>
                {netText(n)}
              </li>
            ))}
          </ul>
          {rows.some((r) => r.error) && <p className="m-0 mt-2 text-[13px] text-danger">Skipped: {rows.filter((r) => r.error).map((r) => r.line).join(', ')}</p>}
        </section>
      )}
    </CalcLayout>
  );
}
