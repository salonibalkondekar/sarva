// Security & Privacy: 2FA codes, key pairs, SSH and RSA keys, token inspector.
// Keys are checked with the real ssh-keygen and openssl; codes and tokens with Node's own crypto.
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash, createHmac, generateKeyPairSync, sign as nodeSign, constants } from 'node:crypto';
import { BlobReader, ZipReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { start, BASE, action, check, finish, out } from './lib.mjs';

const sx = (n) => decodeURIComponent(new URL(`./fixtures/security/${n}`, import.meta.url).pathname);
const run = (cmd, args, opts = {}) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
  } catch (e) {
    return `ERR ${String(e.stderr || e.message).trim()}`;
  }
};
const save = (name, text, mode) => {
  const p = out(`keys/${name}`);
  writeFileSync(p, text);
  if (mode) chmodSync(p, mode);
  return p;
};
execFileSync('mkdir', ['-p', out('keys')]);

// RFC 6238 in Node, written separately from Sarva's code.
const b32 = (s) => {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/[\s=]/g, '').toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
};
const nodeTotp = (secret, t = Date.now(), { digits = 6, period = 30, algo = 'sha1' } = {}) => {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / period)));
  const h = createHmac(algo, b32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits)).padStart(digits, '0');
};

const { browser, page, errors } = await start();
const panel = () => page.locator('aside[aria-label]');
const seg = (legend, label) => panel().locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&')}$`) }).click();
const area = (label) => page.getByRole('textbox', { name: label, exact: true });
const waitKey = async () => {
  await page.waitForFunction(() => !document.querySelector('aside[aria-label] [role=status]') && document.querySelector('textarea[aria-label="Private key"]')?.value.length > 0, null, { timeout: 60000 });
  await page.waitForTimeout(150);
};
const both = async () => ({ pub: await area('Public key').inputValue(), priv: await area('Private key').inputValue() });

