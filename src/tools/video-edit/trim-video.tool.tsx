import SingleVideoTool, { outBase } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { TimeField } from '../../ui/media/fields.tsx';
import { convertVideo, type Container } from '../../lib/media/video.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { ContainerField, startContainer } from './shared.tsx';

interface S {
  exact: boolean;
  container: Container;
}

export default function TrimVideo() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to trim"
      trim
      action="Save trimmed video"
      initial={(v) => ({ exact: false, container: startContainer(v) })}
      run={async ({ v, s, sel }, progress) => {
        const r = await convertVideo(v.file, { container: s.container, trim: { start: sel[0], end: sel[1] }, fastTrim: !s.exact }, progress);
        return { blob: r.blob, name: `${outBase(v)} (trimmed).${s.container}` };
      }}
      panel={({ s, set, sel, setSel, v, seek }) => (
        <>
          <p className="m-0 text-xs text-muted">Drag the green handles, or type the times.</p>
          <div className="flex gap-2">
            <TimeField label="Start" value={sel[0]} max={v.probe.duration} onChange={(t) => (setSel([Math.min(t, sel[1] - 0.1), sel[1]]), seek(t))} />
            <TimeField label="End" value={sel[1]} max={v.probe.duration} onChange={(t) => (setSel([sel[0], Math.max(t, sel[0] + 0.1)]), seek(t))} />
          </div>
          <p className="m-0 text-[13px] text-ink2">Keeping <strong className="tabular-nums">{formatTime(sel[1] - sel[0], true)}</strong> of {formatTime(v.probe.duration)}</p>
          <Segmented label="Cut" name="exact" value={s.exact ? 'exact' : 'fast'} onChange={(x) => set({ exact: x === 'exact' })} options={[{ value: 'fast', label: 'Instant' }, { value: 'exact', label: 'Exact frame' }]} />
          <p className="m-0 text-xs text-muted">{s.exact ? 'Re-encodes so it starts on the exact frame. Takes longer.' : 'No re-encoding, no quality lost. May start up to a second early, at the nearest key frame.'}</p>
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
