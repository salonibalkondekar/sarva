import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import { SpeedPanel } from './change-audio-speed.tool.tsx';

export default function AudioTempo() {
  return (
    <SingleAudioTool<{ rate: number }>
      dropTitle="Drop a sound to change its tempo"
      initial={{ rate: 1.25 }}
      outName={(b, s) => `${b} (tempo ${s.rate}x)`}
      process={(buf, s) => processBuffer('stretch', buf, s.rate)}
      panel={({ s, set }) => <SpeedPanel s={s} set={set} note="Voices and notes keep their pitch. Good for lectures, podcasts and practice." />}
    />
  );
}
