import SingleVideoTool, { outBase } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { changeSpeed, type Container } from '../../lib/media/video.ts';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { ContainerField, startContainer } from './shared.tsx';

interface S {
  rate: number;
  sound: 'keep-pitch' | 'chipmunk' | 'drop';
  container: Container;
}

const PRESETS = [0.25, 0.5, 0.75, 1.5, 2, 4];

export default function ChangeVideoSpeed() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to speed up or slow down"
      action="Save video"
      initial={(v) => ({ rate: 2, sound: 'keep-pitch', container: startContainer(v) })}
      run={async ({ v, s }, progress) => {
        const r = await changeSpeed(v.file, { container: s.container }, s.rate, v.probe.audio ? s.sound : 'drop', (b, rate, keep) => processBuffer(keep ? 'stretch' : 'speed', b, rate), progress);
        return { blob: r.blob, name: `${outBase(v)} (${s.rate}x).${s.container}` };
      }}
      panel={({ s, set, v }) => (
        <>
          <Segmented label="Speed" name="preset" columns={3} value={PRESETS.includes(s.rate) ? s.rate : 0} onChange={(rate) => rate && set({ rate })} options={PRESETS.map((x) => ({ value: x, label: `${x}×` }))} />
          <Slider label="Exact speed" value={s.rate} min={0.25} max={4} step={0.05} format={(x) => `${x.toFixed(2)}×`} onChange={(rate) => set({ rate })} />
          <p className="m-0 text-[13px] text-ink2">New length <strong className="tabular-nums">{formatTime(v.probe.duration / s.rate)}</strong> (was {formatTime(v.probe.duration)})</p>
          {v.probe.audio && <Segmented label="Sound" name="sound" value={s.sound} onChange={(sound) => set({ sound })} options={[{ value: 'keep-pitch', label: 'Natural' }, { value: 'chipmunk', label: 'Shifted' }, { value: 'drop', label: 'Remove' }]} />}
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
