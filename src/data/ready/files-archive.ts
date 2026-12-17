import type { ReadyInfo } from '../ready.ts';

const arc = { mime: ['application/zip', 'application/x-7z-compressed', 'application/vnd.rar', 'application/x-tar', 'application/gzip'], ext: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso', 'cab'] };

const tools: Record<string, ReadyInfo> = {
  'zip-extractor': { impl: 'archive-extract', description: 'Unpack a ZIP in your browser, even a password-locked one. Pick the files you want, or save them all, into a folder or as a ZIP.', accepts: { mime: ['application/zip'], ext: ['zip'] }, icon: 'M5 4h14v16H5zM12 4v2M12 8v2M12 12v2M11 16h2v2h-2z' },
  'zip-creator': { impl: 'zip-creator', description: 'Pack files and whole folders into a ZIP or TAR.GZ. Lock the ZIP with an AES-256 password if you like.', icon: 'M5 4h14v16H5zM12 4v2M12 8v2M12 12v2M11 16h2v2h-2zM16 20v-4' },
  'archive-browser': { impl: 'archive-browser', description: 'Look inside a ZIP, RAR, 7z or TAR without unpacking it: every file, its size, and a preview. Opens archives inside archives too.', accepts: arc, icon: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM11 13a2 2 0 1 0 4 0 2 2 0 0 0-4 0M14.5 14.5 16 16' },
  'extract-archive': { impl: 'archive-extract', description: 'Unpack RAR, 7z, TAR, GZ, BZ2, XZ, ISO and CAB files in your browser, or turn them into a ZIP.', accepts: arc, icon: 'M5 4h14v16H5zM9 12h6M12 9v6' },
};

export default tools;
