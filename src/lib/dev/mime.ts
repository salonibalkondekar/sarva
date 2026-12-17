// File extensions and their media (MIME) types. One line each: extensions | type | name.

export type MimeGroup = 'Text & code' | 'Images' | 'Audio' | 'Video' | 'Documents' | 'Archives' | 'Fonts' | 'Data' | 'Apps & other';

const TABLE: Record<MimeGroup, string> = {
  'Text & code': `
txt text log|text/plain|Plain text
html htm|text/html|Web page
css|text/css|Style sheet
js mjs cjs|text/javascript|JavaScript
ts mts cts|application/typescript|TypeScript
jsx|text/jsx|JSX
tsx|text/tsx|TSX
md markdown|text/markdown|Markdown
csv|text/csv|Comma-separated values
tsv tab|text/tab-separated-values|Tab-separated values
xml|application/xml|XML
xhtml|application/xhtml+xml|XHTML page
rtf|application/rtf|Rich Text Format
ics ical|text/calendar|Calendar (iCalendar)
vcf vcard|text/vcard|Contact card (vCard)
srt|application/x-subrip|SubRip subtitles
vtt|text/vtt|Web subtitles (WebVTT)
py|text/x-python|Python
rb|text/x-ruby|Ruby
php|application/x-httpd-php|PHP
java|text/x-java-source|Java
c h|text/x-c|C
cpp cc cxx hpp|text/x-c++src|C++
cs|text/x-csharp|C#
go|text/x-go|Go
rs|text/rust|Rust
swift|text/x-swift|Swift
kt kts|text/x-kotlin|Kotlin
sh bash zsh|application/x-sh|Shell script
ps1|text/x-powershell|PowerShell
sql|application/sql|SQL
scss|text/x-scss|SCSS
less|text/x-less|Less
vue|text/x-vue|Vue component
svelte|text/x-svelte|Svelte component
diff patch|text/x-diff|Diff / patch
ini cfg conf|text/plain|Settings file
env|text/plain|Environment variables
tex latex|application/x-tex|LaTeX
bib|application/x-bibtex|BibTeX`,
  Images: `
png|image/png|PNG image
jpg jpeg jpe jfif|image/jpeg|JPEG image
gif|image/gif|GIF image
webp|image/webp|WebP image
avif|image/avif|AVIF image
svg svgz|image/svg+xml|SVG vector image
ico|image/vnd.microsoft.icon|Icon (ICO)
bmp|image/bmp|Bitmap
tif tiff|image/tiff|TIFF image
heic|image/heic|HEIC photo (iPhone)
heif|image/heif|HEIF image
jxl|image/jxl|JPEG XL image
apng|image/apng|Animated PNG
psd|image/vnd.adobe.photoshop|Photoshop document
ai|application/postscript|Illustrator file
eps|application/postscript|Encapsulated PostScript
raw|image/x-raw|Camera raw
cr2|image/x-canon-cr2|Canon raw
cr3|image/x-canon-cr3|Canon raw (CR3)
nef|image/x-nikon-nef|Nikon raw
arw|image/x-sony-arw|Sony raw
dng|image/x-adobe-dng|Digital negative (DNG)
xcf|image/x-xcf|GIMP image
tga|image/x-tga|Targa image
exr|image/x-exr|OpenEXR image
qoi|image/qoi|Quite OK Image`,
  Audio: `
mp3|audio/mpeg|MP3 audio
wav|audio/wav|WAV audio
ogg oga|audio/ogg|Ogg audio
opus|audio/opus|Opus audio
flac|audio/flac|FLAC audio
aac|audio/aac|AAC audio
m4a|audio/mp4|M4A audio
weba|audio/webm|WebM audio
aif aiff|audio/aiff|AIFF audio
mid midi|audio/midi|MIDI
amr|audio/amr|AMR voice recording
wma|audio/x-ms-wma|Windows Media Audio
caf|audio/x-caf|Core Audio file
m3u|audio/x-mpegurl|Playlist (M3U)
pls|audio/x-scpls|Playlist (PLS)`,
  Video: `
mp4 m4v|video/mp4|MP4 video
webm|video/webm|WebM video
mov qt|video/quicktime|QuickTime video
mkv|video/x-matroska|Matroska video
avi|video/x-msvideo|AVI video
wmv|video/x-ms-wmv|Windows Media Video
flv|video/x-flv|Flash video
ogv|video/ogg|Ogg video
3gp|video/3gpp|3GP video
3g2|video/3gpp2|3G2 video
ts m2ts|video/mp2t|MPEG transport stream
mpg mpeg|video/mpeg|MPEG video
m3u8|application/vnd.apple.mpegurl|HLS playlist
mpd|application/dash+xml|DASH manifest`,
  Documents: `
pdf|application/pdf|PDF document
doc|application/msword|Word document (old)
docx|application/vnd.openxmlformats-officedocument.wordprocessingml.document|Word document
dotx|application/vnd.openxmlformats-officedocument.wordprocessingml.template|Word template
xls|application/vnd.ms-excel|Excel workbook (old)
xlsx|application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|Excel workbook
xlsm|application/vnd.ms-excel.sheet.macroEnabled.12|Excel workbook with macros
ppt|application/vnd.ms-powerpoint|PowerPoint (old)
pptx|application/vnd.openxmlformats-officedocument.presentationml.presentation|PowerPoint presentation
odt|application/vnd.oasis.opendocument.text|OpenDocument text
ods|application/vnd.oasis.opendocument.spreadsheet|OpenDocument spreadsheet
odp|application/vnd.oasis.opendocument.presentation|OpenDocument presentation
odg|application/vnd.oasis.opendocument.graphics|OpenDocument drawing
pages|application/vnd.apple.pages|Apple Pages
numbers|application/vnd.apple.numbers|Apple Numbers
key|application/vnd.apple.keynote|Apple Keynote
epub|application/epub+zip|EPUB e-book
mobi|application/x-mobipocket-ebook|Kindle e-book (MOBI)
azw azw3|application/vnd.amazon.ebook|Kindle e-book
djvu|image/vnd.djvu|DjVu document
xps|application/vnd.ms-xpsdocument|XPS document
ps|application/postscript|PostScript
eml|message/rfc822|Email message
msg|application/vnd.ms-outlook|Outlook message
one|application/onenote|OneNote`,
  Archives: `
zip|application/zip|ZIP archive
gz gzip|application/gzip|Gzip archive
tgz|application/gzip|Gzipped tar
tar|application/x-tar|Tar archive
bz2|application/x-bzip2|Bzip2 archive
xz|application/x-xz|XZ archive
zst|application/zstd|Zstandard archive
br|application/x-brotli|Brotli compressed
7z|application/x-7z-compressed|7-Zip archive
rar|application/vnd.rar|RAR archive
cab|application/vnd.ms-cab-compressed|Cabinet archive
iso|application/x-iso9660-image|Disc image (ISO)
dmg|application/x-apple-diskimage|Mac disk image
lz|application/x-lzip|Lzip archive
jar|application/java-archive|Java archive
war|application/java-archive|Java web archive`,
  Fonts: `
woff|font/woff|Web font (WOFF)
woff2|font/woff2|Web font (WOFF2)
ttf|font/ttf|TrueType font
otf|font/otf|OpenType font
ttc|font/collection|Font collection
eot|application/vnd.ms-fontobject|Embedded OpenType (old IE)`,
  Data: `
json|application/json|JSON
jsonld|application/ld+json|JSON-LD
ndjson jsonl|application/x-ndjson|JSON lines
geojson|application/geo+json|GeoJSON
yaml yml|application/yaml|YAML
toml|application/toml|TOML
proto|text/x-protobuf|Protocol Buffers schema
pb|application/x-protobuf|Protocol Buffers data
avro|application/avro|Avro data
parquet|application/vnd.apache.parquet|Parquet data
arrow|application/vnd.apache.arrow.file|Arrow data
sqlite db sqlite3|application/vnd.sqlite3|SQLite database
mdb accdb|application/x-msaccess|Access database
gpx|application/gpx+xml|GPS track (GPX)
kml|application/vnd.google-earth.kml+xml|Google Earth (KML)
kmz|application/vnd.google-earth.kmz|Google Earth (KMZ)
rss|application/rss+xml|RSS feed
atom|application/atom+xml|Atom feed
webmanifest|application/manifest+json|Web app manifest
map|application/json|Source map
wasm|application/wasm|WebAssembly
bin dat|application/octet-stream|Binary data
stl|model/stl|3D model (STL)
obj|model/obj|3D model (OBJ)
gltf|model/gltf+json|3D model (glTF)
glb|model/gltf-binary|3D model (GLB)
usdz|model/vnd.usdz+zip|3D model (USDZ)`,
  'Apps & other': `
exe|application/vnd.microsoft.portable-executable|Windows program
msi|application/x-msi|Windows installer
dll|application/vnd.microsoft.portable-executable|Windows library
apk|application/vnd.android.package-archive|Android app
aab|application/octet-stream|Android app bundle
ipa|application/octet-stream|iPhone app
deb|application/vnd.debian.binary-package|Debian package
rpm|application/x-rpm|RPM package
appimage|application/x-executable|Linux AppImage
pkg|application/octet-stream|Mac installer
app|application/octet-stream|Mac application
swf|application/x-shockwave-flash|Flash (retired)
crx|application/x-chrome-extension|Chrome extension
xpi|application/x-xpinstall|Firefox add-on
torrent|application/x-bittorrent|Torrent
pem crt cer|application/x-x509-ca-cert|Certificate
p12 pfx|application/x-pkcs12|Certificate bundle (PKCS#12)
csr|application/pkcs10|Certificate request
asc sig|application/pgp-signature|PGP signature
gpg pgp|application/pgp-encrypted|PGP encrypted
url|application/internet-shortcut|Internet shortcut
lnk|application/x-ms-shortcut|Windows shortcut`,
};

