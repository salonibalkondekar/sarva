// A shelf of everyday regular expressions, each with text it should and shouldn't match.
// Written for JavaScript; the tests check every example.

export interface Pattern {
  id: string;
  name: string;
  group: 'Web' | 'Numbers' | 'Dates' | 'Text' | 'IDs' | 'Code';
  pattern: string;
  flags?: string;
  note?: string;
  good: string[];
  bad: string[];
}

export const PATTERNS: Pattern[] = [
  { id: 'email', name: 'Email address', group: 'Web', pattern: "[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\\.)+[A-Za-z]{2,}", note: 'Practical, not every corner of the standard', good: ['asha@example.com', 'a.b+tag@mail.co.uk'], bad: ['asha@', 'asha@example', 'a b@example.com'] },
  { id: 'url', name: 'Web address (http or https)', group: 'Web', pattern: 'https?:\\/\\/(?:[A-Za-z0-9-]+\\.)+[A-Za-z]{2,}(?::\\d{1,5})?(?:[\\/?#][^\\s]*)?', good: ['https://example.com', 'http://sub.example.org:8080/a?b=1#c'], bad: ['example.com', 'ftp://example.com', 'https://localhost'] },
  { id: 'domain', name: 'Domain name', group: 'Web', pattern: '(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}', good: ['example.com', 'my-site.co.in'], bad: ['-bad.com', 'example', 'exa mple.com'] },
  { id: 'ipv4', name: 'IPv4 address', group: 'Web', pattern: '(?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)', good: ['192.168.1.1', '8.8.8.8', '255.255.255.255'], bad: ['256.1.1.1', '1.2.3', '01.2.3.4'] },
  { id: 'ipv6', name: 'IPv6 address', group: 'Web', pattern: '(?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,7}:|(?:[0-9A-Fa-f]{1,4}:){1,6}:[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,5}(?::[0-9A-Fa-f]{1,4}){1,2}|(?:[0-9A-Fa-f]{1,4}:){1,4}(?::[0-9A-Fa-f]{1,4}){1,3}|(?:[0-9A-Fa-f]{1,4}:){1,3}(?::[0-9A-Fa-f]{1,4}){1,4}|(?:[0-9A-Fa-f]{1,4}:){1,2}(?::[0-9A-Fa-f]{1,4}){1,5}|[0-9A-Fa-f]{1,4}:(?::[0-9A-Fa-f]{1,4}){1,6}|:(?:(?::[0-9A-Fa-f]{1,4}){1,7}|:)', good: ['2001:db8::1', '::1', 'fe80:0:0:0:200:f8ff:fe21:67cf'], bad: ['2001:db8:::1', '12345::', 'g::1'] },
  { id: 'mac', name: 'MAC address', group: 'Web', pattern: '(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}', good: ['00:1A:2B:3C:4D:5E', 'aa-bb-cc-dd-ee-ff'], bad: ['00:1A:2B:3C:4D', '00:1G:2B:3C:4D:5E'] },
  { id: 'slug', name: 'URL slug', group: 'Web', pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', good: ['hello-world', 'post-2024'], bad: ['Hello-World', 'hello--world', '-hello'] },
  { id: 'hex', name: 'Hex colour', group: 'Code', pattern: '#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})', good: ['#fff', '#0F766E', '#0f766e80'], bad: ['#ff', '0f766e', '#12345'] },
  { id: 'semver', name: 'Semantic version', group: 'Code', pattern: '(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-((?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)(?:\\.(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?', note: 'The official one from semver.org', good: ['1.0.0', '2.10.3-beta.1+build.5'], bad: ['1.0', '01.0.0', '1.0.0-'] },
  { id: 'uuid', name: 'UUID', group: 'IDs', pattern: '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}', good: ['123e4567-e89b-42d3-a456-426614174000', '01890a5d-ac96-774b-bcce-b302099a8057'], bad: ['123e4567e89b42d3a456426614174000', '123e4567-e89b-02d3-a456-426614174000'] },
  { id: 'jwt', name: 'JSON Web Token', group: 'IDs', pattern: 'eyJ[A-Za-z0-9_-]*\\.eyJ[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]*', good: ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc_DEF-123'], bad: ['abc.def.ghi', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0'] },
  { id: 'card', name: 'Card number (shape only)', group: 'Numbers', pattern: '(?:\\d{4}[ -]?){3}\\d{4}|3[47]\\d{2}[ -]?\\d{6}[ -]?\\d{5}', note: 'Checks the shape; the Luhn check digit needs code', good: ['4111 1111 1111 1111', '4111111111111111', '3782 822463 10005'], bad: ['4111 1111 1111', '4111-1111-1111-111a'] },
  { id: 'int', name: 'Whole number', group: 'Numbers', pattern: '[+-]?\\d+', good: ['42', '-7', '+300'], bad: ['4.2', '1,000', ''] },
  { id: 'decimal', name: 'Decimal number', group: 'Numbers', pattern: '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?', good: ['3.14', '-0.5', '.5', '6.02e23'], bad: ['1.2.3', 'abc', '.'] },
  { id: 'thousands', name: 'Number with thousands commas', group: 'Numbers', pattern: '\\d{1,3}(?:,\\d{3})*(?:\\.\\d+)?', good: ['1,000', '12,345,678.90', '999'], bad: ['1,00', '1000,000'] },
  { id: 'phone', name: 'Phone number (international, E.164)', group: 'Numbers', pattern: '\\+[1-9]\\d{6,14}', good: ['+919876543210', '+14155552671'], bad: ['9876543210', '+0123456789', '+1 415 555'] },
  { id: 'in-mobile', name: 'Indian mobile number', group: 'Numbers', pattern: '(?:\\+91[ -]?)?[6-9]\\d{9}', good: ['9876543210', '+91 9876543210'], bad: ['5876543210', '98765 4321'] },
  { id: 'pin', name: 'Indian PIN code', group: 'Numbers', pattern: '[1-9]\\d{2} ?\\d{3}', good: ['411001', '560 001'], bad: ['011001', '41100'] },
  { id: 'zip', name: 'US ZIP code', group: 'Numbers', pattern: '\\d{5}(?:-\\d{4})?', good: ['94105', '94105-1234'], bad: ['9410', '94105-12'] },
  { id: 'uk-post', name: 'UK postcode', group: 'Numbers', pattern: '[A-Za-z]{1,2}\\d[A-Za-z\\d]? ?\\d[A-Za-z]{2}', good: ['SW1A 1AA', 'M1 1AE', 'EC1A1BB'], bad: ['SW1A 1A', '1AA SW1'] },
  { id: 'gstin', name: 'GSTIN (India)', group: 'IDs', pattern: '\\d{2}[A-Z]{5}\\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]', good: ['27AAPFU0939F1ZV'], bad: ['27AAPFU0939F1V', '27aapfu0939f1zv'] },
  { id: 'pan', name: 'PAN (India)', group: 'IDs', pattern: '[A-Z]{5}\\d{4}[A-Z]', good: ['ABCDE1234F'], bad: ['ABCD1234F', 'abcde1234f'] },
  { id: 'iban', name: 'IBAN (shape)', group: 'IDs', pattern: '[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?', good: ['GB82 WEST 1234 5698 7654 32', 'DE89370400440532013000'], bad: ['GB82', 'gb82west12345698765432'] },
  { id: 'date-iso', name: 'Date, YYYY-MM-DD', group: 'Dates', pattern: '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])', good: ['2024-02-29', '1999-12-31'], bad: ['2024-13-01', '2024-1-5', '24-01-01'] },
  { id: 'date-dmy', name: 'Date, DD/MM/YYYY', group: 'Dates', pattern: '(?:0?[1-9]|[12]\\d|3[01])[\\/.-](?:0?[1-9]|1[0-2])[\\/.-]\\d{4}', good: ['31/12/2024', '1.2.2024', '05-06-2023'], bad: ['32/01/2024', '12/13/2024'] },
  { id: 'time', name: 'Time, 24-hour', group: 'Dates', pattern: '(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?', good: ['09:30', '23:59:59'], bad: ['24:00', '9:30', '12:60'] },
  { id: 'iso-dt', name: 'ISO 8601 date and time', group: 'Dates', pattern: '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?', good: ['2024-05-01T10:30:00Z', '2024-05-01T10:30+05:30'], bad: ['2024-05-01 10:30', '2024-05-01T10'] },
  { id: 'username', name: 'Username (3–16 letters, digits, _ .)', group: 'Text', pattern: '[A-Za-z0-9_](?:[A-Za-z0-9_.]{1,14})[A-Za-z0-9_]', good: ['asha_k', 'dev.ops'], bad: ['ab', '.asha', 'this_name_is_far_too_long'] },
  { id: 'password', name: 'Strong password', group: 'Text', pattern: '(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{12,}', note: '12+ characters with lower, upper, digit and symbol', good: ['Tr0ub4dor&3xyz', 'Correct-Horse-9'], bad: ['password123', 'Short1!', 'ALLUPPER123!!'] },
  { id: 'hashtag', name: 'Hashtag', group: 'Text', pattern: '#[\\p{L}\\p{N}_]*\\p{L}[\\p{L}\\p{N}_]*', flags: 'u', good: ['#SmallBusiness', '#café', '#web3'], bad: ['#2024', 'hash'] },
  { id: 'mention', name: '@mention', group: 'Text', pattern: '@[A-Za-z0-9_]{1,30}', good: ['@asha', '@dev_team'], bad: ['@', 'asha'] },
  { id: 'dupe-word', name: 'Repeated word (“the the”)', group: 'Text', pattern: '\\b(\\w+)\\s+\\1\\b', flags: 'i', good: ['the the', 'Is is'], bad: ['the then', 'one two'] },
  { id: 'trim', name: 'Spaces at line start or end', group: 'Text', pattern: '^[ \\t]+|[ \\t]+$', flags: 'gm', note: 'Use with replace to trim lines', good: ['  lead', 'trail  '], bad: ['none'] },
  { id: 'html-tag', name: 'HTML tag', group: 'Code', pattern: '<\\/?[A-Za-z][A-Za-z0-9-]*(?:\\s+[^\\s"\'>/=]+(?:\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s>]+))?)*\\s*\\/?>', note: 'For finding tags, not for parsing whole pages', good: ['<div>', '<a href="x">', '</p>', '<br/>'], bad: ['< div>', '<1>'] },
  { id: 'html-comment', name: 'HTML comment', group: 'Code', pattern: '<!--[\\s\\S]*?-->', good: ['<!-- note -->', '<!--\nmulti\n-->'], bad: ['<!- no ->'] },
  { id: 'js-comment', name: 'Comment in JS or C', group: 'Code', pattern: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', good: ['// note', '/* block */'], bad: ['/ not'] },
  { id: 'base64', name: 'Base64', group: 'Code', pattern: '(?:[A-Za-z0-9+\\/]{4})*(?:[A-Za-z0-9+\\/]{2}==|[A-Za-z0-9+\\/]{3}=)?', good: ['SGVsbG8=', 'SGVsbG8hIQ=='], bad: ['SGVsbG8', 'SGV$bG8='] },
  { id: 'path-unix', name: 'Unix file path', group: 'Code', pattern: '(?:\\/[^\\/\\0\\s]+)+\\/?|\\/', good: ['/usr/local/bin', '/home/asha/'], bad: ['usr/local', 'C:\\Windows'] },
  { id: 'path-win', name: 'Windows file path', group: 'Code', pattern: '[A-Za-z]:\\\\(?:[^\\\\/:*?"<>|\\r\\n]+\\\\?)*', good: ['C:\\Windows\\System32', 'D:\\'], bad: ['/usr/bin', 'C:/x'] },
];

export const GROUPS = ['Web', 'Numbers', 'Dates', 'Text', 'IDs', 'Code'] as const;

/** The pattern ready to use: with ^…$ to check a whole value, or bare to find inside text. */
export function patternFor(p: Pattern, whole: boolean): string {
  if (!whole) return p.pattern;
  return p.pattern.includes('|') ? `^(?:${p.pattern})$` : `^${p.pattern}$`;
}

/** The pattern written for another language. */
export function asCode(p: Pattern, whole: boolean, lang: 'js' | 'python' | 'php' | 'go' | 'java'): string {
  const src = patternFor(p, whole);
  const flags = (p.flags ?? '').replace('g', '');
  switch (lang) {
    case 'js':
      return `/${src.replace(/(^|[^\\])\//g, '$1\\/')}/${p.flags ?? ''}`;
    case 'python':
      return `re.compile(r"${src.replace(/"/g, '\\"')}"${flags.includes('i') ? ', re.IGNORECASE' : ''})`;
    case 'php':
      return `'/${src.replace(/'/g, "\\'").replace(/(^|[^\\])\//g, '$1\\/')}/${flags.replace('s', 's')}'`;
    case 'go':
      return `regexp.MustCompile(\`${flags ? `(?${flags.replace(/[^ims]/g, '')})` : ''}${src}\`)`;
    case 'java':
      return `Pattern.compile("${src.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"${flags.includes('i') ? ', Pattern.CASE_INSENSITIVE' : ''})`;
  }
}
