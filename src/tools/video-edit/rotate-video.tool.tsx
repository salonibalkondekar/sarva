import SingleVideoTool, { outBase } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { convertVideo, type Container } from '../../lib/media/video.ts';
import { ContainerField, startContainer } from './shared.tsx';

interface S {
  rotate: 0 | 90 | 180 | 270;
  flip: 'none' | 'h' | 'v';
  instant: boolean;
  container: Container;
}

export default function RotateVideo() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to rotate or flip"
      action="Save video"
      initial={(v) => ({ rotate: 90, flip: 'none', instant: false, container: startContainer(v) })}
      run={async ({ v, s }, progress) => {
        // A vertical flip is a horizontal flip turned 180°.
        const rotate = ((s.rotate + (s.flip === 'v' ? 180 : 0)) % 360) as S['rotate'];
        const r = await convertVideo(v.file, { container: s.container, rotate, flip: s.flip !== 'none', rotateByFlag: s.instant && s.flip === 'none' }, progress);
        return { blob: r.blob, name: `${outBase(v)} (rotated).${s.container}` };
      }}
      stage={({ v, s }) => {
        const deg = s.rotate;
        const sx = s.flip === 'h' ? -1 : 1;
        const sy = s.flip === 'v' ? -1 : 1;
        const turned = deg % 180 !== 0;
        const k = turned ? Math.min(1, v.height / v.width) : 1;
        return (
          <div className="flex h-[52vh] items-center justify-center overflow-hidden rounded-xl bg-black">
            <video src={v.url} controls={false} autoPlay muted loop playsInline aria-label="Preview of the turned video" className="max-h-full max-w-full transition-transform duration-300" style={{ transform: `rotate(${deg}deg) scale(${sx * k}, ${sy * k})` }} />
          </div>
        );
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Turn" name="rotate" value={s.rotate} onChange={(rotate) => set({ rotate })} options={[{ value: 0, label: 'None' }, { value: 90, label: '90° ↻' }, { value: 180, label: '180°' }, { value: 270, label: '90° ↺' }]} />
          <Segmented label="Flip" name="flip" value={s.flip} onChange={(flip) => set({ flip })} options={[{ value: 'none', label: 'None' }, { value: 'h', label: 'Mirror' }, { value: 'v', label: 'Flip' }]} />
          <Check label="Instant, no re-encoding" hint="Turns it with a note in the file. Most players follow it; a few old ones don't." checked={s.instant && s.flip === 'none'} disabled={s.flip !== 'none'} onChange={(instant) => set({ instant })} />
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
