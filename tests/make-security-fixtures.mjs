// Files for the Security & Privacy tests, made with tools other than Sarva:
// the real `openssl` program, macOS `shasum`, and the reference age library in Node.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import { Encrypter, generateIdentity, identityToRecipient, armor } from 'age-encryption';

const dir = decodeURIComponent(new URL('./fixtures/security/', import.meta.url).pathname);
mkdirSync(dir, { recursive: true });
const fx = (n) => decodeURIComponent(new URL(`./fixtures/${n}`, import.meta.url).pathname);

// The files to lock and hash.
copyFileSync(fx('photo.jpg'), `${dir}photo.jpg`);
copyFileSync(fx('letter.txt'), `${dir}letter.txt`);
writeFileSync(`${dir}notes.md`, '# Notes\n\nPlain words, ünïcödé and emoji 🔐.\n');

// OpenSSL: the default PBKDF2 (10,000 rounds), a custom round count, and the two older key methods.
const PASS = 'correct horse battery staple';
const ssl = (args, out) => execFileSync('openssl', ['enc', '-aes-256-cbc', '-salt', '-in', `${dir}letter.txt`, '-out', `${dir}${out}`, '-pass', `pass:${PASS}`, ...args]);
ssl(['-pbkdf2'], 'letter-pbkdf2.txt.enc');
ssl(['-pbkdf2', '-iter', '250000'], 'letter-iter250k.txt.enc');
ssl(['-md', 'sha256'], 'letter-old-sha256.txt.enc');
ssl(['-md', 'md5'], 'letter-old-md5.txt.enc');

// A checksum list from macOS shasum, plus one wrong line.
const sums = execFileSync('shasum', ['-a', '256', 'photo.jpg', 'letter.txt', 'notes.md'], { cwd: dir, encoding: 'utf8' });
writeFileSync(`${dir}SHA256SUMS`, sums.replace(/^[0-9a-f]{64}(?=  notes\.md)/m, '0'.repeat(64)) + `${'1'.repeat(64)}  missing.bin\n`);

// age: a file locked with a password, and one locked for a key, by the reference library.
const e1 = new Encrypter();
e1.setPassphrase(PASS);
writeFileSync(`${dir}notes.md.age`, await e1.encrypt(readFileSync(`${dir}notes.md`)));
const id = await generateIdentity();
const rcpt = await identityToRecipient(id);
writeFileSync(`${dir}key.txt`, `# created: by the test\n# public key: ${rcpt}\n${id}\n`);
writeFileSync(`${dir}recipient.txt`, `${rcpt}\n`);
const e2 = new Encrypter();
e2.addRecipient(rcpt);
writeFileSync(`${dir}photo.jpg.age`, await e2.encrypt(readFileSync(`${dir}photo.jpg`)));
const e3 = new Encrypter();
e3.setPassphrase(PASS);
writeFileSync(`${dir}message.txt`, armor.encode(await e3.encrypt('Meet at the old bridge at noon.')));
// A damaged copy: one byte flipped in the middle of the locked data.
const bad = new Uint8Array(readFileSync(`${dir}notes.md.age`));
bad[bad.length - 20] ^= 1;
writeFileSync(`${dir}damaged.md.age`, bad);
console.log('security fixtures written to', dir);

