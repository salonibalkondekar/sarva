// Works out what a file really is from its first bytes, not its name.
// Containers are looked into: a ZIP may really be a Word file, a RIFF a WAV
// or WebP, an ISO-BMFF box an MP4, MOV, HEIC or AVIF.

export type Kind = 'image' | 'video' | 'audio' | 'document' | 'spreadsheet' | 'slides' | 'archive' | 'text' | 'code' | 'data' | 'font' | 'program' | 'disk' | 'other';

export interface FileType {
  /** Plain name, e.g. "PNG image". */
  name: string;
  /** Usual extension, without the dot. */
  ext: string;
  /** Other extensions that are just as right. */
  alt?: string[];
  mime: string;
  kind: Kind;
  /** How sure the guess is: "bytes" from a signature, "text" from looking at text, "name" from the extension only. */
  by: 'bytes' | 'text' | 'name';
}

type Sig = [offset: number, bytes: (number | null)[]];
interface Rule {
  sigs: Sig[];
  t: Omit<FileType, 'by'>;
}

const b = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0));
const h = (s: string): (number | null)[] => s.split(' ').map((x) => (x === '??' ? null : parseInt(x, 16)));
const r = (sigs: Sig[] | Sig, name: string, ext: string, mime: string, kind: Kind, alt?: string[]): Rule => ({
  sigs: (Array.isArray(sigs[0]) ? sigs : [sigs]) as Sig[],
  t: { name, ext, mime, kind, alt },
});

