import type { ReadyInfo } from '../ready.ts';

const tools: Record<string, ReadyInfo> = {
  'file-inspector': { impl: 'file-inspector', description: "Find out what any file really is: its true type, size, fingerprints (SHA-256, SHA-1, MD5, CRC-32), text or binary, and details like page count or picture size.", icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M14 3v5h5M14 3l5 5v3M16 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18.5 18.5 21 21' },
  'file-type-detector': { impl: 'file-type-detector', description: 'Check what files really are from their first bytes, spot wrong or missing extensions, and fix the names in one go.', icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h1M9 17h6' },
  'hex-viewer': { impl: 'hex-viewer', description: 'See the raw bytes of any file, however big. Jump to an offset, search for text or bytes, and read numbers at the cursor.', icon: 'M4 6h4M4 12h4M4 18h4M12 6h8M12 12h8M12 18h8' },
  'file-compare': { impl: 'file-compare', description: 'Compare two files: are they identical? See changed lines for text, or every byte that differs for anything else.', icon: 'M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M12 3v18' },
};

export default tools;
