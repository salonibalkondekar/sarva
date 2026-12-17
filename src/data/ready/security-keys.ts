import type { ReadyInfo } from '../ready.ts';

const tools: Record<string, ReadyInfo> = {
  'totp-generator': { impl: 'totp-generator', accepts: { mime: ['image/png', 'image/jpeg', 'image/webp'] }, description: 'Two-factor codes from a secret key, an otpauth link or a picture of the QR code. Or make a new secret with a QR code to set up 2FA.', icon: 'M7 3h10v18H7zM10 7h4M12 17h.01M9.5 11h5v3h-5z' },
  'key-pair-generator': { impl: 'key-pair-generator', description: 'Ed25519, ECDSA, RSA and X25519 key pairs as PEM, JWK or OpenSSH, with an optional passphrase. Made on your device.', icon: 'M8 14a4 4 0 1 1 3.9-4.9L20 9v3h-2v2h-2v2h-3.1A4 4 0 0 1 8 14zM7 10h.01' },
  'ssh-key-generator': { impl: 'ssh-key-generator', description: 'SSH keys ssh-keygen would make: Ed25519, ECDSA or RSA, with a comment and passphrase, plus the fingerprint and its picture.', icon: 'M4 6l5 5-5 5M11 18h9' },
  'rsa-key-generator': { impl: 'rsa-key-generator', description: 'RSA key pairs of 2048, 3072 or 4096 bits as PKCS#8, PKCS#1, JWK or OpenSSH, for signing or encryption.', icon: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7z' },
  'token-inspector': { impl: 'token-inspector', description: 'Read a JWT: header, payload and every claim in plain words, whether it has expired, and check its signature with a secret, key or JWKS.', icon: 'M4 7h4M10 7h4M16 7h4M4 12h16M4 17h10' },
};

export default tools;
