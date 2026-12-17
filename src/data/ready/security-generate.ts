import type { ReadyInfo } from '../ready.ts';

const tools: Record<string, ReadyInfo> = {
  'password-generator': { impl: 'password-generator', description: 'Strong random passwords, or easy-to-say ones, with a strength score worked out exactly. Made on your device with fair randomness.', icon: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2' },
  'passphrase-generator': { impl: 'passphrase-generator', description: 'Passphrases of random words from a 7,776-word list: easy to type and remember, hard to guess.', icon: 'M4 7h6M14 7h6M4 12h4M12 12h8M4 17h9M17 17h3' },
  'pin-generator': { impl: 'pin-generator', description: 'Random PINs from 4 to 12 digits that skip the ones people guess first, like 1234, 1212, years and dates.', icon: 'M5 4h3v3H5zM10.5 4h3v3h-3zM16 4h3v3h-3zM5 10.5h3v3H5zM10.5 10.5h3v3h-3zM16 10.5h3v3h-3zM10.5 17h3v3h-3z' },
  'random-string-generator': { impl: 'random-string-generator', description: 'Random strings for codes, IDs and test data: any length, your own characters, dashes, a prefix, and up to 10,000 at once.', icon: 'M4 7h3M9 7h2M13 7h4M19 7h1M4 12h5M11 12h2M15 12h5M4 17h2M8 17h5M15 17h3' },
  'secret-key-generator': { impl: 'secret-key-generator', description: 'Secret keys from 128 to 512 bits for signing tokens, encryption and sessions, as hex, Base64 or Base32, or as a ready .env line.', icon: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7zM16 10h.01' },
  'random-hex-generator': { impl: 'random-hex-generator', description: 'Random hex values of any length: plain, with 0x, as colours, or as byte pairs like aa:bb:cc.', icon: 'M4 8l4 4-4 4M10 16h4M16 8h4M16 12h4' },
  'random-base64': { impl: 'random-base64', description: 'Random bytes written as Base64, standard or URL-safe, with or without padding and line breaks.', icon: 'M4 6h16M4 10h10M4 14h16M4 18h8' },
};

export default tools;
