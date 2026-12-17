import { useEffect, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import GeneratorTool, { FreqField, type GenApi } from '../../ui/media/GeneratorTool.tsx';
import { sweep, sweepFreq, sweepLength, type SweepS } from '../../lib/media/synth.ts';
import { WaveField, hz } from './shared.tsx';

/** The frequency being played right now. */
function Now({ api }: { api: GenApi<SweepS> }) {
  const [f, setF] = useState<number | null>(null);
  useEffect(() => {
    if (!api.playing) return setF(null);
    let raf = 0;
    const tick = () => {
      const t = api.position();
      setF(t < 0 ? null : sweepFreq(api.s, Math.max(0, t)));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [api.playing, api.s]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = api.s;
  return (
    <p className="m-0 tabular-nums">
      <span className="h-display text-3xl font-semibold" data-readout>{f === null ? `${hz(s.from)} → ${hz(s.to)}` : hz(f)}</span>
      <span className="block text-sm text-muted">{s.scale === 'log' ? 'Even steps per octave' : 'Even steps in Hz'} · {sweepLength(s)} s</span>
    </p>
  );
}

export default function FrequencySweep() {
  return (
    <GeneratorTool<SweepS>
      initial={{ from: 20, to: 20000, secs: 10, scale: 'log', wave: 'sine', back: false }}
      make={sweep}
      length={sweepLength}
      mono={() => true}
      label="Sweep wave"
      name={(s) => `Sweep ${Math.round(s.from)}-${Math.round(s.to)} Hz`}
      display={(api) => <Now api={api} />}
      panel={({ s, set }) => (
        <>
          <FreqField label="From" value={s.from} onChange={(from) => set({ from })} />
          <FreqField label="To" value={s.to} onChange={(to) => set({ to })} />
          <NumberField label="Sweep time" unit="s" min={0.5} max={600} step={0.5} value={s.secs} onChange={(secs) => set({ secs: Math.max(0.5, secs) })} />
          <Segmented label="Steps" name="scale" value={s.scale} onChange={(scale) => set({ scale })} options={[{ value: 'log', label: 'Per octave' }, { value: 'linear', label: 'Straight' }]} />
          <WaveField value={s.wave} onChange={(wave) => set({ wave })} />
          <Check label="Sweep back again" checked={s.back} onChange={(back) => set({ back })} />
        </>
      )}
    />
  );
}
