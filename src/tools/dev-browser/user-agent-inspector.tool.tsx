import { useEffect, useMemo, useState } from 'react';
import { Answer, CalcLayout, PickGrid, Schedule, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { named, parseUA, SAMPLES, summary, type UaInfo } from '../../lib/dev/useragent.ts';
import { CopyRows } from '../dev-net/common.tsx';
import { clientHints, type Hints } from './common.tsx';

const mine = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);

function deviceText(u: UaInfo): string {
  const d = u.device;
  return [d.type, [d.vendor, d.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
}

function rows(u: UaInfo): [string, string, string][] {
  const out: [string, string, string][] = [];
  if (u.bot) out.push(['Bot', `${u.bot.name} (${u.bot.kind})`, 'bot']);
  if (u.tool) out.push(['Tool', named(u.tool), 'tool']);
  if (u.browser) out.push(['Browser', named(u.browser), 'browser']);
  if (u.engine) out.push(['Engine', named(u.engine), 'engine']);
  out.push(['System', u.os ? named(u.os) : 'Not stated', 'os']);
  out.push(['Device', deviceText(u), 'device']);
  if (u.cpu) out.push(['Processor', u.cpu, 'cpu']);
  return out;
}

function hintRows(h: Hints): [string, string, string][] {
  return [
    ['Brands', h.brands, 'brands'],
    ['Full version', h.full, 'full'],
    ['System', h.system, 'system'],
    ['Processor', h.cpu, 'arch'],
    ['Model', h.model || '(not shared)', 'model'],
    ['Mobile', h.mobile ? 'Yes' : 'No', 'mobile'],
  ].filter((r) => r[1]) as [string, string, string][];
}

function Many({ lines }: { lines: string[] }) {
  const groups = useMemo(() => {
    const m = new Map<string, { seen: string; device: string; n: number }>();
    for (const l of lines) {
      const u = parseUA(l);
      const seen = summary(u);
      const device = u.device.type;
      const k = `${seen}\u0000${device}`;
      const g = m.get(k) ?? { seen, device, n: 0 };
      g.n++;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [lines]);
  const pct = (n: number) => `${((n / lines.length) * 100).toFixed(1)}%`;
  return (
    <Schedule
      title={`${lines.length.toLocaleString()} user agents, ${groups.length.toLocaleString()} kinds`}
      head={['Seen as', 'Device', 'Count', 'Share']}
      rows={groups.map((g) => [g.seen, g.device, g.n.toLocaleString(), pct(g.n)])}
      csv={() => groups.map((g) => [g.seen, g.device, g.n, +((g.n / lines.length) * 100).toFixed(2)])}
      csvHead={['Seen as', 'Device', 'Count', 'Share %']}
      name="user-agents.csv"
    />
  );
}

export default function UserAgentInspector() {
  const [s, set, reset] = useSaved('dev-ua', { text: '' });
  useEffect(() => {
    if (!s.text) set({ text: mine() });
    // only when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lines = s.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const one = lines.length === 1 ? lines[0] : '';
  const u = one ? parseUA(one) : null;
  const isMine = !!one && one === mine();
  const [hints, setHints] = useState<Hints | null | undefined>(undefined);
  useEffect(() => {
    if (isMine && hints === undefined) clientHints().then(setHints);
  }, [isMine, hints]);
  const sample = SAMPLES.find((x) => x.ua === one)?.label ?? '';

  return (
    <CalcLayout
      onReset={() => {
        reset();
        set({ text: mine() });
      }}
      actions={
        !isMine && (
          <button type="button" className="btn" onClick={() => set({ text: mine() })}>
            Use mine
          </button>
        )
      }
      copy={u ? () => [`User agent: ${one}`, ...rows(u).map(([k, v]) => `${k}: ${v}`)].join('\n') : undefined}
      copyLabel="Copy details"
      panel={<PickGrid label="Examples" value={sample} options={SAMPLES.map((x) => ({ value: x.label, label: x.label }))} onChange={(l) => set({ text: SAMPLES.find((x) => x.label === l)!.ua })} />}
    >
      <TextIn label={lines.length > 1 ? 'User agents, one per line' : 'User agent'} value={s.text} onChange={(text) => set({ text })} area rows={lines.length > 1 ? 6 : 3} mono placeholder="Paste a User-Agent header, or many lines from a log" />
      {u && (
        <>
          <Answer label={isMine ? 'Your browser' : u.bot ? 'Bot' : u.tool ? 'Not a browser' : 'Browser'} value={<span data-summary>{isMine && hints?.system ? `${summary({ ...u, os: null })} on ${hints.system}` : summary(u)}</span>} sub={<span data-sub>{u.bot ? u.bot.kind : deviceText(u)}</span>} />
          <CopyRows rows={rows(u)} />
          {u.notes.length > 0 && (
            <section className="card px-3.5 py-2.5" data-notes>
              <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[13px] text-ink2">
                {u.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          )}
          {isMine && hints && <CopyRows title="What this browser says in client hints" rows={hintRows(hints)} />}
          {isMine && hints === null && (
            <p className="m-0 px-1 text-[13px] text-muted" data-nohints>
              This browser doesn’t share client hints, so the string above is all a website gets.
            </p>
          )}
        </>
      )}
      {lines.length > 1 && <Many lines={lines} />}
    </CalcLayout>
  );
}
