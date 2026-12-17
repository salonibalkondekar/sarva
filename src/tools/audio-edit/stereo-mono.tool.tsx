import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import type { ChannelMode } from '../../lib/media/dsp.ts';

export default function StereoMono() {
  return (
    <SingleAudioTool<{ mode: ChannelMode }>
      dropTitle="Drop a sound to change its channels"
      initial={(b) => ({ mode: b.numberOfChannels >= 2 ? 'mono' : 'stereo' })}
      outName={(b, s) => `${b} (${s.mode})`}
      process={async (buf, s) => ({ buf: await processBuffer('channels', buf, s.mode), info: s.mode === 'mono' || s.mode === 'left' || s.mode === 'right' ? 'mono' : 'stereo' })}
      panel={({ s, set, buf }) => (
        <>
          <Segmented
            label="Make it"
            name="mode"
            columns={2}
            value={s.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'mono', label: 'Mono (mix both)' },
              { value: 'stereo', label: 'Stereo' },
              ...(buf.numberOfChannels >= 2
                ? [
                    { value: 'left' as const, label: 'Left only' },
                    { value: 'right' as const, label: 'Right only' },
                    { value: 'swap' as const, label: 'Swap sides' },
                  ]
                : []),
            ]}
          />
          <p className="m-0 text-xs text-muted">{buf.numberOfChannels === 1 ? 'This file is mono. Stereo copies it to both sides.' : 'Mono files are half the size and play the same on one speaker.'}</p>
        </>
      )}
    />
  );
}