// Order matters only where one signature starts another (checked first).
const RULES: Rule[] = [
  r([0, h('89 50 4E 47 0D 0A 1A 0A')], 'PNG image', 'png', 'image/png', 'image', ['apng']),
  r([0, h('FF D8 FF')], 'JPEG image', 'jpg', 'image/jpeg', 'image', ['jpeg', 'jfif', 'jpe']),
  r([0, b('GIF87a')], 'GIF image', 'gif', 'image/gif', 'image'),
  r([0, b('GIF89a')], 'GIF image', 'gif', 'image/gif', 'image'),
  r([0, h('49 49 2A 00')], 'TIFF image', 'tif', 'image/tiff', 'image', ['tiff', 'dng', 'nef', 'cr2', 'arw']),
  r([0, h('4D 4D 00 2A')], 'TIFF image', 'tif', 'image/tiff', 'image', ['tiff', 'dng', 'nef']),
  r([0, h('49 49 BC')], 'JPEG XR image', 'jxr', 'image/vnd.ms-photo', 'image', ['wdp']),
  r([0, h('FF 0A')], 'JPEG XL image', 'jxl', 'image/jxl', 'image'),
  r([0, h('00 00 00 0C 4A 58 4C 20 0D 0A 87 0A')], 'JPEG XL image', 'jxl', 'image/jxl', 'image'),
  r([0, h('00 00 00 0C 6A 50 20 20 0D 0A 87 0A')], 'JPEG 2000 image', 'jp2', 'image/jp2', 'image', ['j2k', 'jpx']),
  r([0, b('BM')], 'Bitmap image', 'bmp', 'image/bmp', 'image', ['dib']),
  r([0, h('00 00 01 00')], 'Icon', 'ico', 'image/x-icon', 'image'),
  r([0, h('00 00 02 00')], 'Cursor', 'cur', 'image/x-icon', 'image'),
  r([0, b('8BPS')], 'Photoshop image', 'psd', 'image/vnd.adobe.photoshop', 'image', ['psb']),
  r([0, b('icns')], 'macOS icon', 'icns', 'image/icns', 'image'),
  r([0, h('76 2F 31 01')], 'OpenEXR image', 'exr', 'image/x-exr', 'image'),
  r([0, b('#?RADIANCE')], 'HDR image', 'hdr', 'image/vnd.radiance', 'image'),
  r([0, b('qoif')], 'QOI image', 'qoi', 'image/qoi', 'image'),
  r([0, b('gimp xcf')], 'GIMP image', 'xcf', 'image/x-xcf', 'image'),
  r([0, h('D7 CD C6 9A')], 'Windows metafile', 'wmf', 'image/wmf', 'image'),
  r([0, h('01 00 00 00 ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? ?? 20 45 4D 46')], 'Windows metafile', 'emf', 'image/emf', 'image'),

  r([0, b('%PDF-')], 'PDF document', 'pdf', 'application/pdf', 'document'),
  r([0, b('%!PS')], 'PostScript', 'ps', 'application/postscript', 'document', ['eps']),
  r([0, h('C5 D0 D3 C6')], 'PostScript', 'eps', 'application/postscript', 'document'),
  r([0, b('{\\rtf')], 'Rich Text document', 'rtf', 'application/rtf', 'document'),
  r([0, b('AT&TFORM')], 'DjVu document', 'djvu', 'image/vnd.djvu', 'document'),
  r([60, b('BOOKMOBI')], 'Kindle e-book', 'mobi', 'application/x-mobipocket-ebook', 'document', ['azw']),

  r([0, h('50 4B 03 04')], 'ZIP archive', 'zip', 'application/zip', 'archive'),
  r([0, h('50 4B 05 06')], 'ZIP archive (empty)', 'zip', 'application/zip', 'archive'),
  r([0, h('50 4B 07 08')], 'ZIP archive (split)', 'zip', 'application/zip', 'archive'),
  r([0, h('52 61 72 21 1A 07 01 00')], 'RAR archive (v5)', 'rar', 'application/vnd.rar', 'archive'),
  r([0, h('52 61 72 21 1A 07 00')], 'RAR archive', 'rar', 'application/vnd.rar', 'archive'),
  r([0, h('37 7A BC AF 27 1C')], '7-Zip archive', '7z', 'application/x-7z-compressed', 'archive'),
  r([0, h('1F 8B')], 'Gzip file', 'gz', 'application/gzip', 'archive', ['tgz']),
  r([0, b('BZh')], 'Bzip2 file', 'bz2', 'application/x-bzip2', 'archive', ['tbz2']),
  r([0, h('FD 37 7A 58 5A 00')], 'XZ file', 'xz', 'application/x-xz', 'archive', ['txz']),
  r([0, h('28 B5 2F FD')], 'Zstandard file', 'zst', 'application/zstd', 'archive'),
  r([0, h('04 22 4D 18')], 'LZ4 file', 'lz4', 'application/x-lz4', 'archive'),
  r([0, b('LZIP')], 'Lzip file', 'lz', 'application/x-lzip', 'archive'),
  r([0, h('5D 00 00')], 'LZMA file', 'lzma', 'application/x-lzma', 'archive'),
  r([0, h('1F 9D')], 'Compress file', 'z', 'application/x-compress', 'archive'),
  r([0, b('MSCF')], 'Cabinet archive', 'cab', 'application/vnd.ms-cab-compressed', 'archive'),
  r([0, b('xar!')], 'XAR archive', 'xar', 'application/x-xar', 'archive', ['pkg']),
  r([0, b('!<arch>\ndebian')], 'Debian package', 'deb', 'application/vnd.debian.binary-package', 'archive'),
  r([0, b('!<arch>')], 'Unix archive', 'a', 'application/x-archive', 'archive', ['ar', 'lib']),
  r([0, h('ED AB EE DB')], 'RPM package', 'rpm', 'application/x-rpm', 'archive'),
  r([0, b('070707')], 'CPIO archive', 'cpio', 'application/x-cpio', 'archive'),
  r([0, b('07070')], 'CPIO archive', 'cpio', 'application/x-cpio', 'archive'),
  r([0, h('60 EA')], 'ARJ archive', 'arj', 'application/x-arj', 'archive'),
  r([2, b('-lh')], 'LHA archive', 'lzh', 'application/x-lzh-compressed', 'archive', ['lha']),
  r([257, b('ustar')], 'TAR archive', 'tar', 'application/x-tar', 'archive'),
  r([32769, b('CD001')], 'Disc image', 'iso', 'application/x-iso9660-image', 'disk'),
  r([0, b('koly')], 'macOS disk image', 'dmg', 'application/x-apple-diskimage', 'disk'),
  r([0, b('conectix')], 'Virtual PC disk', 'vhd', 'application/x-vhd', 'disk'),
  r([0, b('vhdxfile')], 'Hyper-V disk', 'vhdx', 'application/x-vhdx', 'disk'),
  r([0, b('KDMV')], 'VMware disk', 'vmdk', 'application/x-vmdk', 'disk'),
  r([0, b('QFI')], 'QEMU disk', 'qcow2', 'application/x-qemu-disk', 'disk'),

  r([0, b('ID3')], 'MP3 audio', 'mp3', 'audio/mpeg', 'audio'),
  r([0, h('FF FB')], 'MP3 audio', 'mp3', 'audio/mpeg', 'audio'),
  r([0, h('FF F3')], 'MP3 audio', 'mp3', 'audio/mpeg', 'audio'),
  r([0, h('FF F2')], 'MP3 audio', 'mp3', 'audio/mpeg', 'audio'),
  r([0, h('FF F1')], 'AAC audio', 'aac', 'audio/aac', 'audio'),
  r([0, h('FF F9')], 'AAC audio', 'aac', 'audio/aac', 'audio'),
  r([0, b('fLaC')], 'FLAC audio', 'flac', 'audio/flac', 'audio'),
  r([0, b('MThd')], 'MIDI music', 'mid', 'audio/midi', 'audio', ['midi']),
  r([0, b('#!AMR')], 'AMR audio', 'amr', 'audio/amr', 'audio'),
  r([0, b('.snd')], 'AU audio', 'au', 'audio/basic', 'audio', ['snd']),
  r([0, b('MAC ')], "Monkey's Audio", 'ape', 'audio/x-ape', 'audio'),
  r([0, b('wvpk')], 'WavPack audio', 'wv', 'audio/x-wavpack', 'audio'),
  r([0, b('MPCK')], 'Musepack audio', 'mpc', 'audio/x-musepack', 'audio'),
  r([0, b('DSD ')], 'DSD audio', 'dsf', 'audio/x-dsf', 'audio'),
  r([[0, b('FORM')], [8, b('AIFF')]], 'AIFF audio', 'aiff', 'audio/aiff', 'audio', ['aif']),
  r([[0, b('FORM')], [8, b('AIFC')]], 'AIFF audio', 'aifc', 'audio/aiff', 'audio'),
  r([0, h('30 26 B2 75 8E 66 CF 11')], 'Windows Media file', 'wmv', 'video/x-ms-asf', 'video', ['wma', 'asf']),
  r([0, h('1A 45 DF A3')], 'Matroska video', 'mkv', 'video/x-matroska', 'video', ['mka', 'webm']),
  r([0, b('FLV')], 'Flash video', 'flv', 'video/x-flv', 'video'),
  r([0, h('00 00 01 BA')], 'MPEG video', 'mpg', 'video/mpeg', 'video', ['mpeg', 'vob']),
  r([0, h('00 00 01 B3')], 'MPEG video', 'mpg', 'video/mpeg', 'video', ['mpeg']),
  r([0, b('.RMF')], 'RealMedia', 'rm', 'application/vnd.rn-realmedia', 'video', ['rmvb']),

  r([0, h('00 01 00 00 00')], 'TrueType font', 'ttf', 'font/ttf', 'font'),
  r([0, b('true')], 'TrueType font', 'ttf', 'font/ttf', 'font'),
  r([0, b('OTTO')], 'OpenType font', 'otf', 'font/otf', 'font'),
  r([0, b('wOFF')], 'WOFF web font', 'woff', 'font/woff', 'font'),
  r([0, b('wOF2')], 'WOFF2 web font', 'woff2', 'font/woff2', 'font'),
  r([0, b('ttcf')], 'Font collection', 'ttc', 'font/collection', 'font'),

  r([0, b('SQLite format 3\0')], 'SQLite database', 'sqlite', 'application/vnd.sqlite3', 'data', ['db', 'sqlite3']),
  r([0, b('PAR1')], 'Parquet data', 'parquet', 'application/vnd.apache.parquet', 'data'),
  r([0, h('41 52 52 4F 57 31')], 'Arrow data', 'arrow', 'application/vnd.apache.arrow.file', 'data'),
  r([0, h('4F 62 6A 01')], 'Avro data', 'avro', 'application/avro', 'data'),
  r([0, h('89 48 44 46 0D 0A 1A 0A')], 'HDF5 data', 'h5', 'application/x-hdf5', 'data', ['hdf5']),
  r([0, h('93 4E 55 4D 50 59')], 'NumPy array', 'npy', 'application/x-npy', 'data'),
  r([0, b('bplist00')], 'Property list', 'plist', 'application/x-bplist', 'data'),
  r([0, b('glTF')], '3D model (glTF)', 'glb', 'model/gltf-binary', 'data'),
  r([0, b('Kaydara FBX')], '3D model (FBX)', 'fbx', 'application/octet-stream', 'data'),
  r([0, b('BLENDER')], 'Blender file', 'blend', 'application/x-blender', 'data'),
  r([0, b('AC10')], 'AutoCAD drawing', 'dwg', 'image/vnd.dwg', 'data'),
  r([0, b('-----BEGIN ')], 'PEM key or certificate', 'pem', 'application/x-pem-file', 'data', ['crt', 'key', 'cer']),
  r([0, b('-----BEGIN PGP')], 'PGP data', 'asc', 'application/pgp-keys', 'data'),
  r([0, b('OggS')], 'Ogg media', 'ogg', 'audio/ogg', 'audio', ['oga', 'ogv', 'opus']),
  r([0, h('D4 C3 B2 A1')], 'Packet capture', 'pcap', 'application/vnd.tcpdump.pcap', 'data'),
  r([0, h('0A 0D 0D 0A')], 'Packet capture', 'pcapng', 'application/vnd.tcpdump.pcap', 'data'),
  r([0, b('LUKS')], 'Encrypted disk', 'luks', 'application/octet-stream', 'disk'),

  r([0, b('MZ')], 'Windows program', 'exe', 'application/vnd.microsoft.portable-executable', 'program', ['dll', 'sys', 'scr', 'msi']),
  r([0, h('7F 45 4C 46')], 'Linux program', 'elf', 'application/x-elf', 'program', ['so', 'o', '']),
  r([0, h('CF FA ED FE')], 'Mac program', 'macho', 'application/x-mach-binary', 'program', ['dylib', '']),
  r([0, h('CE FA ED FE')], 'Mac program', 'macho', 'application/x-mach-binary', 'program', ['dylib', '']),
  r([0, h('CA FE BA BE')], 'Mac program or Java class', 'class', 'application/java-vm', 'program', ['']),
  r([0, h('00 61 73 6D')], 'WebAssembly', 'wasm', 'application/wasm', 'program'),
  r([0, h('64 65 78 0A')], 'Android code', 'dex', 'application/octet-stream', 'program'),
  r([0, b('#!')], 'Script', 'sh', 'text/x-shellscript', 'code', ['py', 'pl', 'rb', 'bash', 'zsh', '']),
  r([0, h('D0 CF 11 E0 A1 B1 1A E1')], 'Old Office file', 'doc', 'application/x-ole-storage', 'document', ['xls', 'ppt', 'msg', 'msi']),
];