// A 2FA setup QR code as a PNG, like a screenshot of a sign-up page (drawn here, read in the page by jsQR).
{
  const { encode } = await import('uqr');
  const { deflateSync } = await import('node:zlib');
  const uri = 'otpauth://totp/Example%20Bank:sam%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Example%20Bank';
  const { data } = encode(uri, { ecc: 'M', border: 4 });
  const n = data.length;
  const scale = 8;
  const size = n * scale + 80;
  const raw = Buffer.alloc((size * 3 + 1) * size, 255);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const mx = Math.floor((x - 40) / scale);
      const my = Math.floor((y - 40) / scale);
      const dark = mx >= 0 && my >= 0 && mx < n && my < n && data[my][mx];
      if (dark) raw.fill(0, y * (size * 3 + 1) + 1 + x * 3, y * (size * 3 + 1) + 1 + x * 3 + 3);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, body) => { const len = Buffer.alloc(4); len.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(type), body]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([len, tb, c]); };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(`${dir}totp-qr.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// A photo that gives a lot away: GPS, owner name, copyright, camera serial number, and a hidden preview
// that shows a different picture (as if the photo had been cropped after the preview was made).
{
  const tmp = `${dir}thumb-src.jpg`;
  execFileSync('sips', ['-Z', '120', '-s', 'format', 'jpeg', fx('greenscreen.png'), '--out', tmp], { stdio: 'ignore' });
  const thumb = readFileSync(tmp);
  const ascii = (s) => Buffer.from(s + '\0', 'latin1');
  const rat = (pairs) => Buffer.concat(pairs.map(([n, d]) => { const b = Buffer.alloc(8); b.writeUInt32BE(n); b.writeUInt32BE(d, 4); return b; }));
  // An IFD at `at`: 12-byte entries, then the values that don't fit in 4 bytes.
  const ifd = (entries, at, next = 0) => {
    const head = Buffer.alloc(2 + entries.length * 12 + 4);
    head.writeUInt16BE(entries.length);
    let dataAt = at + head.length;
    const data = [];
    entries.forEach(([tag, type, count, value], i) => {
      const o = 2 + i * 12;
      head.writeUInt16BE(tag, o); head.writeUInt16BE(type, o + 2); head.writeUInt32BE(count, o + 4);
      if (Buffer.isBuffer(value) && value.length > 4) { head.writeUInt32BE(dataAt, o + 8); data.push(value); dataAt += value.length + (value.length % 2); if (value.length % 2) data.push(Buffer.alloc(1)); }
      else if (Buffer.isBuffer(value)) value.copy(head, o + 8);
      else if (type === 3) head.writeUInt16BE(value, o + 8);
      else head.writeUInt32BE(value, o + 8);
    });
    head.writeUInt32BE(next, 2 + entries.length * 12);
    return Buffer.concat([head, ...data]);
  };
  const size = (entries) => ifd(entries, 0).length;
  const exifE = [[0x9003, 2, 20, ascii('2024:06:01 18:42:07')], [0xa431, 2, 11, ascii('SN-48213397')]];
  const gpsE = [[1, 2, 2, ascii('N')], [2, 5, 3, rat([[48, 1], [51, 1], [2974, 100]])], [3, 2, 2, ascii('E')], [4, 5, 3, rat([[2, 1], [17, 1], [4012, 100]])]];
  const ifd0E = (exifAt, gpsAt) => [[0x010f, 2, 6, ascii('Canon')], [0x0110, 2, 13, ascii('Canon EOS R6')], [0x013b, 2, 11, ascii('Jo Example')], [0x8298, 2, 17, ascii('(c) 2024 Jo Ex.')], [0x8769, 4, 1, exifAt], [0x8825, 4, 1, gpsAt]];
  const ifd1E = (thumbAt) => [[0x0103, 3, 1, 6], [0x0201, 4, 1, thumbAt], [0x0202, 4, 1, thumb.length]];
  const at0 = 8;
  const atExif = at0 + size(ifd0E(0, 0));
  const atGps = atExif + size(exifE);
  const at1 = atGps + size(gpsE);
  const atThumb = at1 + size(ifd1E(0));
  const tiff = Buffer.concat([Buffer.from('MM\0\x2a\0\0\0\x08', 'latin1'), ifd(ifd0E(atExif, atGps), at0, at1), ifd(exifE, atExif), ifd(gpsE, atGps), ifd(ifd1E(atThumb), at1), thumb]);
  const app1Body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (app1Body.length + 2) >> 8, (app1Body.length + 2) & 255]), app1Body]);
  // The photo itself, with any EXIF it already had taken out first.
  const src = readFileSync(fx('photo.jpg'));
  const parts = [src.subarray(0, 2)];
  let i = 2;
  while (src[i] === 0xff && src[i + 1] >= 0xe0 && src[i + 1] <= 0xef) { const len = src.readUInt16BE(i + 2); if (src[i + 1] !== 0xe1) parts.push(src.subarray(i, i + 2 + len)); i += 2 + len; }
  writeFileSync(`${dir}revealing.jpg`, Buffer.concat([parts[0], app1, ...parts.slice(1), src.subarray(i)]));
  execFileSync('rm', [tmp]);
}
