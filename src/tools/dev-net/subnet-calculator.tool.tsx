import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import { bin, BITS, class4, fmtN, info, kindOf, maskOf, NetError, netText, parseNet, plural, reverseName, sizeOf, type Net } from '../../lib/dev/net.ts';
import { Bits, CopyRows } from './common.tsx';

function read(t: string): { x?: Net; error?: string } {
  try {
    return { x: parseNet(t, t.includes(':') ? 64 : 24) };
  } catch (e) {
    return { error: e instanceof NetError ? e.message : 'That isn’t an address.' };
  }
}

export default function SubnetCalculator() {
  const [s, set, reset] = useSaved('dev-subnet', { text: '192.168.10.77/26' });
  const { x, error } = read(s.text);
  const i = x && info(x);
  const addr = s.text.trim().split(/[\s/]/)[0];
  const setPrefix = (p: number) => x && set({ text: `${addr}/${p}` });
  const hop = (dir: 1 | -1) => {
    if (!x) return;
    const size = sizeOf(x.v, x.prefix);
    const n = x.n + (dir > 0 ? size : -size);
    if (n >= 0n && n < 1n << BigInt(BITS(x.v))) set({ text: `${fmtN(x.v, n)}/${x.prefix}` });
  };
  const rows: [string, string, string][] = [];
  if (x && i) {
    rows.push(['Network', fmtN(x.v, x.n), 'network']);
    if (x.v === 4) rows.push(['Broadcast', x.prefix <= 30 ? fmtN(4, i.last) : '—', 'broadcast']);
    else rows.push(['Last address', fmtN(6, i.last), 'last']);
    rows.push(['Usable hosts', i.hosts === i.total ? `${fmtN(x.v, i.firstHost)} – ${fmtN(x.v, i.lastHost)}` : `${fmtN(x.v, i.firstHost)} – ${fmtN(x.v, i.lastHost)}`, 'hosts']);
    if (x.v === 4) {
      rows.push(['Netmask', fmtN(4, maskOf(4, x.prefix)), 'mask']);
      rows.push(['Wildcard', fmtN(4, maskOf(4, x.prefix) ^ 0xffffffffn), 'wildcard']);
      rows.push(['Class', class4(x.given), 'class']);
    }
    rows.push(['Kind', kindOf({ v: x.v, n: x.given }), 'kind']);
    rows.push(['Reverse zone', reverseName(x.v, x.n, x.prefix), 'reverse']);
  }
  return (
    <CalcLayout
      onReset={reset}
      copy={x ? () => netText(x) : undefined}
      copyLabel="Copy CIDR"
      panel={
        x && (
          <>
            <Slider label="Prefix" value={x.prefix} onChange={setPrefix} min={0} max={BITS(x.v)} format={(v) => `/${v}`} />
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" className="btn h-9 justify-center border-line-strong" onClick={() => hop(-1)}>
                ← Previous
              </button>
              <button type="button" className="btn h-9 justify-center border-line-strong" onClick={() => hop(1)}>
                Next →
              </button>
            </div>
          </>
        )
      }
    >
      <Inputs cols={1}>
        <TextIn label="Address and prefix" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="192.168.1.0/24 or 10.0.0.5 255.255.255.0" />
      </Inputs>
      {x && i && (
        <>
          <Answer label={`${x.v === 4 ? 'IPv4' : 'IPv6'} network`} value={<span className="font-mono" data-cidr>{netText(x)}</span>} sub={<span data-count>{plural(i.hosts)} usable {i.hosts === 1n ? 'address' : 'addresses'}{i.total !== i.hosts ? ` of ${plural(i.total)}` : ''}</span>} />
          <CopyRows rows={rows} />
          {x.v === 4 && (
            <section className="card flex flex-col gap-1 px-3.5 py-2.5">
              <span className="text-[12px] text-muted">Address in binary: network bits, then host bits</span>
              <Bits bits={bin(4, x.given)} prefix={x.prefix} sep="." />
            </section>
          )}
        </>
      )}
    </CalcLayout>
  );
}
