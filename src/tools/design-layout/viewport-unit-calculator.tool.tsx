import { Answer, CalcLayout, NumInput, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { rd } from '../../lib/design/color.ts';
import { DEVICES, type Device } from '../../lib/design/layout.ts';

type VUnit = 'px' | 'vw' | 'vh' | 'vmin' | 'vmax' | 'svh' | 'lvh' | 'dvh';
const UNITS: VUnit[] = ['px', 'vw', 'vh', 'vmin', 'vmax', 'svh', 'lvh', 'dvh'];
/** px for 1 unit. dvh is the small height while the browser bars show. */
function per(u: VUnit, d: Device): number {
  const small = d.h - d.bars;
  switch (u) {
    case 'px':
      return 1;
    case 'vw':
      return d.w / 100;
    case 'vh':
    case 'lvh':
      return d.h / 100;
    case 'svh':
    case 'dvh':
      return small / 100;
    case 'vmin':
      return Math.min(d.w, d.h) / 100;
    case 'vmax':
      return Math.max(d.w, d.h) / 100;
  }
}
const START = { value: 50, unit: 'vw' as VUnit, device: 'iPhone', w: 1280, h: 800, bars: 0 };
const fmt = (v: number) => String(rd(v, 2));

export default function ViewportUnits() {
  const [s, set, reset] = useSaved('design-viewport', START);
  const custom: Device = { name: 'Your screen', w: s.w, h: s.h, bars: Math.min(s.bars, Math.max(0, s.h - 1)) };
  const d = s.device === custom.name ? custom : (DEVICES.find((x) => x.name === s.device) ?? DEVICES[1]);
  const ok = Number.isFinite(s.value) && d.w > 0 && d.h > 0;
  const px = ok ? s.value * per(s.unit, d) : NaN;
  const others = UNITS.filter((u) => u !== s.unit);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => others.map((u) => `${fmt(px / per(u, d))}${u}`).join('\n')}
      copyLabel="Copy all"
      panel={
        <>
          <PickGrid label="Screen" value={s.device} columns={1} options={[...DEVICES, custom].map((x) => ({ value: x.name, label: `${x.name} · ${x.w} × ${x.h}` }))} onChange={(device) => set({ device })} />
          {s.device === custom.name && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <NumInput label="Width" value={s.w} onChange={(w) => set({ w })} unit="px" min={1} />
                <NumInput label="Height" value={s.h} onChange={(h) => set({ h })} unit="px" min={1} />
              </div>
              <NumInput label="Browser bars that hide" value={s.bars} onChange={(bars) => set({ bars })} unit="px" min={0} />
            </>
          )}
        </>
      }
    >
      <section className="card flex flex-col gap-3 p-3.5">
        <NumInput big label="Value" value={s.value} onChange={(value) => set({ value })} />
        <Segmented label="Unit" name="vu-unit" columns={8} value={s.unit} options={UNITS.map((u) => ({ value: u, label: u }))} onChange={(unit) => set({ unit })} />
      </section>
      <Answer label={`On ${d.name} (${d.w} × ${d.h})`} value={ok ? `${fmt(px)}px` : '—'} sub={d.bars && (s.unit === 'dvh' || s.unit === 'svh' || s.unit === 'lvh' || s.unit === 'vh') ? `${fmt(s.value * (d.h - d.bars) / 100)}px with the browser bars showing, ${fmt((s.value * d.h) / 100)}px when they hide` : undefined} />
      <section className="grid gap-2 sm:grid-cols-4" data-results>
        {others.map((u) => (
          <div key={u} className="card px-3.5 py-2.5" data-unit={u}>
            <span className="text-[18px] font-semibold text-ink tabular-nums" data-v>
              {ok ? `${fmt(px / per(u, d))}${u}` : '—'}
            </span>
          </div>
        ))}
      </section>
      <section className="card overflow-hidden" data-table>
        <table className="w-full border-collapse text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-line text-left text-ink2">
              <th className="px-3.5 py-2 font-medium">Screen</th>
              <th className="px-3.5 py-2 font-medium">Size</th>
              <th className="px-3.5 py-2 text-right font-medium">
                {fmt(s.value)}
                {s.unit} is
              </th>
            </tr>
          </thead>
          <tbody>
            {DEVICES.map((x) => (
              <tr key={x.name} className={`border-b border-line last:border-0 ${x.name === d.name ? 'bg-accent-soft/50' : ''}`}>
                <td className="px-3.5 py-1.5">{x.name}</td>
                <td className="px-3.5 py-1.5 text-ink2">
                  {x.w} × {x.h}
                </td>
                <td className="px-3.5 py-1.5 text-right font-medium">{ok ? `${fmt(s.value * per(s.unit, x))}px` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </CalcLayout>
  );
}
