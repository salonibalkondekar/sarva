// Builds the fixtures for the Files & Archives tests: a small project folder
// and the same folder packed as ZIP (plain, ZipCrypto, AES), 7z, TAR and TAR.GZ.
import { mkdirSync, writeFileSync, copyFileSync, rmSync, readFileSync, utimesSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ZipWriter, BlobWriter, BlobReader, configure } from '@zip.js/zip.js';

configure({ useWebWorkers: false });
const F = new URL('./fixtures/', import.meta.url).pathname;
const dir = join(F, 'project');
rmSync(dir, { recursive: true, force: true });
const put = (p, data) => {
  mkdirSync(join(dir, p, '..'), { recursive: true });
  writeFileSync(join(dir, p), data);
};
put('README.md', '# Project\n\nA small folder for tests.\n');
put('notes/todo.txt', 'buy milk\nwrite tests\n');
put('notes/todo copy.txt', 'buy milk\nwrite tests\n'); // duplicate of todo.txt
put('notes/empty.txt', '');
put('notes/ideas – naïve café.md', 'Unicode name test\n');
put('data/sales.csv', readFileSync(join(F, 'sales.csv')));
put('data/old/sales-backup.csv', readFileSync(join(F, 'sales.csv'))); // duplicate
put('images/photo.jpg', readFileSync(join(F, 'photo.jpg')));
put('images/really-a-png.jpg', readFileSync(join(F, 'wide.png'))); // wrong extension
put('images/logo.svg', readFileSync(join(F, 'logo.svg')));
put('docs/report.docx', readFileSync(join(F, 'report.docx')));
put('docs/sample.pdf', readFileSync(join(F, 'sample.pdf')));
put('big/random.bin', Buffer.from(Array.from({ length: 300000 }, (_, i) => (i * 2654435761) >>> 24)));
const when = new Date('2024-03-15T10:30:00Z');
for (const p of ['README.md', 'notes/todo.txt', 'images/photo.jpg']) utimesSync(join(dir, p), when, when);

const files = execFileSync('find', ['.', '-type', 'f'], { cwd: dir, encoding: 'utf8' }).trim().split('\n').map((p) => p.replace(/^\.\//, '')).sort();

async function zipWith(name, opts) {
  const w = new ZipWriter(new BlobWriter('application/zip'), opts);
  for (const p of files) await w.add(`project/${p}`, new BlobReader(new Blob([readFileSync(join(dir, p))])), { lastModDate: when });
  writeFileSync(join(F, name), Buffer.from(await (await w.close()).arrayBuffer()));
}
await zipWith('project.zip', {});
await zipWith('locked-aes.zip', { password: 'open sesame', encryptionStrength: 3 });
await zipWith('locked-zipcrypto.zip', { password: 'open sesame', zipCrypto: true });
rmSync(join(F, 'project.7z'), { force: true });
execFileSync('tar', ['--format', '7zip', '-cf', join(F, 'project.7z'), 'project'], { cwd: F });
execFileSync('tar', ['--format', 'ustar', '-cf', join(F, 'project.tar'), 'project'], { cwd: F });
execFileSync('tar', ['--format', 'ustar', '-czf', join(F, 'project.tar.gz'), 'project'], { cwd: F });
execFileSync('sh', ['-c', `gzip -c notes.txt > notes.txt.gz`], { cwd: F });
// A ZIP whose entry tries to escape the folder it is unpacked into.
{
  const w = new ZipWriter(new BlobWriter('application/zip'));
  await w.add('../../evil.txt', new BlobReader(new Blob(['gotcha'])));
  await w.add('fine.txt', new BlobReader(new Blob(['ok'])));
  writeFileSync(join(F, 'zipslip.zip'), Buffer.from(await (await w.close()).arrayBuffer()));
}
// An archive inside an archive.
{
  const w = new ZipWriter(new BlobWriter('application/zip'));
  await w.add('inner/project.zip', new BlobReader(new Blob([readFileSync(join(F, 'project.zip'))])));
  await w.add('readme.txt', new BlobReader(new Blob(['outer'])));
  writeFileSync(join(F, 'nested.zip'), Buffer.from(await (await w.close()).arrayBuffer()));
}
const scratch = process.argv[2];
if (scratch) {
  copyFileSync(join(scratch, 'test_read_format_rar.rar'), join(F, 'sample.rar'));
  copyFileSync(join(scratch, 'test_read_format_rar5_compressed.rar'), join(F, 'sample5.rar'));
}
// Two versions of a text file and of a binary file, for File Compare.
writeFileSync(join(F, 'compare-a.txt'), 'line one\nline two\nline three\nline four\n');
writeFileSync(join(F, 'compare-b.txt'), 'line one\nline 2\nline three\nline four\nline five\n');
const bin = Buffer.from(Array.from({ length: 4096 }, (_, i) => i & 255));
writeFileSync(join(F, 'compare-a.bin'), bin);
const bin2 = Buffer.from(bin);
bin2[100] = 0xff;
bin2[101] = 0xee;
bin2[3000] = 0x00;
writeFileSync(join(F, 'compare-b.bin'), bin2);
// A smaller, re-saved copy of photo.jpg, for the look-alike photo search.
execFileSync('sips', ['-Z', '400', '-s', 'formatOptions', '60', join(F, 'photo.jpg'), '--out', join(F, 'photo-small.jpg')], { stdio: 'ignore' });
console.log(`fixtures: ${files.length} files in project/, archives written`);
