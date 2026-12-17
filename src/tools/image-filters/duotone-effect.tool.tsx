import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

const PAIRS: [string, string, string][] = [
  ['Night', '#1e1b4b', '#f472b6'],
  ['Ocean', '#0c2340', '#5eead4'],
  ['Sunset', '#4a044e', '#fdba74'],
  ['Forest', '#052e16', '#bef264'],
  ['Mono', '#111111', '#f5f5f5'],
  ['Teal', '#06302c', '#99f6e4'],
];

export default function Duotone() {
  return (
    <SingleImageTool
      dropTitle="Drop an image for a two-colour duotone look"
      initial={{ dark: PAIRS[0][1], light: PAIRS[0][2], contrast: 0, amount: 100 }}
      panel={({ s, set }) => (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink2">Presets</span>
            <div className="grid grid-cols-3 gap-1.5">
              {PAIRS.map(([name, a, b]) => (
                <button key={name} type="button" aria-label={name} title={name} onClick={() => set({ dark: a, light: b })} className={`h-8 rounded-md border ${s.dark === a && s.light === b ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'border-line'}`} style={{ background: `linear-gradient(90deg, ${a}, ${b})` }} />
              ))}
            </div>
          </div>
          <ColorField label="Shadows" value={s.dark} onChange={(dark) => set({ dark })} />
          <ColorField label="Highlights" value={s.light} onChange={(light) => set({ light })} />
          <Slider label="Contrast" value={s.contrast} min={-50} max={80} onChange={(contrast) => set({ contrast })} />
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
        </>
      )}
      outName={(b) => `${b} (duotone)`}
      render={(src, s) => fx.apply(src, (i) => { const o = fx.copy(i); if (s.contrast) fx.adjust(i, { contrast: s.contrast }); fx.duotone(i, s.dark, s.light); return fx.mix(o, i, s.amount / 100); })}
    />
  );
}
