import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const id = 'M4 7h16v10H4zM8 11h3M8 14h6';

const tools: Record<string, ReadyInfo> = {
  'jwt-decoder': t('token-inspector', 'Read a JWT: header, payload and every claim in plain words, whether it has expired, and check its signature with a secret, PEM key or JWKS.', 'M4 7h4M10 7h4M16 7h4M4 12h16M4 17h10'),
  'jwt-generator': t('jwt-generator', 'Make and sign a JWT with HS, RS, PS, ES or EdDSA: claim shortcuts like “expires in 1 day”, a fresh key pair with its JWKS, and a self-check.', 'M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7z'),
  'hash-generator': t('hash-generator', 'MD5, SHA-1, SHA-2, SHA-3, BLAKE3, CRC-32, xxHash and more at once, for text, hex or a file, with HMAC keys and a check against a hash you were given.', 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18'),
  'uuid-generator': t('uuid-generator', 'UUIDs v4, v7, v1, v6, and name-based v5 and v3, up to 10,000 at a time in any style. Paste one to see its version and when it was made.', id),
  'nano-id-generator': t('nano-id-generator', 'Short random IDs with your own length, alphabet and prefix, and how long until a repeat becomes likely at your rate.', id),
  'timestamp-converter': t('timestamp-converter', 'Unix seconds to nanoseconds, ISO 8601, Excel, .NET ticks, FILETIME, Chrome and Apple time, plus the time inside ObjectIds, ULIDs, UUIDs and Discord IDs.', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'),
  'cron-expression-helper': t('cron-expression-helper', 'Cron in plain words and its next run times in any time zone. Reads 5, 6 and 7 fields, @daily and friends, L, W and #, and crontab lines.', 'M12 7v5l3 2M4 4l3 3M20 4l-3 3M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'),
};

export default tools;