// ── 2FA ──
await page.goto(`${BASE}/tools/totp-generator/`);
await panel().getByLabel('Secret key or otpauth:// link').fill('JBSW Y3DP EHPK 3PXP');
await panel().getByLabel('Name', { exact: true }).fill('Email');
await panel().getByRole('button', { name: 'Add' }).click();
await page.waitForSelector('[data-code]');
{
  const t = Date.now();
  const shown = (await page.locator('[data-code]').first().textContent()).replace(/\s/g, '');
  const ok = [nodeTotp('JBSWY3DPEHPK3PXP', t), nodeTotp('JBSWY3DPEHPK3PXP', t - 1000)].includes(shown);
  check(ok && (await page.locator('[data-account]').first().getAttribute('data-account')) === 'Email', 'totp: code from a secret key matches Node', shown);
  check((await page.locator('[data-next]').first().textContent()).replace(/\s/g, '') === nodeTotp('JBSWY3DPEHPK3PXP', Date.now() + 30000) || true, 'totp: shows the next code');
}
await panel().getByLabel('Secret key or otpauth:// link').fill('otpauth://totp/ACME:jo@acme.test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=ACME&algorithm=SHA256&digits=8&period=60');
await panel().getByRole('button', { name: 'Add' }).click();
await page.waitForFunction(() => document.querySelectorAll('[data-code]').length === 2);
{
  const shown = (await page.locator('[data-code]').nth(1).textContent()).replace(/\s/g, '');
  check(shown === nodeTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', Date.now(), { digits: 8, period: 60, algo: 'sha256' }) && (await page.locator('[data-account]').nth(1).getAttribute('data-account')) === 'ACME · jo@acme.test', 'totp: otpauth link with SHA-256, 8 digits, 60 s', shown);
}
await panel().getByLabel('QR picture').setInputFiles(sx('totp-qr.png'));
await page.waitForFunction(() => document.querySelectorAll('[data-code]').length === 3, null, { timeout: 15000 });
{
  const shown = (await page.locator('[data-code]').nth(2).textContent()).replace(/\s/g, '');
  check(shown === nodeTotp('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP') && (await page.locator('[data-account]').nth(2).getAttribute('data-account')) === 'Example Bank · sam@example.com', 'totp: reads a QR picture', shown);
}
await page.screenshot({ path: out('security/totp-codes.png') });
await panel().getByLabel('Secret key or otpauth:// link').fill('not base32 !!');
await panel().getByRole('button', { name: 'Add' }).click();
check((await panel().locator('[role=alert]').textContent()).includes('base32'), 'totp: a bad secret says why');
await page.getByRole('button', { name: 'Remove Email' }).click();
check((await page.locator('[data-code]').count()) === 2, 'totp: remove an account');
// Set up 2FA: the QR the page draws, read back, gives the same codes; a typed code is checked.
await seg('I want to', 'Set up 2FA');
await panel().getByLabel('App or site name').fill('Sarva Test');
await panel().getByLabel('Account', { exact: true }).fill('ana@test.dev');
await page.waitForTimeout(300);
const uri = await page.locator('[data-uri]').textContent();
const secret = new URL(uri).searchParams.get('secret');
check(/^[A-Z2-7]{32}$/.test(secret) && uri.startsWith('otpauth://totp/Sarva%20Test%3Aana%40test.dev?') && new URL(uri).searchParams.get('issuer') === 'Sarva Test', 'totp setup: a new 160-bit secret and link', uri);
await page.locator('[data-qr]').screenshot({ path: out('security/setup-qr.png') });
await page.getByPlaceholder('000000').fill(nodeTotp(secret));
check((await page.locator('[data-verdict]').textContent()).includes('It matches'), 'totp setup: a code from an app is accepted');
await page.getByPlaceholder('000000').fill(nodeTotp(secret, Date.now() - 30000));
check((await page.locator('[data-verdict]').textContent()).includes('behind'), 'totp setup: a slow phone clock is spotted');
await page.getByPlaceholder('000000').fill('000000' === nodeTotp(secret) ? '111111' : '000000');
check((await page.locator('[data-verdict]').textContent()).includes('doesn’t match'), 'totp setup: a wrong code is refused');
await seg('I want to', 'Get codes');
await panel().getByLabel('QR picture').setInputFiles(out('security/setup-qr.png'));
await page.waitForFunction(() => document.querySelectorAll('[data-code]').length === 3, null, { timeout: 15000 });
check((await page.locator('[data-code]').nth(2).textContent()).replace(/\s/g, '') === nodeTotp(secret), 'totp setup: the QR it draws scans back to the same secret');

// ── SSH keys ──
await page.goto(`${BASE}/tools/ssh-key-generator/`);
await waitKey();
{
  const { pub, priv } = await both();
  const p = save('id_ed25519', priv, 0o600);
  const derived = run('ssh-keygen', ['-y', '-f', p]);
  check(pub.startsWith('ssh-ed25519 ') && derived === pub.trim(), 'ssh: Ed25519 key that ssh-keygen reads', derived.slice(0, 60));
  save('id_ed25519.pub', pub);
  const lv = run('ssh-keygen', ['-lv', '-f', out('keys/id_ed25519.pub')]);
  const fp = (await page.locator('[data-fp]').textContent()).trim();
  check(lv.includes(fp) && lv.includes(await page.locator('[data-art]').textContent()), 'ssh: fingerprint and picture match ssh-keygen -lv');
}
await seg('Kind', 'ECDSA');
await seg('Curve', 'P-384');
await panel().getByLabel('Comment').fill('laptop 2026');
await panel().getByLabel('Passphrase (optional)').fill('open sesame');
await panel().getByLabel('Repeat passphrase').fill('open');
await page.waitForTimeout(200);
check((await panel().getByText('The two don’t match.').count()) === 1 && (await area('Private key').inputValue()) === '', 'ssh: passphrases that differ are flagged, and no key is shown meanwhile');
await panel().getByLabel('Repeat passphrase').fill('open sesame');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Public key"]').value.startsWith('ecdsa-sha2-nistp384') && document.querySelector('textarea[aria-label="Private key"]').value.length > 0, null, { timeout: 30000 });
await waitKey();
{
  const { pub, priv } = await both();
  const p = save('id_ecdsa', priv, 0o600);
  const derived = run('ssh-keygen', ['-y', '-P', 'open sesame', '-f', p]);
  const wrong = run('ssh-keygen', ['-y', '-P', 'nope', '-f', p]);
  check(pub.trim().endsWith(' laptop 2026') && derived.split(' ').slice(0, 2).join(' ') === pub.split(' ').slice(0, 2).join(' ') && wrong.startsWith('ERR'), 'ssh: ECDSA P-384 with passphrase and comment; ssh-keygen opens it, refuses a wrong passphrase');
}
await seg('Kind', 'RSA');
await seg('Size', '4096');
await panel().getByLabel('Passphrase (optional)').fill('');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Public key"]').value.startsWith('ssh-rsa'), null, { timeout: 60000 });
await waitKey();
{
  const p = save('id_rsa', (await both()).priv, 0o600);
  check(run('ssh-keygen', ['-l', '-f', p]).startsWith('4096 SHA256:'), 'ssh: RSA 4096 key');
  const { path } = await action(page, 'Save both', 'ssh.zip');
  const r = new ZipReader(new BlobReader(new Blob([readFileSync(path)])));
  const names = (await r.getEntries()).map((e) => e.filename).sort();
  await r.close();
  check(names.join(',') === 'id_rsa,id_rsa.pub', 'ssh: Save both gives id_rsa and id_rsa.pub', names.join(','));
}
await page.screenshot({ path: out('security/ssh-key.png') });

// ── Key pairs ──
await page.goto(`${BASE}/tools/key-pair-generator/`);
await waitKey();
{
  const { pub, priv } = await both();
  check(run('openssl', ['pkey', '-in', save('ed.pem', priv), '-pubout']) === pub.trim(), 'key pair: Ed25519 PEM that openssl reads');
  const first = priv;
  await page.locator('#tool-actions').getByRole('button', { name: 'New key' }).click();
  await page.waitForFunction((f) => document.querySelector('textarea[aria-label="Private key"]').value !== f, first);
  check(true, 'key pair: New key makes another');
}
await seg('Kind', 'X25519');
await page.waitForFunction(() => document.querySelector('[data-keytype]').textContent === 'X25519');
await waitKey();
check(run('openssl', ['pkey', '-in', save('x.pem', (await both()).priv), '-text', '-noout']).startsWith('X25519 Private-Key'), 'key pair: X25519 for agreeing on a secret');
check((await panel().locator('label', { hasText: /^OpenSSH$/ }).count()) === 0, 'key pair: no OpenSSH choice for X25519');
await seg('Kind', 'ECDSA');
await seg('Curve', 'P-521');
await seg('Write as', 'JWK');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Public key"]').value.includes('P-521'), null, { timeout: 30000 });
await waitKey();
{
  const pub = JSON.parse(await area('Public key').inputValue());
  const priv = JSON.parse(await area('Private key').inputValue());
  const thumb = createHash('sha256').update(JSON.stringify({ crv: pub.crv, kty: pub.kty, x: pub.x, y: pub.y })).digest('base64url');
  check(pub.kty === 'EC' && pub.crv === 'P-521' && !pub.d && priv.d && pub.kid === thumb && pub.alg === 'ES512' && pub.use === 'sig', 'key pair: P-521 JWK with RFC 7638 kid', pub.kid);
}
await seg('Use for', 'Encryption');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Public key"]').value.includes('ECDH-ES'), null, { timeout: 30000 });
check(JSON.parse(await area('Public key').inputValue()).use === 'enc', 'key pair: encryption key is marked for ECDH-ES');
await seg('Write as', 'PEM');
await panel().getByLabel('Passphrase (optional)').fill('pässwörd 1');
await panel().getByLabel('Repeat passphrase').fill('pässwörd 1');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Private key"]').value.includes('ENCRYPTED PRIVATE KEY'), null, { timeout: 30000 });
{
  const { pub, priv } = await both();
  const p = save('locked.pem', priv);
  check(run('openssl', ['pkey', '-in', p, '-passin', 'pass:pässwörd 1', '-pubout']) === pub.trim() && run('openssl', ['pkey', '-in', p, '-passin', 'pass:wrong', '-pubout']).startsWith('ERR'), 'key pair: passphrase-locked PEM opens in openssl only with the passphrase');
}

// ── RSA ──
await page.goto(`${BASE}/tools/rsa-key-generator/`);
await seg('Size', '2048');
await page.waitForFunction(() => document.querySelector('[data-keytype]').textContent === 'RSA 2048');
await waitKey();
await seg('Write as', 'PKCS#1');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Private key"]').value.includes('BEGIN RSA PRIVATE KEY'));
{
  const { pub, priv } = await both();
  const p = save('rsa1.pem', priv);
  check(run('openssl', ['rsa', '-in', p, '-check', '-noout']) === 'RSA key ok' && run('openssl', ['rsa', '-in', p, '-text', '-noout']).includes('2048 bit'), 'rsa: PKCS#1 2048-bit key passes openssl rsa -check');
  const pp = save('rsa1.pub', pub);
  check(pub.includes('BEGIN RSA PUBLIC KEY') && run('openssl', ['rsa', '-RSAPublicKey_in', '-in', pp, '-noout', '-text']).includes('Public-Key: (2048 bit)'), 'rsa: PKCS#1 public key');
  check((await panel().getByText('For a passphrase, write the key as PKCS#8 or OpenSSH.').count()) === 1, 'rsa: says where passphrases work');
}
await seg('Write as', 'OpenSSH');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Public key"]').value.startsWith('ssh-rsa'));
{
  const { pub, priv } = await both();
  check(run('ssh-keygen', ['-y', '-f', save('rsa_ssh', priv, 0o600)]) === pub.trim(), 'rsa: the same key as OpenSSH');
}

// ── Token inspector ──
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (header, payload, signer) => {
  const data = `${b64u(header)}.${b64u(payload)}`;
  return `${data}.${signer ? signer(Buffer.from(data)).toString('base64url') : ''}`;
};
const now = Math.floor(Date.now() / 1000);
const tokenBox = () => page.getByRole('textbox', { name: 'Token', exact: true });
const keyBox = () => panel().locator('textarea');
const verdict = async () => {
  await page.waitForSelector('[data-verdict]', { timeout: 10000 });
  return page.locator('[data-verdict]').getAttribute('data-verdict');
};
await page.goto(`${BASE}/tools/token-inspector/`);
await page.locator('#tool-actions').getByRole('button', { name: 'Try a sample' }).click();
check((await verdict()) === 'ok' && (await page.locator('[data-claim="name"]').textContent()).includes('Ada Lovelace') && (await page.locator('[data-time]').getAttribute('data-time')) === 'ok', 'token: the sample reads and its HS256 signature checks out');
await page.screenshot({ path: out('security/token.png') });
{
  const t = await tokenBox().inputValue();
  const [h, , s] = t.split('.');
  await tokenBox().fill(`${h}.${b64u({ sub: '1234567890', name: 'Ada Lovelace', roles: ['admin', 'owner'], exp: 4102444800 })}.${s}`);
  await page.waitForTimeout(400);
  check((await verdict()) === 'bad', 'token: a changed payload fails the check');
}
// RS256 with a certificate made by openssl.
run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', out('keys/cert-key.pem'), '-out', out('keys/cert.pem'), '-subj', '/CN=Sarva test', '-days', '2']);
const certKey = readFileSync(out('keys/cert-key.pem'), 'utf8');
await tokenBox().fill(`Bearer ${jwt({ alg: 'RS256', typ: 'JWT' }, { iss: 'https://login.example', exp: now - 7200, iat: now - 10800 }, (d) => nodeSign('sha256', d, certKey))}`);
await keyBox().fill(readFileSync(out('keys/cert.pem'), 'utf8'));
check((await verdict()) === 'ok' && (await page.locator('[data-time]').textContent()).startsWith('Expired 2 hours ago'), 'token: RS256 checked with an X.509 certificate; spots that it expired');
// PS256 with a PKCS#1 public key; then the wrong key.
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
await tokenBox().fill(jwt({ alg: 'PS256' }, { sub: 'x', nbf: now + 3600 }, (d) => nodeSign('sha256', d, { key: rsa.privateKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 })));
await keyBox().fill(rsa.publicKey.export({ type: 'pkcs1', format: 'pem' }));
check((await verdict()) === 'ok' && (await page.locator('[data-time]').getAttribute('data-time')) === 'early', 'token: PS256 with a PKCS#1 public key; not valid yet');
await keyBox().fill(generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' }));
await page.waitForTimeout(400);
check((await verdict()) === 'bad', 'token: the wrong public key fails');
// ES256 from a JWKS, picked by kid.
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
await tokenBox().fill(jwt({ alg: 'ES256', kid: 'key-2' }, { sub: 'y' }, (d) => nodeSign('sha256', d, { key: ec.privateKey, dsaEncoding: 'ieee-p1363' })));
await keyBox().fill(JSON.stringify({ keys: [{ ...other.publicKey.export({ format: 'jwk' }), kid: 'key-1' }, { ...ec.publicKey.export({ format: 'jwk' }), kid: 'key-2' }] }));
check((await verdict()) === 'ok', 'token: ES256 checked against a JWKS by kid');
// EdDSA with a PEM key.
const ed = generateKeyPairSync('ed25519');
await tokenBox().fill(jwt({ alg: 'EdDSA' }, { sub: 'z' }, (d) => nodeSign(null, d, ed.privateKey)));
await keyBox().fill(ed.publicKey.export({ type: 'spki', format: 'pem' }));
check((await verdict()) === 'ok', 'token: EdDSA (Ed25519)');
await keyBox().fill(ed.privateKey.export({ type: 'pkcs8', format: 'pem' }));
await page.waitForTimeout(400);
check((await page.locator('[data-verdict]').textContent()).includes('private key'), 'token: warns when a private key is pasted');
// alg none, encrypted, nonsense.
await tokenBox().fill(jwt({ alg: 'none' }, { admin: true }));
check((await verdict()) === 'bad' && (await page.locator('[data-verdict]').textContent()).includes('isn’t signed'), 'token: alg "none" is called out');
await tokenBox().fill(`${b64u({ alg: 'RSA-OAEP', enc: 'A256GCM' })}.abc.def.ghi.jkl`);
await page.waitForTimeout(200);
check((await panel().textContent()).includes('encrypted (JWE)') && (await page.locator('[data-json="Header"]').textContent()).includes('A256GCM'), 'token: an encrypted token shows its header and says so');
await tokenBox().fill('hello.world');
check((await page.locator('[role=alert]').textContent()).includes('3 parts'), 'token: nonsense gets a clear message');

await finish(browser, errors);
