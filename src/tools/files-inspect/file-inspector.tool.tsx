import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { HexDump } from '../../ui/files/FilePreview.tsx';
import { Card, CopyButton, Pill, Stats, Table, jsonFile } from '../pdf-inspect/common.tsx';
import { detectType, extFits, extOf, type FileType, type TextInfo } from '../../lib/files/magic.ts';
import { entropy, hashBlob, type Algo } from '../../lib/files/hash.ts';
import { openArchive } from '../../lib/files/archive.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';
import { relPath } from '../../lib/files/folder.ts';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { OneFile, algoName, algoOf, cleanSum, entropyWords } from './shared.tsx';

const ALGOS: Algo[] = ['sha256', 'sha1', 'md5', 'crc32'];

interface Content {
  head: Uint8Array;
  entropy: number;
  text: TextInfo | null;
  lines?: number;
  words?: number;
  chars?: number;
}

/** Facts that only some kinds of file have. */
async function details(file: File, t: FileType): Promise<[string, string][]> {
  const out: [string, string][] = [];
  try {
    if (t.kind === 'image' && t.ext !== 'psd') {
      const bmp = await createImageBitmap(file);
      out.push(['Picture size', `${bmp.width} × ${bmp.height} px`], ['Megapixels', (bmp.width * bmp.height / 1e6).toFixed(2)]);
      bmp.close();
    } else if (t.kind === 'video' || t.kind === 'audio') {
      const url = URL.createObjectURL(file);
      const el = document.createElement(t.kind === 'video' ? 'video' : 'audio');
      el.preload = 'metadata';
      el.src = url;
      await new Promise<void>((res, rej) => {
        el.onloadedmetadata = () => res();
        el.onerror = () => rej(new Error('no metadata'));
        setTimeout(() => rej(new Error('timeout')), 8000);
      });
      const d = el.duration;
      if (Number.isFinite(d)) out.push(['Length', `${Math.floor(d / 60)}:${String(Math.floor(d % 60)).padStart(2, '0')}`]);
      if (el instanceof HTMLVideoElement && el.videoWidth) out.push(['Frame size', `${el.videoWidth} × ${el.videoHeight} px`]);
      if (Number.isFinite(d) && d > 0) out.push(['Average bitrate', `${Math.round((file.size * 8) / d / 1000)} kbps`]);
      URL.revokeObjectURL(url);
    } else if (t.ext === 'pdf') {
      const head = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
      const v = head.match(/%PDF-(\d\.\d)/);
      if (v) out.push(['PDF version', v[1]]);
      const { openPdfJs } = await import('../../lib/pdfjs.ts');
      try {
        const doc = await openPdfJs(new Uint8Array(await file.arrayBuffer()));
        out.push(['Pages', String(doc.numPages)]);
        const meta = await doc.getMetadata().catch(() => null);
        const info = (meta?.info ?? {}) as Record<string, string>;
        if (info.Title) out.push(['Title', info.Title]);
        if (info.Author) out.push(['Author', info.Author]);
        if (info.Producer) out.push(['Made with', info.Producer]);
        void doc.loadingTask.destroy();
      } catch {
        out.push(['Pages', 'Locked with a password']);
      }
    } else if (t.kind === 'archive' || ['docx', 'xlsx', 'pptx', 'epub', 'jar', 'apk', 'odt', 'ods', 'odp'].includes(t.ext)) {
      const arc = await openArchive(file);
      const files = arc.entries.filter((e) => !e.dir);
      const size = files.reduce((n, e) => n + e.size, 0);
      out.push(['Files inside', files.length.toLocaleString()], ['Unpacked size', formatBytes(size)]);
      if (size > 0) out.push(['Packed', `${Math.max(0, Math.round((1 - file.size / size) * 100))}% smaller`]);
      if (arc.locked) out.push(['Password', 'Locked']);
      arc.close();
    } else if (t.kind === 'font') {
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const n = (bytes[4] << 8) | bytes[5];
      if (t.ext === 'ttf' || t.ext === 'otf') out.push(['Tables', String(n)]);
    }
  } catch {
    /* nothing extra to say */
  }
  return out;
}

