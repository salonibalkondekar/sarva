import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { processBuffer, runDsp } from '../../lib/media/dsp-client.ts';

interface S {
  where: 'all' | 'ends';
  threshold: number;
  min: number;
  keep: number;
}

export default function RemoveSilence() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to cut out the quiet parts"
      initial={{ where: 'all', threshold: -45, min: 0.5, keep: 0.2 }}
      outName={(b) => `${b} (no silence)`}
      process={async (buf, s) => {
        let regions = await runDsp('silence', buf, s.threshold, s.where === 'ends' ? 0.05 : s.min);
        if (s.where === 'ends') regions = regions.filter(([a, b]) => a <= 0.001 || b >= buf.duration - 0.001);
        const keep = s.where === 'ends' ? 0 : s.keep;
        if (!regions.length) return { buf, info: 'no silence found', regions };
        const out = await processBuffer('cut', buf, regions, keep);
        const removed = buf.duration - out.duration;
        return { buf: out, regions, info: `removed ${removed.toFixed(1)} s from ${regions.length} place${regions.length === 1 ? '' : 's'}` };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Remove silence" name="where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'all', label: 'Everywhere' }, { value: 'ends', label: 'Ends only' }]} />
          <Slider label="Quieter than" value={s.threshold} min={-70} max={-20} format={(v) => `${v} dB`} onChange={(threshold) => set({ threshold })} />
          {s.where === 'all' && (
            <>
              <Slider label="Pauses longer than" value={s.min} min={0.1} max={3} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(min) => set({ min })} />
              <Slider label="Leave a gap of" value={s.keep} min={0} max={1} step={0.05} format={(v) => `${v.toFixed(2)} s`} onChange={(keep) => set({ keep })} />
            </>
          )}
          <p className="m-0 text-xs text-muted">Shaded parts of the original are cut.</p>
        </>
      )}
    />
  );
}
