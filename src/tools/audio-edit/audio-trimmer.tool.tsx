import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { TimeField } from '../../ui/media/fields.tsx';
import { joinBuffers, sliceBuffer } from '../../lib/media/audio.ts';
import { fade } from '../../lib/media/dsp.ts';
import { channelsOf, makeBuffer } from '../../lib/media/audio.ts';

interface S {
  mode: 'keep' | 'cut';
  soft: boolean;
}

const soften = (b: AudioBuffer) => makeBuffer(fade(channelsOf(b), b.sampleRate, 0.01, 0.01, 'linear'), b.sampleRate);

export default function AudioTrimmer() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to trim"
      initial={{ mode: 'keep', soft: true }}
      selectable
      initialSel={(b) => [0, b.duration]}
      outName={(b) => `${b} (trimmed)`}
      process={async (buf, s, sel) => {
        const [a, b] = sel ?? [0, buf.duration];
        if (s.mode === 'keep') {
          const part = sliceBuffer(buf, a, b);
          return { buf: s.soft ? soften(part) : part, info: `kept ${(b - a).toFixed(2)} s` };
        }
        const parts = [a > 0.001 ? sliceBuffer(buf, 0, a) : null, b < buf.duration - 0.001 ? sliceBuffer(buf, b, buf.duration) : null].filter((x): x is AudioBuffer => !!x);
        if (!parts.length) throw new Error('That would remove everything. Select a smaller part.');
        return { buf: joinBuffers(parts, 0, s.soft && parts.length === 2 ? 0.01 : 0), info: `removed ${(b - a).toFixed(2)} s` };
      }}
      panel={({ s, set, sel, setSel, buf }) => {
        const [a, b] = sel ?? [0, buf.duration];
        return (
          <>
            <p className="m-0 text-xs text-muted">Drag across the waveform to select, or type the times.</p>
            <div className="flex gap-2">
              <TimeField label="Start" value={a} max={buf.duration} onChange={(v) => setSel([Math.min(v, b), b])} />
              <TimeField label="End" value={b} max={buf.duration} onChange={(v) => setSel([a, Math.max(v, a)])} />
            </div>
            <Segmented label="The selection" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'keep', label: 'Keep it' }, { value: 'cut', label: 'Cut it out' }]} />
            <Check label="Soft edges" hint="A 10 ms fade so cuts don't click" checked={s.soft} onChange={(soft) => set({ soft })} />
            <button type="button" className="btn btn-ghost" onClick={() => setSel([0, buf.duration])}>Select all</button>
          </>
        );
      }}
    />
  );
}