function Inspect({ file, open, clear }: { file: File; open: (f: File[]) => void; clear: () => void }) {
  const [type, setType] = useState<FileType | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [extra, setExtra] = useState<[string, string][] | null>(null);
  const [sums, setSums] = useState<Partial<Record<Algo, string>>>({});
  const [progress, setProgress] = useState(0);
  const [check, setCheck] = useState('');

  useEffect(() => {
    let live = true;
    const signal = { cancelled: false };
    (async () => {
      const t = await detectType(file);
      if (!live) return;
      setType(t);
      const head = new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer());
      const c: Content = { head, entropy: entropy(head), text: t.text ?? null };
      if (c.text && file.size <= 20 * 1024 * 1024) {
        const s = await file.text();
        c.lines = s ? s.split(/\r\n|\r|\n/).length - (/(\r\n|\r|\n)$/.test(s) ? 1 : 0) : 0;
        c.words = (s.match(/\S+/g) ?? []).length;
        c.chars = [...s].length;
      }
      if (!live) return;
      setContent(c);
      details(file, t).then((d) => live && setExtra(d));
      const r = await hashBlob(file, ALGOS, (p) => live && setProgress(p), signal);
      if (live) setSums(r);
    })().catch(console.error);
    return () => {
      live = false;
      signal.cancelled = true;
    };
  }, [file]);

  const ext = extOf(file.name);
  const fits = type ? extFits(type, file.name) : true;
  const want = cleanSum(check);
  const wantAlgo = algoOf(want);
  const verdict = !check.trim() ? null : !wantAlgo ? 'bad' : !sums[wantAlgo] ? 'wait' : sums[wantAlgo] === want ? 'match' : 'differ';

  const report = useMemo(
    () => () => ({
      file: relPath(file),
      size: file.size,
      modified: new Date(file.lastModified).toISOString(),
      type: type && { name: type.name, mime: type.mime, usualExtension: type.ext, extensionFits: fits, detectedBy: type.by },
      content: content && { text: !!content.text, encoding: content.text?.encoding, lineEnds: content.text?.lineEnds, lines: content.lines, words: content.words, entropyBitsPerByte: Number(content.entropy.toFixed(3)) },
      details: Object.fromEntries(extra ?? []),
      checksums: Object.fromEntries(Object.entries(sums).map(([k, v]) => [algoName(k as Algo), v])),
    }),
    [file, type, fits, content, extra, sums],
  );
  const reportText = () => {
    const r = report();
    return [`${r.file}`, `Size: ${r.size.toLocaleString()} bytes`, `Type: ${type?.name} (${type?.mime})`, ...Object.entries(r.details).map(([k, v]) => `${k}: ${v}`), ...Object.entries(r.checksums).map(([k, v]) => `${k}: ${v}`)].join('\n');
  };

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to inspect this file instead"
      mainLabel="File"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
          <CopyButton text={reportText} />
          <button type="button" className="btn btn-primary" disabled={!sums.sha256} onClick={() => { const f = jsonFile(`${baseName(file.name)} report.json`, report()); downloadBlob(f.blob, f.name); }}>Save report</button>
        </>
      }
    >
      <p className="m-0 min-w-0 text-sm text-ink2">
        <strong className="block truncate text-ink">{relPath(file)}</strong>
        Changed {new Date(file.lastModified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
      </p>
      <Stats
        items={[
          { label: 'Really is', value: type ? type.name : '…', hint: type ? (type.by === 'bytes' ? 'From its first bytes' : type.by === 'text' ? 'From what it says' : 'From its name only') : undefined },
          { label: 'Size', value: formatBytes(file.size), hint: `${file.size.toLocaleString()} bytes` },
          { label: 'Extension', value: ext ? `.${ext}` : 'None', hint: !type ? undefined : fits ? 'Fits what it is' : `Should be .${type.ext}` },
          { label: 'Media type', value: <span className="break-all text-sm">{type?.mime ?? '…'}</span> },
        ]}
      />
      {type && !fits && <p className="m-0 rounded-xl border border-[#f59e0b66] bg-[#f59e0b14] px-3.5 py-2.5 text-[13px] text-ink" data-mismatch>The name says .{ext || '(none)'} but the bytes say {type.name}. Renaming it to .{type.ext} will let apps open it properly.</p>}

      <Card title="Fingerprints" right={progress < 1 ? <span className="text-xs tabular-nums text-muted" role="status">Reading {Math.round(progress * 100)}%</span> : <Pill tone="ok">Done</Pill>}>
        <div className="flex flex-col divide-y divide-line">
          {ALGOS.map((a) => (
            <div key={a} className={`flex min-h-10 items-center gap-3 px-4 py-1 ${verdict && wantAlgo === a ? (verdict === 'match' ? 'bg-accent-soft' : verdict === 'differ' ? 'bg-danger-soft' : '') : ''}`} data-sum={a}>
              <span className="w-16 flex-none text-xs font-semibold text-ink2">{algoName(a)}</span>
              <code className="min-w-0 flex-1 break-all font-mono text-[12.5px] text-ink">{sums[a] ?? '…'}</code>
              {sums[a] && <CopyBtn small text={() => sums[a]!} label="Copy" />}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
          <input className="field h-8 min-w-0 flex-1 font-mono text-xs" aria-label="Checksum to compare" placeholder="Paste a checksum to compare" value={check} onChange={(e) => setCheck(e.target.value)} />
          {verdict === 'match' && <Pill tone="ok">{algoName(wantAlgo!)} matches</Pill>}
          {verdict === 'differ' && <Pill tone="bad">{algoName(wantAlgo!)} does not match</Pill>}
          {verdict === 'bad' && <Pill tone="warn">Not a checksum</Pill>}
          {verdict === 'wait' && <Pill>Reading…</Pill>}
        </div>
      </Card>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card title="Content">
          {content ? (
            <Table
              label="Content"
              head={['', '']}
              rows={[
                ['Kind', content.text ? 'Text' : 'Binary'],
                ...(content.text ? ([['Encoding', content.text.encoding], ['Line endings', { LF: 'LF (Mac, Linux)', CRLF: 'CRLF (Windows)', CR: 'CR (old Mac)', Mixed: 'Mixed', None: 'None' }[content.text.lineEnds]]] as [string, string][]) : []),
                ...(content.lines !== undefined ? ([['Lines', content.lines.toLocaleString()], ['Words', content.words!.toLocaleString()], ['Characters', content.chars!.toLocaleString()]] as [string, string][]) : []),
                ['Randomness', <span key="e">{content.entropy.toFixed(2)} bits per byte <span className="text-muted">· {entropyWords(content.entropy)}</span></span>],
              ]}
            />
          ) : <p className="m-0 p-4 text-sm text-muted" role="status">Reading…</p>}
        </Card>
        <Card title="Details">
          {extra === null ? <p className="m-0 p-4 text-sm text-muted" role="status">Reading…</p> : extra.length ? <Table label="Details" head={['', '']} rows={extra} /> : <p className="m-0 p-4 text-sm text-muted">Nothing more to say about this kind of file.</p>}
        </Card>
      </div>
      {content && (
        <Card title="First bytes">
          <HexDump bytes={content.head.subarray(0, 128)} rows={8} />
        </Card>
      )}
    </ToolLayout>
  );
}

export default function FileInspector() {
  return <OneFile dropTitle="Drop any file to inspect it" dropHint="What it really is, its fingerprints, and what's inside.">{(f, open, clear) => <Inspect key={`${f.name}:${f.size}:${f.lastModified}`} file={f} open={open} clear={clear} />}</OneFile>;
}