export interface MimeRow {
  exts: string[];
  type: string;
  name: string;
  group: MimeGroup;
}

export const MIMES: MimeRow[] = (Object.entries(TABLE) as [MimeGroup, string][]).flatMap(([group, text]) =>
  text
    .trim()
    .split('\n')
    .map((l) => {
      const [e, type, name] = l.split('|');
      return { exts: e.split(' '), type, name, group };
    }),
);
export const MIME_GROUPS = Object.keys(TABLE) as MimeGroup[];

/** Rows whose extension, type or name matches the search. ".png", "png", "image/png" and "photoshop" all work. */
export function findMime(q: string): MimeRow[] {
  const dotted = /^\*?\./.test(q.trim());
  const t = q.trim().toLowerCase().replace(/^\*?\./, '');
  if (!t) return MIMES;
  if (dotted) {
    const exactExt = MIMES.filter((r) => r.exts.includes(t));
    return [...exactExt, ...MIMES.filter((r) => !exactExt.includes(r) && r.exts.some((e) => e.startsWith(t)))];
  }
  const exact = MIMES.filter((r) => r.exts.includes(t) || r.type === t);
  const rest = MIMES.filter((r) => !exact.includes(r) && (r.exts.some((e) => e.startsWith(t)) || r.type.includes(t) || r.name.toLowerCase().includes(t)));
  return [...exact, ...rest];
}
