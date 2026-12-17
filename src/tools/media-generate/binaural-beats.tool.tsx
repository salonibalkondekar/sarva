import Segmented from '../../ui/Segmented.tsx';
import { NumberField, Slider } from '../../ui/fields.tsx';
import GeneratorTool, { FreqField } from '../../ui/media/GeneratorTool.tsx';
import { binaural, type BinauralS } from '../../lib/media/synth.ts';
import { hz } from './shared.tsx';

const BANDS = [
  { value: 2, label: 'Delta' },
  { value: 6, label: 'Theta' },
  { value: 10, label: 'Alpha' },
  { value: 18, label: 'Beta' },
  { value: 40, label: 'Gamma' },
];

export default function BinauralBeats() {
  return (
    <GeneratorTool<BinauralS>
      initial={{ base: 200, beat: 10, bed: 0 }}
      make={binaural}
      length={() => null}
      mono={() => false}
      volume={-18}
      label="Left ear wave"
      name={(s) => `Binaural ${s.beat} Hz on ${Math.round(s.base)} Hz`}
      readout={(s) => (
        <p className="m-0 tabular-nums">
          <span className="h-display text-3xl font-semibold" data-readout>{s.beat} Hz beat</span>
          <span className="block text-sm text-muted">Left {hz(s.base - s.beat / 2)} · Right {hz(s.base + s.beat / 2)} · use headphones</span>
        </p>
      )}
      panel={({ s, set }) => (
        <>
          <Segmented label="Band" name="band" columns={5} value={BANDS.find((b) => b.value === s.beat)?.value ?? -1} onChange={(beat) => set({ beat })} options={BANDS} />
          <NumberField label="Beat" unit="Hz" min={0.5} max={50} step={0.5} value={s.beat} onChange={(beat) => set({ beat: Math.max(0.5, beat) })} />
          <FreqField label="Base tone" min={60} max={1000} value={s.base} onChange={(base) => set({ base })} />
          <Slider label="Soft noise underneath" value={Math.round(s.bed * 100)} min={0} max={100} step={5} onChange={(v) => set({ bed: v / 100 })} format={(v) => (v ? `${v}%` : 'Off')} />
        </>
      )}
    />
  );
}
