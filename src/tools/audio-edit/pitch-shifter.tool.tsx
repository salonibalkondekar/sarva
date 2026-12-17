import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';

interface S {
  semis: number;
  cents: number;
}

const NAMES: Record<number, string> = { 12: 'one octave up', '-12': 'one octave down', 7: 'a fifth up', '-7': 'a fifth down', 5: 'a fourth up', '-5': 'a fourth down' };

export default function PitchShifter() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to change its pitch"
      initial={{ semis: 2, cents: 0 }}
      outName={(b, s) => `${b} (${s.semis > 0 ? '+' : ''}${s.semis} semitones)`}
      process={async (buf, s) => ({ buf: await processBuffer('pitch', buf, s.semis + s.cents / 100), info: 'same length' })}
      panel={({ s, set }) => (
        <>
          <Slider label="Semitones" value={s.semis} min={-12} max={12} format={(v) => `${v > 0 ? '+' : ''}${v}${NAMES[v] ? ` · ${NAMES[v]}` : ''}`} onChange={(semis) => set({ semis })} />
          <Slider label="Fine tune" value={s.cents} min={-50} max={50} format={(v) => `${v > 0 ? '+' : ''}${v} cents`} onChange={(cents) => set({ cents })} />
          <p className="m-0 text-xs text-muted">The length stays the same. Two semitones is one whole step on a piano.</p>
        </>
      )}
    />
  );
}
