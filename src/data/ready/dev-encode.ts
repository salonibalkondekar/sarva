import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const c = (d: string, icon = 'M8 7l-5 5 5 5M16 7l5 5-5 5') => t('codec', d, icon);

const tools: Record<string, ReadyInfo> = {
  'base64-encoder': c('Text or any file to Base64: standard or URL-safe, with or without padding, or a data: URL for images.'),
  'base64-decoder': c('Base64 back to text, or to a file you can save. Copes with URL-safe Base64, missing padding and data: URLs.'),
  'url-encoder': c('Percent-encode a value, a whole URL or form data, the way browsers do.'),
  'url-decoder': c('Turn %20 and friends back into readable text. Broken sequences are left alone, not lost.'),
  'html-encoder': c('Escape < > & and quotes for HTML, and optionally every non-ASCII character, as names or numbers.'),
  'html-decoder': c('Turn &amp;, &#233; and all 2,000+ named entities back into characters.'),
  'hex-encoder': c('Text or any file as hex bytes, with spaces, colons, 0x or \\x as you like.'),
  'hex-decoder': c('Hex bytes back to text or a file. Spaces, 0x, \\x and colons are all fine.'),
  'binary-converter': c('Text to 0s and 1s and back, per UTF-8 byte or per character. Spots which way to go.', 'M6 4v6M10 4h2v6M6 14h2v6M12 14v6M16 4v6M18 14h2v6'),
  'ascii-converter': c('Text to character codes (72 105) and back. Per byte or per character.'),
  'octal-converter': c('Text to octal codes and back, per byte or per character.'),
  'unicode-escape-converter': c('Write characters as \\u00e9, \\u{1F600}, Python, CSS or HTML escapes, and read them back.'),
  'code-point-converter': c('Text to Unicode code points (U+0048) and back, in U+, 0x or decimal.'),
  base32: c('Base32 encode and decode: standard, hex and Crockford alphabets. Works on files too.'),
  rot13: c('ROT13, ROT18 (with digits), ROT47 (all symbols) or any shift you choose.', 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4'),
  'morse-code-translator': t('morse-code-translator', 'Text to Morse and back, then hear it with a blinking light, set its speed and tone, or save it as a sound file.', 'M4 12h2M9 12h6M18 12h2'),
  'unicode-character-inspector': t('unicode-character-inspector', 'See every character in some text: its name, code and bytes. Finds invisible characters, odd spaces and look-alike letters.', 'M11 11a4 4 0 1 0 0 .01M14 14l6 6'),
};

export default tools;
