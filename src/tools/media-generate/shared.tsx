import Segmented from '../../ui/Segmented.tsx';
import type { Wave } from '../../lib/media/synth.ts';

export const WAVES: { value: Wave; label: string }[] = [
  { value: 'sine', label: 'Sine' },
  { value: 'square', label: 'Square' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'saw', label: 'Saw' },
];
export function WaveField({ value, onChange }: { value: Wave; onChange: (w: Wave) => void }) {
  return <Segmented label="Wave" name="wave" value={value} onChange={onChange} options={WAVES} />;
}
export const hz = (f: number) => (f >= 1000 ? `${Math.round(f / 10) / 100} kHz` : `${Math.round(f * 10) / 10} Hz`);
