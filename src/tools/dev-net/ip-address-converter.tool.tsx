import { Answer, CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { bin, expand6, fmt, fmt4, fmt6, kindOf, NetError, readAny, reverseName, type Addr } from '../../lib/dev/net.ts';
import { CopyRows } from './common.tsx';

function read(t: string): { a?: Addr; error?: string } {
  if (!t.trim()) return {};
  try {
    return { a: readAny(t) };
  } catch (e) {
    return { error: e instanceof NetError ? e.message : 'Can’t read that address.' };
  }
}

function forms(a: Addr): [string, string, string][] {
  if (a.v === 4) {
    const octets = fmt4(a.n).split('.').map(Number);
    return [
      ['Dotted', fmt4(a.n), 'dotted'],
      ['Number', a.n.toString(), 'int'],
      ['Hex', '0x' + a.n.toString(16).toUpperCase().padStart(8, '0'), 'hex'],
      ['Dotted hex', octets.map((o) => '0x' + o.toString(16).toUpperCase().padStart(2, '0')).join('.'), 'dothex'],
      ['Dotted octal', octets.map((o) => '0' + o.toString(8)).join('.'), 'octal'],
      ['Binary', bin(4, a.n), 'binary'],
      ['IPv4-mapped IPv6', `::ffff:${fmt4(a.n)}`, 'mapped'],
      ['Same, in hex', fmt6((0xffffn << 32n) | a.n), 'mappedhex'],
      ['6to4 prefix', `${fmt6((0x2002n << 112n) | (a.n << 80n))}/48`, '6to4'],
      ['Reverse DNS', reverseName(4, a.n), 'ptr'],
    ];
  }
  const out: [string, string, string][] = [
    ['Short', fmt6(a.n), 'short'],
    ['Full', expand6(a.n), 'full'],
    ['Number', a.n.toString(), 'int'],
    ['Hex', '0x' + a.n.toString(16).padStart(32, '0'), 'hex'],
    ['Binary', bin(6, a.n), 'binary'],
    ['Reverse DNS', reverseName(6, a.n), 'ptr'],
  ];
  // the IPv4 address hidden inside mapped and 6to4 addresses
  if (a.n >> 32n === 0xffffn) out.push(['Holds IPv4', fmt4(a.n & 0xffffffffn), 'v4']);
  if (a.n >> 112n === 0x2002n) out.push(['Holds IPv4', fmt4((a.n >> 80n) & 0xffffffffn), 'v4']);
  return out;
}

export default function IpAddressConverter() {
  const [s, set, reset] = useSaved('dev-ip-convert', { text: '192.168.1.10' });
  const { a, error } = read(s.text);
  return (
    <CalcLayout onReset={reset} copy={a ? () => fmt(a) : undefined} copyLabel="Copy address">
      <Inputs cols={1}>
        <TextIn label="IP address" value={s.text} onChange={(text) => set({ text })} big mono error={error} placeholder="192.168.1.10, 3232235786, 0xC0A8010A or 2001:db8::1" />
      </Inputs>
      {a && (
        <>
          <Answer label={`IPv${a.v}`} value={<span className="font-mono text-[clamp(1.2rem,2.4vw,1.8rem)]" data-addr>{fmt(a)}</span>} sub={<span data-kind>{kindOf(a)}</span>} />
          <CopyRows rows={forms(a)} />
        </>
      )}
    </CalcLayout>
  );
}
