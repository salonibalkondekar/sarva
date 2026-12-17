import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import type { Curve } from '../../lib/media/dsp.ts';

interface S {
  fadeIn: number;
  fadeOut: number;
  curve: Curve;
}

export default function AudioFade() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to fade in or out"
      initial={(b) => ({ fadeIn: Math.min(3, Math.round(b.duration * 10) / 100), fadeOut: Math.min(3, Math.round(b.duration * 10) / 100), curve: 'smooth' })}
      outName={(b) => `${b} (faded)`}
      process={(buf, s) => processBuffer('fade', buf, s.fadeIn, s.fadeOut, s.curve)}
      panel={({ s, set, buf }) => {
        const max = Math.max(0.5, Math.min(30, Math.floor(buf.duration * 5) / 10));
        return (
          <>
            <Slider label="Fade in" value={s.fadeIn} min={0} max={max} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(fadeIn) => set({ fadeIn })} />
            <Slider label="Fade out" value={s.fadeOut} min={0} max={max} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(fadeOut) => set({ fadeOut })} />
            <Segmented label="Shape" name="curve" value={s.curve} onChange={(curve) => set({ curve })} options={[{ value: 'smooth', label: 'Smooth' }, { value: 'linear', label: 'Straight' }, { value: 'fast', label: 'Quick' }, { value: 'slow', label: 'Late' }]} />
          </>
        );
      }}
    />
  );
}
