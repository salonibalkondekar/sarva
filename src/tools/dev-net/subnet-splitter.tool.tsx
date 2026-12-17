import { useMemo } from 'react';
import { Answer, CalcLayout, Inputs, Schedule, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { BITS, fmtN, info, NetError, netText, parseNet, plural, splitByHosts, splitEqual, type Net } from '../../lib/dev/net.ts';

interface S {
  text: string;
  mode: 'equal' | 'hosts';
  by: 'prefix' | 'count';
  prefix: number;
  count: number;
  needs: string;
}

const SHOWN = 1024;

function hostRange(x: Net) {
  const i = info(x);
  return `${fmtN(x.v, i.firstHost)} – ${fmtN(x.v, i.lastHost)}`;
}

export default function SubnetSplitter() {
  const [s, set, reset] = useSaved<S>('dev-subnet-split', { text: '10.20.0.0/22', mode: 'equal', by: 'count', prefix: 24, count: 4, needs: 'Office 120\nWarehouse 60\nGuests 30\nCameras 12\nLink 2' });
  const res = useMemo(() => {
    try {
      const x = parseNet(s.text);
      const max = BITS(x.v);
      if (s.mode === 'equal') {
        const want = s.by === 'prefix' ? Math.max(x.prefix, Math.min(max, s.prefix)) : Math.min(max, x.prefix + Math.ceil(Math.log2(Math.max(1, s.count))));
        const r = splitEqual(x, want, SHOWN);
        return { x, ...r, prefix: want };
      }
      const wants = s.needs
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l, i) => {
          const m = /^(.*?)[\s,:=]*(\d+)\s*(hosts?)?$/i.exec(l);
          if (!m) throw new NetError(`Line ${i + 1}: end it with how many addresses it needs, like “Sales 50”.`);
          return { name: m[1].trim() || `Subnet ${i + 1}`, need: BigInt(m[2]) };
        });
      return { x, ...splitByHosts(x, wants) };
    } catch (e) {
      return { error: e instanceof NetError ? e.message : 'That isn’t a network.' };
    }
  }, [s]);

  const x = 'x' in res ? res.x : undefined;
  return (
    <CalcLayout
      onReset={reset}
      panel={
        <>
          <Segmented label="Split" name="ss-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'equal', label: 'Equal parts' }, { value: 'hosts', label: 'By size needed' }]} />
          {s.mode === 'equal' && x && (
            <>
              <Segmented label="Choose by" name="ss-by" value={s.by} onChange={(by) => set({ by })} options={[{ value: 'count', label: 'How many' }, { value: 'prefix', label: 'Prefix' }]} />
              {s.by === 'count' ? (
                <Slider label="Parts" value={Math.min(s.count, 4096)} onChange={(count) => set({ count })} min={2} max={Math.min(256, 2 ** Math.min(16, BITS(x.v) - x.prefix)) || 2} format={(v) => String(v)} />
              ) : (
                <Slider label="New prefix" value={Math.max(s.prefix, x.prefix)} onChange={(prefix) => set({ prefix })} min={x.prefix} max={BITS(x.v)} format={(v) => `/${v}`} />
              )}
            </>
          )}
        </>
      }
    >
      <Inputs cols={s.mode === 'hosts' ? 2 : 1}>
        <TextIn label="Network to split" value={s.text} onChange={(text) => set({ text })} big mono error={'error' in res ? res.error : undefined} placeholder="10.0.0.0/16" />
        {s.mode === 'hosts' && <TextIn label="Subnets needed" value={s.needs} onChange={(needs) => set({ needs })} area rows={5} placeholder={'Sales 50\nGuests 20'} />}
      </Inputs>
      {x && 'nets' in res && res.nets && (
        <>
          <Answer
            label={`${netText(x)} in ${plural(res.count)} parts`}
            value={<span className="font-mono" data-each>/{res.prefix}</span>}
            sub={`${plural(info(res.nets[0]).hosts)} usable addresses each${s.by === 'count' && res.count !== BigInt(s.count) ? ` · ${s.count} rounded up to ${plural(res.count)}, the next power of two` : ''}`}
          />
          <Schedule
            title={res.count > BigInt(res.nets.length) ? `First ${res.nets.length} of ${plural(res.count)}` : `${res.nets.length} subnets`}
            head={['#', 'Network', 'Usable range', x.v === 4 ? 'Broadcast' : 'Last']}
            rows={res.nets.map((n, i) => [String(i + 1), netText(n), hostRange(n), x.v === 4 && n.prefix <= 30 ? fmtN(4, info(n).last) : x.v === 4 ? '—' : fmtN(n.v, info(n).last)])}
            csv={() => res.nets.map((n, i) => [i + 1, netText(n), fmtN(n.v, info(n).firstHost), fmtN(n.v, info(n).lastHost), fmtN(n.v, info(n).last), Number(info(n).hosts)])}
            csvHead={['#', 'network', 'first_host', 'last_host', 'last_address', 'hosts']}
            name="subnets.csv"
          />
        </>
      )}
      {x && 'allocs' in res && res.allocs && (
        <>
          {res.allocs.some((a) => !a.net) && (
            <p className="m-0 text-[13px] text-danger" role="alert" data-nofit>
              Doesn’t fit: {res.allocs.filter((a) => !a.net).map((a) => a.name).join(', ')}. Use a bigger network or ask for fewer addresses.
            </p>
          )}
          <Schedule
            title={`${res.allocs.filter((a) => a.net).length} subnets, biggest first`}
            head={['Name', 'Needs', 'Network', 'Usable range', 'Spare']}
            rows={res.allocs.map((a) => (a.net ? [a.name, plural(a.need), netText(a.net), hostRange(a.net), plural(info(a.net).hosts - a.need)] : [a.name, plural(a.need), 'doesn’t fit', '', '']))}
            csv={() => res.allocs.map((a) => [a.name, Number(a.need), a.net ? netText(a.net) : '', a.net ? fmtN(a.net.v, info(a.net).firstHost) : '', a.net ? fmtN(a.net.v, info(a.net).lastHost) : ''])}
            csvHead={['name', 'needs', 'network', 'first_host', 'last_host']}
            name="subnets.csv"
          />
          {res.free.length > 0 && (
            <p className="m-0 text-[13px] text-ink2" data-free>
              Still free: <span className="font-mono">{res.free.map(netText).join(', ')}</span>
            </p>
          )}
        </>
      )}
    </CalcLayout>
  );
}