const OFFICE: Record<string, Omit<FileType, 'by'>> = {
  word: { name: 'Word document', ext: 'docx', alt: ['docm', 'dotx'], mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'document' },
  xl: { name: 'Excel workbook', ext: 'xlsx', alt: ['xlsm', 'xltx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'spreadsheet' },
  ppt: { name: 'PowerPoint deck', ext: 'pptx', alt: ['pptm', 'potx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'slides' },
  visio: { name: 'Visio drawing', ext: 'vsdx', mime: 'application/vnd.ms-visio.drawing', kind: 'document' },
};

const ODF: Record<string, Omit<FileType, 'by'>> = {
  'application/vnd.oasis.opendocument.text': { name: 'OpenDocument text', ext: 'odt', mime: 'application/vnd.oasis.opendocument.text', kind: 'document' },
  'application/vnd.oasis.opendocument.spreadsheet': { name: 'OpenDocument spreadsheet', ext: 'ods', mime: 'application/vnd.oasis.opendocument.spreadsheet', kind: 'spreadsheet' },
  'application/vnd.oasis.opendocument.presentation': { name: 'OpenDocument slides', ext: 'odp', mime: 'application/vnd.oasis.opendocument.presentation', kind: 'slides' },
  'application/vnd.oasis.opendocument.graphics': { name: 'OpenDocument drawing', ext: 'odg', mime: 'application/vnd.oasis.opendocument.graphics', kind: 'document' },
  'application/epub+zip': { name: 'EPUB e-book', ext: 'epub', mime: 'application/epub+zip', kind: 'document' },
};

const FTYP: [RegExp, Omit<FileType, 'by'>][] = [
  [/^(heic|heix|heim|heis|hevc|hevx)/, { name: 'HEIC image', ext: 'heic', mime: 'image/heic', kind: 'image' }],
  [/^(mif1|msf1)/, { name: 'HEIF image', ext: 'heif', alt: ['heic'], mime: 'image/heif', kind: 'image' }],
  [/^avi[fs]/, { name: 'AVIF image', ext: 'avif', mime: 'image/avif', kind: 'image' }],
  [/^crx /, { name: 'Canon raw photo', ext: 'cr3', mime: 'image/x-canon-cr3', kind: 'image' }],
  [/^qt  /, { name: 'QuickTime video', ext: 'mov', mime: 'video/quicktime', kind: 'video' }],
  [/^M4A |^M4B /, { name: 'M4A audio', ext: 'm4a', alt: ['m4b', 'aac'], mime: 'audio/mp4', kind: 'audio' }],
  [/^M4V /, { name: 'M4V video', ext: 'm4v', alt: ['mp4'], mime: 'video/x-m4v', kind: 'video' }],
  [/^3g2/, { name: '3GPP2 video', ext: '3g2', mime: 'video/3gpp2', kind: 'video' }],
  [/^3g/, { name: '3GPP video', ext: '3gp', mime: 'video/3gpp', kind: 'video' }],
  [/^f4v /, { name: 'Flash MP4 video', ext: 'f4v', mime: 'video/mp4', kind: 'video' }],
  [/./, { name: 'MP4 video', ext: 'mp4', alt: ['m4v', 'm4a'], mime: 'video/mp4', kind: 'video' }],
];

const TEXT_EXT: Record<string, Omit<FileType, 'by'>> = {};
const text = (exts: string[], name: string, mime: string, kind: Kind) => exts.forEach((e) => (TEXT_EXT[e] = { name, ext: exts[0], alt: exts.length > 1 ? exts.slice(1) : undefined, mime, kind }));
text(['txt', 'text', 'log'], 'Plain text', 'text/plain', 'text');
text(['md', 'markdown'], 'Markdown', 'text/markdown', 'text');
text(['csv'], 'CSV table', 'text/csv', 'spreadsheet');
text(['tsv', 'tab'], 'TSV table', 'text/tab-separated-values', 'spreadsheet');
text(['js', 'mjs', 'cjs', 'jsx'], 'JavaScript', 'text/javascript', 'code');
text(['ts', 'tsx', 'mts'], 'TypeScript', 'text/typescript', 'code');
text(['py'], 'Python', 'text/x-python', 'code');
text(['css', 'scss', 'less'], 'Stylesheet', 'text/css', 'code');
text(['c', 'h', 'cpp', 'hpp', 'cc'], 'C/C++ source', 'text/x-c', 'code');
text(['java', 'kt', 'swift', 'go', 'rs', 'rb', 'php', 'cs', 'lua', 'r', 'dart', 'scala'], 'Source code', 'text/plain', 'code');
text(['sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd'], 'Script', 'text/x-shellscript', 'code');
text(['sql'], 'SQL', 'application/sql', 'code');
text(['yaml', 'yml'], 'YAML', 'application/yaml', 'data');
text(['toml'], 'TOML', 'application/toml', 'data');
text(['ini', 'cfg', 'conf', 'env'], 'Settings file', 'text/plain', 'data');
text(['srt'], 'Subtitles (SRT)', 'application/x-subrip', 'text');
text(['vtt'], 'Subtitles (WebVTT)', 'text/vtt', 'text');
text(['ics'], 'Calendar', 'text/calendar', 'data');
text(['vcf'], 'Contact card', 'text/vcard', 'data');
text(['tex'], 'LaTeX', 'application/x-tex', 'document');

const ofExt = (name: string) => {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
};
export const extOf = ofExt;

function match(buf: Uint8Array, [off, bytes]: Sig): boolean {
  if (buf.length < off + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) if (bytes[i] !== null && buf[off + i] !== bytes[i]) return false;
  return true;
}

const ascii = (buf: Uint8Array, from: number, len: number) => String.fromCharCode(...buf.subarray(from, from + len));

/** Looks inside a ZIP's file names (from the central directory at the end) to tell Office files and friends apart. */
async function zipKind(file: Blob, head: Uint8Array): Promise<Omit<FileType, 'by'> | null> {
  // The first entry's name and, for ODF/EPUB, its stored contents ("mimetype").
  const nameLen = head[26] | (head[27] << 8);
  const first = ascii(head, 30, Math.min(nameLen, 200));
  if (first === 'mimetype') {
    const extra = head[28] | (head[29] << 8);
    const mt = ascii(head, 30 + nameLen + extra, 80).replace(/[^\x21-\x7e].*$/s, '');
    const hit = Object.keys(ODF).find((k) => mt.startsWith(k));
    if (hit) return ODF[hit];
  }
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 262144)).arrayBuffer());
  const names = new TextDecoder('latin1').decode(tail) + first;
  if (/\[Content_Types\]\.xml/.test(names) || /word\/|xl\/|ppt\//.test(first)) {
    if (/word\/document/.test(names)) return OFFICE.word;
    if (/xl\/workbook/.test(names)) return OFFICE.xl;
    if (/ppt\/presentation/.test(names)) return OFFICE.ppt;
    if (/visio\//.test(names)) return OFFICE.visio;
  }
  if (/Index\/Document\.iwa|Index\/Tables/.test(names)) {
    if (/Index\/Tables\/|DataList/.test(names) && /Numbers|Tables/.test(names)) return { name: 'Numbers spreadsheet', ext: 'numbers', mime: 'application/vnd.apple.numbers', kind: 'spreadsheet' };
    if (/Index\/Slide/.test(names)) return { name: 'Keynote deck', ext: 'key', mime: 'application/vnd.apple.keynote', kind: 'slides' };
    return { name: 'Pages document', ext: 'pages', mime: 'application/vnd.apple.pages', kind: 'document' };
  }
  if (/AndroidManifest\.xml/.test(names) && /classes\.dex/.test(names)) return { name: 'Android app', ext: 'apk', mime: 'application/vnd.android.package-archive', kind: 'program' };
  if (/META-INF\/MANIFEST\.MF/.test(names)) return { name: 'Java archive', ext: 'jar', alt: ['war', 'ear'], mime: 'application/java-archive', kind: 'program' };
  if (/manifest\.json/.test(names) && /install\.rdf|_locales\/|background/.test(names)) return { name: 'Browser extension', ext: 'xpi', alt: ['crx', 'zip'], mime: 'application/x-xpinstall', kind: 'program' };
  if (/mimetype/.test(names) && /content\.xml/.test(names)) {
    // The "mimetype" file says which OpenDocument kind it is; read it wherever it sits.
    try {
      const zipjs = await import('@zip.js/zip.js');
      const r = new zipjs.ZipReader(new zipjs.BlobReader(file));
      const e = (await r.getEntries()).find((x) => x.filename === 'mimetype');
      const mt = e && 'getData' in e ? (await (e as { getData: (w: unknown) => Promise<string> }).getData(new zipjs.TextWriter())).trim() : '';
      void r.close();
      if (ODF[mt]) return ODF[mt];
    } catch {
      /* fall through */
    }
  }
  if (/Payload\/[^/]+\.app\//.test(names)) return { name: 'iPhone app', ext: 'ipa', mime: 'application/octet-stream', kind: 'program' };
  if (/\.kml/.test(names) && /doc\.kml/.test(names)) return { name: 'Google Earth file', ext: 'kmz', mime: 'application/vnd.google-earth.kmz', kind: 'data' };
  if (/3D\/3dmodel\.model/.test(names)) return { name: '3D print model', ext: '3mf', mime: 'model/3mf', kind: 'data' };
  if (/\.sketch|document\.json/.test(names) && /pages\//.test(names)) return { name: 'Sketch file', ext: 'sketch', mime: 'application/octet-stream', kind: 'image' };
  return null;
}

function riffKind(head: Uint8Array): Omit<FileType, 'by'> | null {
  const t = ascii(head, 8, 4);
  if (t === 'WAVE') return { name: 'WAV audio', ext: 'wav', mime: 'audio/wav', kind: 'audio' };
  if (t === 'WEBP') return { name: 'WebP image', ext: 'webp', mime: 'image/webp', kind: 'image' };
  if (t === 'AVI ') return { name: 'AVI video', ext: 'avi', mime: 'video/x-msvideo', kind: 'video' };
  if (t === 'ACON') return { name: 'Animated cursor', ext: 'ani', mime: 'application/x-navi-animation', kind: 'image' };
  if (t === 'RMID') return { name: 'MIDI music', ext: 'rmi', mime: 'audio/midi', kind: 'audio' };
  if (t === 'CDXA') return { name: 'Video CD', ext: 'dat', mime: 'video/mpeg', kind: 'video' };
  return { name: 'RIFF file', ext: 'riff', mime: 'application/octet-stream', kind: 'other' };
}

export interface TextInfo {
  encoding: 'UTF-8' | 'UTF-8 with BOM' | 'UTF-16 LE' | 'UTF-16 BE' | 'ASCII' | 'Latin-1 or other';
  lineEnds: 'LF' | 'CRLF' | 'CR' | 'Mixed' | 'None';
}

/** Whether the bytes look like text, and which encoding. Null means binary. */
export function textInfo(buf: Uint8Array): TextInfo | null {
  if (!buf.length) return { encoding: 'ASCII', lineEnds: 'None' };
  let encoding: TextInfo['encoding'] | null = null;
  const body = buf;
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) encoding = 'UTF-8 with BOM';
  else if (buf[0] === 0xff && buf[1] === 0xfe) encoding = 'UTF-16 LE';
  else if (buf[0] === 0xfe && buf[1] === 0xff) encoding = 'UTF-16 BE';
  if (encoding?.startsWith('UTF-16')) {
    const le = encoding === 'UTF-16 LE';
    return { encoding, lineEnds: lineEnds(new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(buf.subarray(0, 65536))) };
  }
  let ctrl = 0;
  let high = 0;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c === 0) return null;
    if (c < 9 || (c > 13 && c < 32 && c !== 27)) ctrl += 1;
    if (c >= 128) high += 1;
  }
  if (ctrl > body.length * 0.02) return null;
  if (!encoding) {
    if (!high) encoding = 'ASCII';
    else {
      try {
        // A cut-off character at the very end of the sample is fine.
        new TextDecoder('utf-8', { fatal: true }).decode(trimPartial(body));
        encoding = 'UTF-8';
      } catch {
        encoding = 'Latin-1 or other';
      }
    }
  }
  return { encoding, lineEnds: lineEnds(new TextDecoder('latin1').decode(body)) };
}

function trimPartial(b: Uint8Array): Uint8Array {
  let end = b.length;
  for (let k = 1; k <= 3 && end - k >= 0; k += 1) {
    const c = b[end - k];
    if ((c & 0xc0) === 0xc0) return b.subarray(0, end - k);
    if ((c & 0x80) === 0) break;
  }
  return b;
}

function lineEnds(s: string): TextInfo['lineEnds'] {
  const crlf = (s.match(/\r\n/g) ?? []).length;
  const lf = (s.match(/(?<!\r)\n/g) ?? []).length;
  const cr = (s.match(/\r(?!\n)/g) ?? []).length;
  const kinds = [crlf, lf, cr].filter(Boolean).length;
  if (!kinds) return 'None';
  if (kinds > 1) return 'Mixed';
  return crlf ? 'CRLF' : lf ? 'LF' : 'CR';
}

/** Guesses a text file's kind from what it says. */
function textKind(s: string, ext: string): Omit<FileType, 'by'> {
  const t = s.replace(/^\ufeff/, '').trimStart();
  if (/^<\?xml[^>]*>\s*(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(t) || /^<svg[\s>]/i.test(t)) return { name: 'SVG image', ext: 'svg', mime: 'image/svg+xml', kind: 'image' };
  if (/^<!doctype html|^<html[\s>]/i.test(t)) return { name: 'Web page', ext: 'html', alt: ['htm'], mime: 'text/html', kind: 'code' };
  if (/^<\?xml/.test(t)) {
    if (/<rss[\s>]|<feed[\s>]/.test(t.slice(0, 2000))) return { name: 'News feed', ext: 'xml', alt: ['rss', 'atom'], mime: 'application/rss+xml', kind: 'data' };
    if (/<gpx[\s>]/.test(t.slice(0, 2000))) return { name: 'GPS track', ext: 'gpx', mime: 'application/gpx+xml', kind: 'data' };
    if (/<kml[\s>]/.test(t.slice(0, 2000))) return { name: 'Google Earth file', ext: 'kml', mime: 'application/vnd.google-earth.kml+xml', kind: 'data' };
    if (/<plist[\s>]/.test(t.slice(0, 2000))) return { name: 'Property list', ext: 'plist', mime: 'application/x-plist', kind: 'data' };
    return { name: 'XML data', ext: 'xml', mime: 'application/xml', kind: 'data' };
  }
  if (/^[{[]/.test(t)) {
    try {
      JSON.parse(s.replace(/^\ufeff/, ''));
      if (/"\$schema"|"type":\s*"FeatureCollection"/.test(t.slice(0, 500)) && /FeatureCollection/.test(t)) return { name: 'GeoJSON', ext: 'geojson', alt: ['json'], mime: 'application/geo+json', kind: 'data' };
      if (ext === 'ipynb') return { name: 'Jupyter notebook', ext: 'ipynb', alt: ['json'], mime: 'application/x-ipynb+json', kind: 'code' };
      return { name: 'JSON data', ext: 'json', mime: 'application/json', kind: 'data' };
    } catch {
      const lines = t.split('\n').filter(Boolean).slice(0, 5);
      if (lines.length > 1 && lines.every((l) => /^\{.*\}\s*$/.test(l))) return { name: 'JSON Lines', ext: 'jsonl', alt: ['ndjson'], mime: 'application/jsonl', kind: 'data' };
      if (ext === 'json') return { name: 'JSON data (has mistakes)', ext: 'json', mime: 'application/json', kind: 'data' };
    }
  }
  if (/^BEGIN:VCALENDAR/.test(t)) return { name: 'Calendar', ext: 'ics', mime: 'text/calendar', kind: 'data' };
  if (/^BEGIN:VCARD/.test(t)) return { name: 'Contact card', ext: 'vcf', mime: 'text/vcard', kind: 'data' };
  if (/^WEBVTT/.test(t)) return { name: 'Subtitles (WebVTT)', ext: 'vtt', mime: 'text/vtt', kind: 'text' };
  if (/^1\r?\n\d\d:\d\d:\d\d,\d{3} --> /.test(t)) return { name: 'Subtitles (SRT)', ext: 'srt', mime: 'application/x-subrip', kind: 'text' };
  if (/^%!PS/.test(t)) return { name: 'PostScript', ext: 'ps', mime: 'application/postscript', kind: 'document' };
  if (/^\\documentclass|^\\begin\{document\}/.test(t)) return { name: 'LaTeX', ext: 'tex', mime: 'application/x-tex', kind: 'document' };
  if (TEXT_EXT[ext]) return TEXT_EXT[ext];
  if (/^#!.*\b(python|node|bash|sh|zsh|perl|ruby)\b/.test(t)) return { name: 'Script', ext: 'sh', alt: ['py', 'js', 'pl', 'rb', ''], mime: 'text/x-shellscript', kind: 'code' };
  const lines = t.split(/\r?\n/).slice(0, 6).filter(Boolean);
  if (lines.length >= 2) {
    for (const [sep, ttype] of [[',', 'csv'], ['\t', 'tsv'], [';', 'csv']] as const) {
      const n = lines[0].split(sep).length;
      if (n > 1 && lines.every((l) => l.split(sep).length === n)) return { ...TEXT_EXT[ttype] };
    }
  }
  if (/^#{1,6} \S/m.test(t) && /\[[^\]]+\]\([^)]+\)|^[-*] /m.test(t)) return TEXT_EXT.md;
  return TEXT_EXT.txt;
}

/** What a file really is. */
export async function detectType(file: Blob & { name?: string }): Promise<FileType & { text: TextInfo | null }> {
  const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const ext = ofExt(file.name ?? '');
  const isoHead = file.size > 32774 && head.length < 32774 ? new Uint8Array(await file.slice(32769, 32774).arrayBuffer()) : null;
  const tinfo = textInfo(head);
  if (!file.size) return { name: 'Empty file', ext, mime: 'application/octet-stream', kind: 'other', by: 'bytes', text: null };

  // Boxes: MP4 / MOV / HEIC / AVIF.
  if (ascii(head, 4, 4) === 'ftyp') {
    const brand = ascii(head, 8, 4);
    const brands = ascii(head, 8, Math.min(head.length - 8, 64));
    const avif = /avi[fs]/.test(brands) && /^(mif1|msf1|avi)/.test(brand);
    const hit = avif ? FTYP.find(([re]) => re.test('avif'))! : FTYP.find(([re]) => re.test(brand))!;
    return { ...hit[1], by: 'bytes', text: null };
  }
  if (['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(ascii(head, 4, 4))) return { name: 'QuickTime video', ext: 'mov', alt: ['mp4'], mime: 'video/quicktime', kind: 'video', by: 'bytes', text: null };
  if (ascii(head, 0, 4) === 'RIFF') return { ...riffKind(head)!, by: 'bytes', text: null };
  if (head[0] === 0x47 && head[188] === 0x47 && (head.length < 377 || head[376] === 0x47)) return { name: 'MPEG transport stream', ext: 'ts', alt: ['m2ts', 'mts'], mime: 'video/mp2t', kind: 'video', by: 'bytes', text: null };

  if (isoHead && ascii(isoHead, 0, 5) === 'CD001') return { name: 'Disc image', ext: 'iso', mime: 'application/x-iso9660-image', kind: 'disk', by: 'bytes', text: null };

  for (const rule of RULES) {
    if (!rule.sigs.every((s) => match(head, s))) continue;
    // Text-like signatures only count when the file is text; binary ones when it isn't.
    const t = rule.t;
    if (t.ext === 'zip' && head[0] === 0x50 && head[2] === 3) {
      const inner = await zipKind(file, head);
      if (inner) return { ...inner, by: 'bytes', text: null };
    }
    if (t.ext === 'doc' && ext && ['xls', 'ppt', 'msg', 'msi', 'doc', 'pub', 'vsd'].includes(ext)) {
      const names: Record<string, string> = { xls: 'Old Excel workbook', ppt: 'Old PowerPoint deck', msg: 'Outlook message', msi: 'Windows installer', doc: 'Old Word document', pub: 'Publisher file', vsd: 'Old Visio drawing' };
      return { ...t, name: names[ext], ext, alt: undefined, kind: ext === 'xls' ? 'spreadsheet' : ext === 'ppt' ? 'slides' : ext === 'msi' ? 'program' : 'document', by: 'bytes', text: null };
    }
    if (t.ext === 'gz' && ext === 'tgz') return { ...t, name: 'TAR archive (gzip)', ext: 'tgz', alt: ['tar.gz'], by: 'bytes', text: null };
    if (t.ext === 'sh') return { ...textKind(new TextDecoder().decode(head), ext), by: 'text', text: tinfo };
    return { ...t, by: 'bytes', text: t.kind === 'text' || t.kind === 'code' || t.ext === 'pem' || t.ext === 'rtf' || t.ext === 'ps' ? tinfo : null };
  }
  if (tinfo) {
    const dec = tinfo.encoding.startsWith('UTF-16') ? new TextDecoder(tinfo.encoding === 'UTF-16 LE' ? 'utf-16le' : 'utf-16be') : new TextDecoder(tinfo.encoding === 'Latin-1 or other' ? 'latin1' : 'utf-8');
    return { ...textKind(dec.decode(head), ext), by: 'text', text: tinfo };
  }
  return { name: 'Unknown binary file', ext: ext || 'bin', mime: 'application/octet-stream', kind: 'other', by: 'name', text: null };
}

/** True when the file's extension fits what it really is. */
export function extFits(t: FileType, fileName: string): boolean {
  const ext = ofExt(fileName);
  if (t.by === 'name') return true;
  const ok = [t.ext, ...(t.alt ?? [])];
  if (ok.includes(ext)) return true;
  // Text files may have almost any extension.
  if (t.by === 'text' && (t.kind === 'text' || t.kind === 'code' || (t.kind === 'data' && !['json', 'xml'].includes(t.ext)))) return true;
  if (t.ext === 'xml' && ['xml', 'svg', 'plist', 'rss', 'xsl', 'xslt', 'xaml', 'csproj', 'resx', 'config', 'gpx', 'kml', 'drawio'].includes(ext)) return true;
  if (t.ext === 'json' && ['json', 'map', 'webmanifest', 'geojson', 'har', 'lock'].includes(ext)) return true;
  if (t.ext === 'tgz' && fileName.toLowerCase().endsWith('.tar.gz')) return true;
  if (t.ext === 'gz' && /\.(tar\.gz|svgz|gz)$/i.test(fileName)) return true;
  if (t.ext === 'zip' && ['zip', 'cbz', 'xpi', 'crx', 'nupkg', 'whl', 'sketch', 'zipx'].includes(ext)) return true;
  if (t.ext === 'rar' && ['rar', 'cbr'].includes(ext)) return true;
  if (t.ext === '7z' && ['7z', 'cb7'].includes(ext)) return true;
  if (t.ext === 'mp4' && ['mp4', 'm4v', 'm4a', 'm4b', 'mov', 'm4p'].includes(ext)) return true;
  if (t.ext === 'mov' && ['mov', 'mp4', 'qt'].includes(ext)) return true;
  if (t.ext === 'mkv' && ['mkv', 'webm', 'mka', 'mk3d'].includes(ext)) return true;
  if (t.ext === 'ogg' && ['ogg', 'oga', 'ogv', 'opus', 'ogx', 'spx'].includes(ext)) return true;
  if (t.kind === 'program' && !ext) return true;
  return false;
}

/** The extension a file should have, given what it is. */
export function rightExt(t: FileType, fileName: string): string {
  return extFits(t, fileName) ? ofExt(fileName) : t.ext;
}

export const KIND_LABEL: Record<Kind, string> = {
  image: 'Images', video: 'Videos', audio: 'Audio', document: 'Documents', spreadsheet: 'Spreadsheets', slides: 'Slides', archive: 'Archives', text: 'Text', code: 'Code', data: 'Data', font: 'Fonts', program: 'Programs', disk: 'Disk images', other: 'Other',
};

/** A quick kind from the extension alone, for lists of many files where opening each would be slow. */
export function kindFromName(name: string): Kind {
  const e = ofExt(name);
  if (/^(png|jpe?g|gif|webp|avif|heic|heif|bmp|tiff?|svg|ico|psd|raw|dng|cr2|cr3|nef|arw|jxl|icns|eps)$/.test(e)) return 'image';
  if (/^(mp4|mov|mkv|webm|avi|wmv|flv|m4v|mpe?g|3gp|ts|mts|m2ts|vob)$/.test(e)) return 'video';
  if (/^(mp3|wav|flac|aac|m4a|ogg|oga|opus|wma|aiff?|mid|midi|amr|caf)$/.test(e)) return 'audio';
  if (/^(pdf|docx?|odt|rtf|pages|epub|mobi|azw3?|tex|djvu)$/.test(e)) return 'document';
  if (/^(xlsx?|xlsm|ods|numbers|csv|tsv)$/.test(e)) return 'spreadsheet';
  if (/^(pptx?|odp|key)$/.test(e)) return 'slides';
  if (/^(zip|rar|7z|tar|gz|tgz|bz2|xz|zst|lz4|cab|iso|dmg|jar|apk|deb|rpm)$/.test(e)) return 'archive';
  if (/^(txt|md|markdown|log|srt|vtt)$/.test(e)) return 'text';
  if (/^(js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|html?|css|scss|less|sh|bash|zsh|ps1|bat|sql|vue|svelte|lua|r|dart|scala|astro)$/.test(e)) return 'code';
  if (/^(json|jsonl|ndjson|xml|ya?ml|toml|ini|cfg|conf|env|plist|sqlite3?|db|parquet|ics|vcf|geojson|gpx|kml)$/.test(e)) return 'data';
  if (/^(ttf|otf|woff2?|ttc|eot)$/.test(e)) return 'font';
  if (/^(exe|dll|msi|app|so|dylib|wasm|elf|class)$/.test(e)) return 'program';
  return 'other';
}
