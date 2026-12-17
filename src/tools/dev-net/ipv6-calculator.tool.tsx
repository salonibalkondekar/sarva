import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import { eui64, expand6, fmt6, info, kindOf, maskOf, NetError, netText, parseNet, plural, pow2, reverseName, type Net } from '../../lib/dev/net.ts';
import { CopyRows } from './common.tsx';

function read(t: string): { x?: Net; error?: string } {
  if (!t.trim()) return {};
  try {
    const x = parseNet(t, 64);
    if (x.v !== 6) return { error: 'That’s an IPv4 address. Use the Subnet Calculator for IPv4.' };
    return { x };
  } catch (e) {
    return { error: e instanceof NetError ? e.message : 'That isn’t an IPv6 address.' };
  }
}

export default function Ipv6Calculator() {
  const [s, set, reset] = useSaved('dev-ipv6', { text: '2001:db8:abcd:12::8a2e:370:7334/56', mac: '' });
  const { x, error } = read(s.text);
  const addr = s.text.trim().split('/')[0];
  let mac: { value?: string; error?: string } = {};
  if (x && s.mac.trim()) {
    try {
      // the interface ID fills the lower 64 bits of the first /64 in this network
      mac = { value: fmt6((x.n & maskOf(6, 64)) | eui64(s.mac)) };
    } catch (e) {
      mac = { error: (e as Error).message };
    }
  }
  const i = x && info(x);
  return (
    <CalcLayout
      onReset={reset}
      copy={x ? () => netText(x) : undefined}
      copyLabel="Copy network"
      panel={x && <Slider label="Prefix" value={x.prefix} onChange={(p) => set({ text: `${addr}/${p}` })} min={0} max={128} format={(v) => `/${v}`} />}
    >
      <Inputs cols={1}>
        <TextIn label="IPv6 address and prefix" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="2001:db8::1/64" />
      </Inputs>
      {x && i && (
        <>
          <Answer label="Network" value={<span className="font-mono text-[clamp(1.2rem,2.4vw,1.8rem)]" data-cidr>{netText(x)}</span>} sub={<span data-count>{pow2(6, x.prefix)} addresses{x.prefix <= 64 ? ` · ${plural(1n << BigInt(64 - x.prefix))} /64 subnet${x.prefix === 64 ? '' : 's'}` : ''}</span>} />
          <CopyRows
            rows={[
              ['Address, short', fmt6(x.given), 'short'],
              ['Address, full', expand6(x.given), 'full'],
              ['First address', fmt6(i.first), 'first'],
              ['Last address', fmt6(i.last), 'last'],
              ['Addresses', plural(i.total), 'total'],
              ['Kind', kindOf({ v: 6, n: x.given }), 'kind'],
              ['Reverse zone', reverseName(6, x.n, x.prefix - (x.prefix % 4)), 'reverse'],
              ['Reverse name', reverseName(6, x.given), 'ptr'],
            ]}
          />
          <section className="card flex flex-col gap-2 p-3.5">
            <TextIn label="Address from a MAC (EUI-64)" value={s.mac} onChange={(m) => set({ mac: m })} mono error={mac.error} placeholder="00:1a:2b:3c:4d:5e" />
            {mac.value && (
              <code className="font-mono text-[14px]" data-eui>
                {mac.value}
              </code>
            )}
          </section>
        </>
      )}
    </CalcLayout>
  );
}
