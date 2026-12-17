import SingleVideoTool, { outBase } from '../../ui/media/SingleVideoTool.tsx';
import { convertVideo, type Container } from '../../lib/media/video.ts';
import { ContainerField, startContainer } from './shared.tsx';

export default function MuteVideo() {
  return (
    <SingleVideoTool<{ container: Container }>
      dropTitle="Drop a video to remove its sound"
      action="Save silent video"
      initial={(v) => ({ container: startContainer(v) })}
      run={async ({ v, s }, progress) => {
        const r = await convertVideo(v.file, { container: s.container, audio: 'drop' }, progress);
        return { blob: r.blob, name: `${outBase(v)} (no sound).${s.container}` };
      }}
      panel={({ s, set, v }) => (
        <>
          <p className="m-0 text-[13px] text-ink2">{v.probe.audio ? 'The sound track is removed. The picture is copied as it is, so it is instant and nothing is lost.' : 'This video already has no sound.'}</p>
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
