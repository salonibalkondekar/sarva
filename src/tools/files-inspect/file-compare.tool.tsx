import { useEffect, useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { createTwoFilesPatch } from 'diff';
import { rowsOf, SideBySide } from '../../ui/text/DiffTool.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { Card, Pill, Stats, csvFile } from '../pdf-inspect/common.tsx';
import { detectType, textInfo, type FileType } from '../../lib/files/magic.ts';
import { sha256 } from '../../lib/files/hash.ts';
import { hex2 } from '../../lib/files/bytes.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

const TEXT_MAX = 8 * 1024 * 1024;
const MAX_RANGES = 2000;

interface Side {
  file: File;
  type?: FileType;
  hash?: string;
  text?: string | null;
}

interface Range {
  start: number;
  end: number; // exclusive
}

interface ByteDiff {
  differing: number;
  ranges: Range[];
  more: boolean;
  compared: number;
}

/** Compares two files byte by byte in 1 MB pieces; nearby differences are joined. */
async function diffBytes(a: Blob, b: Blob, progress: (p: number) => void, signal: { cancelled: boolean }): Promise<ByteDiff> {
  const len = Math.min(a.size, b.size);
  const CH = 1024 * 1024;
  let differing = 0;
  const ranges: Range[] = [];
  let more = false;
  let open: Range | null = null;
  for (let off = 0; off < len; off += CH) {
    if (signal.cancelled) break;
    const [x, y] = await Promise.all([a.slice(off, Math.min(len, off + CH)).arrayBuffer(), b.slice(off, Math.min(len, off + CH)).arrayBuffer()]);
    const A = new Uint8Array(x);
    const B = new Uint8Array(y);
    for (let i = 0; i < A.length; i += 1) {
      if (A[i] === B[i]) continue;
      differing += 1;
      const at = off + i;
      if (open && at - open.end <= 8) open.end = at + 1;
      else {
        if (open) {
          if (ranges.length < MAX_RANGES) ranges.push(open);
          else more = true;
        }
        open = { start: at, end: at + 1 };
      }
    }
    progress(Math.min(1, (off + CH) / Math.max(1, len)));
  }
  if (open) {
    if (ranges.length < MAX_RANGES) ranges.push(open);
    else more = true;
  }
  return { differing, ranges, more, compared: len };
}

function useSide(file: File | null): Side | null {
  const [s, setS] = useState<Side | null>(null);
  useEffect(() => {
    if (!file) return setS(null);
    let live = true;
    setS({ file });
    (async () => {
      const type = await detectType(file);
      const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
      const ti = file.size <= TEXT_MAX ? textInfo(head) : null;
      const text = ti ? new TextDecoder(ti.encoding === 'UTF-16 LE' ? 'utf-16le' : ti.encoding === 'UTF-16 BE' ? 'utf-16be' : ti.encoding === 'Latin-1 or other' ? 'windows-1252' : 'utf-8').decode(await file.arrayBuffer()).replace(/^﻿/, '') : null;
      if (live) setS({ file, type, text });
      const hash = await sha256(file);
      if (live) setS({ file, type, text, hash });
    })().catch(console.error);
    return () => {
      live = false;
    };
  }, [file]);
  return s;
}

function SideCard({ label, side, onFiles }: { label: string; side: Side; onFiles: (f: File[]) => void }) {
  const intake = useFileIntake(onFiles, false);
  return (
    <div className="card flex min-w-0 flex-1 flex-col gap-1 px-3.5 py-3" data-side={label}>
      <FileInput intake={intake} accept="*/*" multiple={false} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        <button type="button" className="border-0 bg-transparent p-0 text-xs font-semibold text-accent-strong underline" onClick={intake.open}>Change</button>
      </div>
      <strong className="truncate text-sm text-ink" title={side.file.name}>{side.file.name}</strong>
      <span className="text-xs text-ink2">{formatBytes(side.file.size)}{side.type ? ` · ${side.type.name}` : ''}</span>
      <code className="truncate font-mono text-[11px] text-muted" title={side.hash}>{side.hash ? `SHA-256 ${side.hash}` : 'Reading…'}</code>
    </div>
  );
}

/** Two rows of hex, first file above second, around one place where they differ. */
function HexPair({ a, b, range }: { a: Blob; b: Blob; range: Range }) {
  const [rows, setRows] = useState<{ off: number; A: Uint8Array; B: Uint8Array }[]>([]);
  useEffect(() => {
    let live = true;
    const start = Math.max(0, Math.floor(range.start / 16) * 16 - 16);
    const end = Math.min(Math.max(a.size, b.size), Math.ceil(range.end / 16) * 16 + 16, start + 16 * 12);
    Promise.all([a.slice(start, end).arrayBuffer(), b.slice(start, end).arrayBuffer()]).then(([x, y]) => {
      if (!live) return;
      const A = new Uint8Array(x);
      const B = new Uint8Array(y);
      const out = [];
      for (let o = 0; o < end - start; o += 16) out.push({ off: start + o, A: A.subarray(o, o + 16), B: B.subarray(o, o + 16) });
      setRows(out);
    });
    return () => {
      live = false;
    };
  }, [a, b, range]);
  const cells = (mine: Uint8Array, other: Uint8Array, tone: string) =>
    Array.from({ length: 16 }, (_, i) => {
      const v = mine[i];
      const diff = v !== other[i];
      return <span key={i} className={`inline-block w-[2.4ch] text-center ${v === undefined ? '' : diff ? `${tone} rounded-[3px] font-semibold` : 'text-ink2'}`}>{v === undefined ? '  ' : hex2(v).toUpperCase()}</span>;
    });
  return (
    <div className="overflow-x-auto p-3 font-mono text-[12.5px] leading-5" data-hexpair>
      {rows.map((r) => (
        <div key={r.off} className="mb-1.5 whitespace-pre">
          <div><span className="mr-3 text-muted">{r.off.toString(16).toUpperCase().padStart(8, '0')}</span><span className="mr-2 text-xs text-muted">1</span>{cells(r.A, r.B, 'bg-danger-soft text-danger')}</div>
          <div><span className="mr-3 text-muted">{' '.repeat(8)}</span><span className="mr-2 text-xs text-muted">2</span>{cells(r.B, r.A, 'bg-accent-soft text-accent-strong')}</div>
        </div>
      ))}
    </div>
  );
}

export default function FileCompare() {
  const [fa, setFa] = useState<File | null>(null);
  const [fb, setFb] = useState<File | null>(null);
  const a = useSide(fa);
  const b = useSide(fb);
  const [bytes, setBytes] = useState<ByteDiff | null>(null);
  const [progress, setProgress] = useState(0);
  const [view, setView] = useState<'text' | 'bytes'>('text');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreSpace, setIgnoreSpace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [pick, setPick] = useState(0);

  const takeTwo = (files: File[], first: boolean) => {
    if (files.length >= 2) {
      setFa(files[0]);
      setFb(files[1]);
    } else if (files[0]) (first ? setFa : setFb)(files[0]);
  };
  useEffect(() => {
    takeHandoff().then((f) => f.length && takeTwo(f, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bothText = a?.text != null && b?.text != null;
  useEffect(() => setView(bothText ? 'text' : 'bytes'), [bothText]);
  const same = a?.hash && b?.hash ? a.hash === b.hash : null;
  useEffect(() => {
    setBytes(null);
    setPick(0);
    if (!fa || !fb || same !== false) return;
    const signal = { cancelled: false };
    setProgress(0);
    diffBytes(fa, fb, setProgress, signal).then((d) => !signal.cancelled && setBytes(d));
    return () => {
      signal.cancelled = true;
    };
  }, [fa, fb, same]);
  const rows = useMemo(() => (bothText && same === false ? rowsOf(a!.text!, b!.text!, ignoreCase, ignoreSpace) : []), [bothText, same, a, b, ignoreCase, ignoreSpace]);
  const counts = useMemo(() => ({ add: rows.filter((r) => r.kind === 'add').length, del: rows.filter((r) => r.kind === 'del').length, change: rows.filter((r) => r.kind === 'change').length }), [rows]);

  if (!fa || !fb) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <div className="grid w-full max-w-4xl gap-4 md:grid-cols-2">
          {fa ? <div className="card flex flex-col items-center justify-center gap-1 p-6 text-center"><span className="text-xs text-muted">First file</span><strong className="break-all text-ink">{fa.name}</strong><button type="button" className="mt-2 border-0 bg-transparent text-sm text-accent-strong underline" onClick={() => setFa(null)}>Remove</button></div> : <Dropzone variant="hero" title="First file" hint="Or drop both files here." accept="*/*" onFiles={(f) => takeTwo(f, true)} />}
          {fb ? <div className="card flex flex-col items-center justify-center gap-1 p-6 text-center"><span className="text-xs text-muted">Second file</span><strong className="break-all text-ink">{fb.name}</strong><button type="button" className="mt-2 border-0 bg-transparent text-sm text-accent-strong underline" onClick={() => setFb(null)}>Remove</button></div> : <Dropzone variant="hero" title="Second file" hint="Any kind: text is compared line by line, anything else byte by byte." accept="*/*" multiple={false} onFiles={(f) => takeTwo(f, false)} />}
        </div>
      </div>
    );
  }

  const report = () => {
    if (!bytes) return;
    const f = csvFile('differences.csv', [['From (hex)', 'To (hex)', 'From', 'Length'], ...bytes.ranges.map((r) => [r.start.toString(16), (r.end - 1).toString(16), r.start, r.end - r.start])]);
    downloadBlob(f.blob, f.name);
  };
  const sizeDiff = fa.size - fb.size;

  return (
    <ToolLayout
      onFiles={(f) => takeTwo(f, true)}
      overlayText="Drop two files to compare"
      mainLabel="Comparison"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => { const x = fa; setFa(fb); setFb(x); }}>Swap</button>
          <button type="button" className="btn btn-ghost" onClick={() => (setFa(null), setFb(null))}>Start over</button>
          {view === 'text' && bothText ? (
            <button type="button" className="btn btn-primary" disabled={same !== false} onClick={() => downloadBlob(new Blob([createTwoFilesPatch(fa.name, fb.name, a!.text!, b!.text!)], { type: 'text/x-diff' }), `${fa.name.replace(/\.[^.]+$/, '')}.diff`)}>Save as patch</button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={!bytes?.ranges.length} onClick={report}>Save list of differences</button>
          )}
        </>
      }
      panelTitle={bothText ? 'Compare' : undefined}
      panel={!bothText ? undefined : (
        <>
          {bothText && <Segmented label="Show" name="view" value={view} onChange={setView} options={[{ value: 'text', label: 'Lines' }, { value: 'bytes', label: 'Bytes' }]} />}
          {view === 'text' && bothText && (
            <>
              <Check label="Only changed lines" checked={onlyChanges} onChange={setOnlyChanges} />
              <Check label="Ignore spaces" checked={ignoreSpace} onChange={setIgnoreSpace} />
              <Check label="Ignore capitals" checked={ignoreCase} onChange={setIgnoreCase} />
            </>
          )}
        </>
      )}
    >
      <div className="flex flex-col gap-2.5 md:flex-row">
        <SideCard label="First" side={a ?? { file: fa }} onFiles={(f) => f[0] && setFa(f[0])} />
        <SideCard label="Second" side={b ?? { file: fb }} onFiles={(f) => f[0] && setFb(f[0])} />
      </div>
      {same === null ? (
        <p role="status" className="m-0 text-sm text-ink2">Comparing…</p>
      ) : same ? (
        <div className="flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-sm font-semibold text-ink" data-verdict="same">
          <Pill tone="ok">Identical</Pill> Every byte is the same.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink" data-verdict="different">
            <Pill tone="warn">Different</Pill>
            {view === 'text' && bothText
              ? <span>{counts.change} changed, {counts.add} added, {counts.del} removed {counts.change + counts.add + counts.del === 1 ? 'line' : 'lines'}{!counts.change && !counts.add && !counts.del ? ' (only spacing or capitals differ)' : ''}</span>
              : bytes ? <span>{bytes.differing.toLocaleString()} of {bytes.compared.toLocaleString()} bytes differ{sizeDiff ? `; the ${sizeDiff > 0 ? 'first' : 'second'} is ${Math.abs(sizeDiff).toLocaleString()} bytes longer` : ''}</span>
              : <span role="status">Comparing bytes… {Math.round(progress * 100)}%</span>}
          </div>
          {view === 'text' && bothText ? (
            <Card>
              <div className="overflow-auto" style={{ maxHeight: 'max(300px, calc(100vh - 330px))' }} data-textdiff>
                <SideBySide rows={rows} onlyChanges={onlyChanges} />
              </div>
            </Card>
          ) : bytes ? (
            <>
              <Stats
                items={[
                  { label: 'Bytes that differ', value: bytes.differing.toLocaleString(), hint: `${((bytes.differing / Math.max(1, bytes.compared)) * 100).toFixed(bytes.differing / Math.max(1, bytes.compared) < 0.01 ? 3 : 1)}% of the shorter file` },
                  { label: 'Places', value: `${bytes.ranges.length.toLocaleString()}${bytes.more ? '+' : ''}`, hint: 'Nearby differences joined' },
                  { label: 'First difference', value: bytes.ranges[0] ? `0x${bytes.ranges[0].start.toString(16).toUpperCase()}` : sizeDiff ? `0x${bytes.compared.toString(16).toUpperCase()}` : '—', hint: bytes.ranges[0] ? `byte ${bytes.ranges[0].start.toLocaleString()}` : sizeDiff ? 'where the shorter one ends' : undefined },
                ]}
              />
              {bytes.ranges.length > 0 && (
                <div className="grid min-h-0 gap-3 xl:grid-cols-[16rem_1fr]">
                  <Card title="Where">
                    <ul className="m-0 max-h-[50vh] list-none overflow-auto p-1" aria-label="Places that differ">
                      {bytes.ranges.slice(0, 500).map((r, i) => (
                        <li key={r.start}>
                          <button type="button" className={`flex w-full items-center justify-between gap-2 rounded-lg border-0 px-2.5 py-1.5 text-left font-mono text-xs ${i === pick ? 'bg-accent-soft text-ink' : 'bg-transparent text-ink2 hover:bg-surface2'}`} onClick={() => setPick(i)} data-range={r.start}>
                            <span>0x{r.start.toString(16).toUpperCase()}</span>
                            <span className="text-muted">{r.end - r.start} {r.end - r.start === 1 ? 'byte' : 'bytes'}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Card>
                  <Card title={`At 0x${bytes.ranges[pick].start.toString(16).toUpperCase()}`}>
                    <HexPair a={fa} b={fb} range={bytes.ranges[pick]} />
                  </Card>
                </div>
              )}
            </>
          ) : null}
        </>
      )}
    </ToolLayout>
  );
}
