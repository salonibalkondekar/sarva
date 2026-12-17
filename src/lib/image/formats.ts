// Image formats Sarva reads and writes.

export type OutFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'gif' | 'bmp' | 'ico' | 'tiff';

export const OUT_FORMATS: { value: OutFormat; label: string; mime: string; alpha: boolean; lossy: boolean }[] = [
  { value: 'jpg', label: 'JPG', mime: 'image/jpeg', alpha: false, lossy: true },
  { value: 'png', label: 'PNG', mime: 'image/png', alpha: true, lossy: false },
  { value: 'webp', label: 'WebP', mime: 'image/webp', alpha: true, lossy: true },
  { value: 'avif', label: 'AVIF', mime: 'image/avif', alpha: true, lossy: true },
  { value: 'gif', label: 'GIF', mime: 'image/gif', alpha: true, lossy: false },
  { value: 'bmp', label: 'BMP', mime: 'image/bmp', alpha: false, lossy: false },
  { value: 'ico', label: 'ICO', mime: 'image/x-icon', alpha: true, lossy: false },
  { value: 'tiff', label: 'TIFF', mime: 'image/tiff', alpha: true, lossy: false },
];

export const formatInfo = (f: OutFormat) => OUT_FORMATS.find((o) => o.value === f)!;

export type InFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'gif' | 'bmp' | 'ico' | 'tiff' | 'heic' | 'svg' | 'unknown';

export const IN_LABEL: Record<InFormat, string> = {
  jpg: 'JPG', png: 'PNG', webp: 'WebP', avif: 'AVIF', gif: 'GIF', bmp: 'BMP', ico: 'ICO', tiff: 'TIFF', heic: 'HEIC', svg: 'SVG', unknown: '?',
};

export const IMAGE_ACCEPT = 'image/*,.heic,.heif,.tif,.tiff,.ico,.svg,.avif,.bmp';

/** Works out the real format from the file's first bytes (names can lie). */
export function sniff(b: Uint8Array, name = ''): InFormat {
  const s = (o: number, t: string) => t.split('').every((c, i) => b[o + i] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && s(1, 'PNG')) return 'png';
  if (s(0, 'GIF8')) return 'gif';
  if (s(0, 'RIFF') && s(8, 'WEBP')) return 'webp';
  if (s(0, 'BM')) return 'bmp';
  if (s(0, 'II*\0') || s(0, 'MM\0*')) return 'tiff';
  if (b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 2) && b[3] === 0) return 'ico';
  if (s(4, 'ftyp')) {
    const brand = String.fromCharCode(...b.slice(8, 12));
    const rest = String.fromCharCode(...b.slice(16, 40));
    if (brand === 'avif' || brand === 'avis' || (/mif1|msf1/.test(brand) && /avif/.test(rest))) return 'avif';
    if (/hei[cmsx]|hev[cmsx]|mif1|msf1/.test(brand)) return 'heic';
  }
  const head = new TextDecoder().decode(b.slice(0, 1024)).toLowerCase();
  if (head.includes('<svg')) return 'svg';
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'svg') return 'svg';
  if (ext === 'heic' || ext === 'heif') return 'heic';
  return 'unknown';
}
