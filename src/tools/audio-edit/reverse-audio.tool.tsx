import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';

export default function ReverseAudio() {
  return <SingleAudioTool<object> dropTitle="Drop a sound to play it backwards" initial={{}} outName={(b) => `${b} (reversed)`} process={(buf) => processBuffer('reverse', buf)} />;
}
