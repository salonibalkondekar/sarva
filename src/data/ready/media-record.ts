import type { ReadyInfo } from '../ready.ts';


const tools: Record<string, ReadyInfo> = {
  'screen-recorder': { impl: 'screen-recorder', description: 'Record your screen, a window or a tab, with its sound and your microphone. Saved as video on your device.', icon: 'M3 4h18v12H3zM8 20h8M12 16v4' },
  'webcam-recorder': { impl: 'webcam-recorder', description: 'Record video from your camera and microphone, with a mirror preview and a count down. Save as WebM or MP4.', icon: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z' },
  'voice-recorder': { impl: 'voice-recorder', description: 'Record your voice with a live level meter, pause and keep several takes. Save as MP3, M4A, WAV and more.', icon: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3' },
  'webcam-photo': { impl: 'webcam-photo', description: 'Take photos with your camera: count down, bursts, a grid and mirror. Save one or all as a ZIP.', icon: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z' },
};

export default tools;
