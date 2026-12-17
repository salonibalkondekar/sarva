import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { runDsp } from '../../lib/media/dsp-client.ts';
import { loudness } from '../../lib/media/dsp.ts';
import { makeBuffer } from '../../lib/media/audio.ts';
import type { NormalizeMode } from '../../lib/media/dsp.ts';

interface S {
  mode: NormalizeMode;
  lufs: number;
  peak: number;
}

const TARGETS = [
  { value: -14, label: 'Music' },
  { value: -16, label: 'Podcast' },
  { value: -23, label: 'TV' },
];

export default function NormalizeAudio() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to even out its volume"
      initial={{ mode: 'loudness', lufs: -14, peak: -1 }}
      outName={(b) => `${b} (normalized)`}
      process={async (buf, s) => {
        const r = await runDsp('normalize', buf, s.mode, s.mode === 'peak' ? s.peak : s.lufs);
        const out = makeBuffer(r.chans, buf.sampleRate);
        const now = s.mode === 'loudness' ? ` · now ${loudness(r.chans, buf.sampleRate).integrated.toFixed(1)} LUFS` : '';
        return { buf: out, info: `${r.gainDb >= 0 ? 'turned up' : 'turned down'} ${Math.abs(r.gainDb).toFixed(1)} dB${now}${r.limited ? ' · peaks held under -1 dB' : ''}` };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Even out by" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'loudness', label: 'Loudness' }, { value: 'peak', label: 'Peak' }]} />
          {s.mode === 'loudness' ? (
            <>
              <Segmented label="Target" name="target" value={TARGETS.some((t) => t.value === s.lufs) ? s.lufs : 0} onChange={(lufs) => lufs && set({ lufs })} options={TARGETS} />
              <Slider label="Loudness" value={s.lufs} min={-30} max={-6} step={0.5} format={(v) => `${v} LUFS`} onChange={(lufs) => set({ lufs })} />
              <p className="m-0 text-xs text-muted">Measured the way streaming services do (EBU R128). Peaks are kept under -1 dB.</p>
            </>
          ) : (
            <Slider label="Loudest point" value={s.peak} min={-12} max={0} step={0.1} format={(v) => `${v.toFixed(1)} dB`} onChange={(peak) => set({ peak })} />
          )}
        </>
      )}
    />
  );
}
