import { useEffect, useState, type ReactNode } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { ALGO_LABEL, type Algo } from '../../lib/files/hash.ts';

/** Drop box, then the tool with one file of any kind. */
export function OneFile({ dropTitle, dropHint, children }: { dropTitle: string; dropHint?: string; children: (file: File, open: (f: File[]) => void, clear: () => void) => ReactNode }) {
  const [file, setFile] = useState<File | null>(null);
  const open = (files: File[]) => files[0] && setFile(files[0]);
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) setFile(f[0]);
    });
  }, []);
  if (!file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={dropTitle} hint={dropHint} accept="*/*" multiple={false} onFiles={open} />
      </div>
    );
  }
  return <>{children(file, open, () => setFile(null))}</>;
}

/** Which fingerprint a pasted checksum is, from its length. */
export function algoOf(hex: string): Algo | null {
  const h = hex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(h)) return null;
  return h.length === 32 ? 'md5' : h.length === 40 ? 'sha1' : h.length === 64 ? 'sha256' : h.length === 8 ? 'crc32' : null;
}

/** Pulls a checksum out of what people paste, e.g. "SHA256 (file.zip) = ab12…" or "ab12…  file.zip". */
export function cleanSum(s: string): string {
  const m = s.match(/\b([0-9a-fA-F]{64}|[0-9a-fA-F]{40}|[0-9a-fA-F]{32}|[0-9a-fA-F]{8})\b/);
  return m ? m[1].toLowerCase() : s.trim().toLowerCase();
}

export const algoName = (a: Algo) => ALGO_LABEL[a];

/** Plain words for how random a file's bytes look. */
export function entropyWords(e: number): string {
  if (e > 7.9) return 'Looks random: compressed or encrypted';
  if (e > 7.2) return 'Packed tightly, likely compressed';
  if (e > 5.5) return 'Mixed data';
  if (e > 3.5) return 'Typical of text or code';
  return 'Very repetitive';
}
