import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import { channelsOf, makeBuffer } from '../../lib/media/audio.ts';

interface S {
  rate: number;
}

const PRESETS = [0.5, 0.75, 1.25, 1.5, 2];

/** Speed tools share this: "Speed" changes pitch too, "Tempo" keeps it. */
export function SpeedPanel({ s, set, note }: { s: S; set: (p: Partial<S>) => void; note: string }) {
  return (
    <>
      <Segmented label="Speed" name="preset" value={PRESETS.includes(s.rate) ? s.rate : 0} onChange={(rate) => rate && set({ rate })} options={PRESETS.map((v) => ({ value: v, label: `${v}×` }))} />
      <Slider label="Exact speed" value={s.rate} min={0.25} max={4} step={0.05} format={(v) => `${v.toFixed(2)}× (${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%)`} onChange={(rate) => set({ rate })} />
      <p className="m-0 text-xs text-muted">{note}</p>
    </>
  );
}

export default function ChangeAudioSpeed() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to speed it up or slow it down"
      initial={{ rate: 1.25 }}
      outName={(b, s) => `${b} (${s.rate}x)`}
      process={async (buf, s) => (s.rate === 1 ? makeBuffer(channelsOf(buf).map((c) => c.slice()), buf.sampleRate) : processBuffer('speed', buf, s.rate))}
      panel={({ s, set }) => <SpeedPanel s={s} set={set} note="Pitch moves with speed, like a record. To keep the pitch, use Change Tempo." />}
    />
  );
}
