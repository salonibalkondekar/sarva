import type { ReadyInfo } from '../ready.ts';

const tools: Record<string, ReadyInfo> = {
  'tone-generator': { impl: 'tone-generator', description: 'Play a pure tone at any pitch from 20 Hz to 20 kHz, change it while you listen, and save it as a sound file.', icon: 'M2 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0 2 3 2 3' },
  'noise-generator': { impl: 'noise-generator', description: 'White, pink, brown, blue or violet noise for sleep, focus or testing. Play it here or save up to three hours.', icon: 'M3 12h1M6 8v8M9 5v14M12 9v6M15 6v12M18 10v4M21 12h0' },
  'frequency-sweep': { impl: 'frequency-sweep', description: 'A tone that glides from one pitch to another, for testing speakers, headphones and your hearing.', icon: 'M3 18c3 0 4-12 7-12s3 12 5 12 2-8 3-8 2 4 3 4' },
  'binaural-beats': { impl: 'binaural-beats', description: 'Two close tones, one in each ear, with band presets and optional soft noise. Best with headphones.', icon: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z' },
  'dtmf-tone-generator': { impl: 'dtmf-tone-generator', description: 'Phone keypad tones: dial a number or tap the keys, set tone length and gaps, and save the sound.', icon: 'M6 4h2v2H6zM11 4h2v2h-2zM16 4h2v2h-2zM6 10h2v2H6zM11 10h2v2h-2zM16 10h2v2h-2zM6 16h2v2H6zM11 16h2v2h-2zM16 16h2v2h-2z' },
  metronome: { impl: 'metronome', description: 'A steady metronome with tap tempo, any time signature, clicks between beats and a saved click track.', icon: 'M9 3h6l4 18H5zM12 17l5-11' },
};

export default tools;
