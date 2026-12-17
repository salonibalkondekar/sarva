import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import GeneratorTool from '../../ui/media/GeneratorTool.tsx';
import { noise, type NoiseColor, type NoiseS } from '../../lib/media/synth.ts';

const COLORS: { value: NoiseColor; label: string; note: string }[] = [
  { value: 'white', label: 'White', note: 'Even hiss across all pitches' },
  { value: 'pink', label: 'Pink', note: 'Softer, like steady rain' },
  { value: 'brown', label: 'Brown', note: 'Deep rumble, like a waterfall' },
  { value: 'blue', label: 'Blue', note: 'Bright, more treble' },
  { value: 'violet', label: 'Violet', note: 'Very bright, mostly treble' },
];

export default function NoiseGenerator() {
  return (
    <GeneratorTool<NoiseS>
      initial={{ color: 'pink', wide: true }}
      make={noise}
      length={() => null}
      mono={(s) => !s.wide}
      volume={-18}
      label="Noise wave"
      name={(s) => `${s.color[0].toUpperCase()}${s.color.slice(1)} noise`}
      readout={(s) => (
        <p className="m-0">
          <span className="h-display text-3xl font-semibold" data-readout>{COLORS.find((c) => c.value === s.color)!.label} noise</span>
          <span className="block text-sm text-muted">{COLORS.find((c) => c.value === s.color)!.note}</span>
        </p>
      )}
      panel={({ s, set }) => (
        <>
          <Segmented label="Colour" name="color" columns={3} value={s.color} onChange={(color) => set({ color })} options={COLORS} />
          <Check label="Wide stereo" hint="Different noise in each ear, sounds more spacious" checked={s.wide} onChange={(wide) => set({ wide })} />
        </>
      )}
    />
  );
}
