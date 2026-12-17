import Segmented from '../../ui/Segmented.tsx';
import GeneratorTool, { FreqField } from '../../ui/media/GeneratorTool.tsx';
import { noteName, tone, type ToneS } from '../../lib/media/synth.ts';
import { WaveField, hz } from './shared.tsx';

const PRESETS = [
  { f: 440, label: 'A 440' },
  { f: 1000, label: '1 kHz' },
  { f: 50, label: '50 Hz' },
  { f: 60, label: '60 Hz' },
  { f: 10000, label: '10 kHz' },
];

export default function ToneGenerator() {
  return (
    <GeneratorTool<ToneS>
      initial={{ freq: 440, wave: 'sine', ears: 'both' }}
      make={tone}
      length={() => null}
      mono={(s) => s.ears === 'both'}
      label="Tone wave"
      name={(s) => `Tone ${Math.round(s.freq)} Hz ${s.wave}`}
      readout={(s) => (
        <p className="m-0 tabular-nums">
          <span className="h-display text-3xl font-semibold" data-readout>{hz(s.freq)}</span>
          <span className="ml-2 text-sm text-muted">{noteName(s.freq)}</span>
        </p>
      )}
      panel={({ s, set }) => (
        <>
          <FreqField label="Frequency" value={s.freq} onChange={(freq) => set({ freq })} />
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.f} type="button" className="btn btn-ghost h-8 px-2.5 text-xs" aria-pressed={s.freq === p.f} onClick={() => set({ freq: p.f })}>{p.label}</button>
            ))}
            <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" aria-label="One octave down" onClick={() => set({ freq: Math.max(20, s.freq / 2) })}>÷2</button>
            <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" aria-label="One octave up" onClick={() => set({ freq: Math.min(20000, s.freq * 2) })}>×2</button>
          </div>
          <WaveField value={s.wave} onChange={(wave) => set({ wave })} />
          <Segmented label="Play in" name="ears" value={s.ears} onChange={(ears) => set({ ears })} options={[{ value: 'both', label: 'Both' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} />
        </>
      )}
    />
  );
}
