import type { ReadyInfo } from '../ready.ts';

const any = { mime: ['*/*'] };

const tools: Record<string, ReadyInfo> = {
  'encrypt-file': { impl: 'encrypt-file', accepts: any, description: 'Lock files of any size with a password or someone’s public key. They open with Sarva or the free age app on any computer.', icon: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4' },
  'decrypt-file': { impl: 'decrypt-file', accepts: { ext: ['age', 'enc', 'aes'] }, description: 'Unlock age files with a password or your secret key, and files locked with openssl enc. Any size, on your device.', icon: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2' },
  'encrypt-text': { impl: 'encrypt-text', description: 'Lock a message with a password and get text you can paste into a chat or email. Only someone with the password can read it.', icon: 'M4 6h10M4 10h7M4 14h5M14 13h7v8h-7zM15.5 13v-2a2 2 0 0 1 4 0v2' },
  'decrypt-text': { impl: 'decrypt-text', description: 'Read a locked message: paste the text block and type the password or your secret key.', icon: 'M4 6h10M4 10h7M4 14h5M14 13h7v8h-7zM15.5 13v-2a2 2 0 0 1 3.7-1' },
  'file-hash': { impl: 'file-hash', accepts: any, description: 'Fingerprints of any number of files: SHA-256, SHA-512, MD5, BLAKE3 and more. Check a download against its checksum or a SHA256SUMS list.', icon: 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18' },
};

export default tools;
