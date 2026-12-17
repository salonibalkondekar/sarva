import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadBlob } from '../lib/download.ts';
import { formatBytes } from '../lib/format.ts';
import { zipFiles, type OutFile } from '../lib/zip.ts';

export type { OutFile };

export interface ResultData {
  title: string;
  files: OutFile[];
  /** When there were several files, the ZIP that was downloaded. */
  zip?: OutFile;
  /** Extra line, e.g. "Saved 2.1 MB (64%)". */
  note?: string;
}

export interface Runner {
  busy: string;
  error: string;
  result: ResultData | null;
  setError: (msg: string) => void;
  reset: () => void;
  /**
   * Runs a job. It may report progress text; whatever files it returns are
   * downloaded (one file directly, several as one ZIP named zipName).
   */
  run: (
    job: (progress: (msg: string) => void) => Promise<OutFile[] | OutFile | null | void>,
    opts?: { zipName?: string; title?: (files: OutFile[]) => string; note?: (files: OutFile[]) => string | undefined; download?: boolean },
  ) => Promise<void>;
}

export function errorText(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!msg) return fallback;
  if (/encrypt/i.test(msg) && /password|decrypt/i.test(msg)) return 'This PDF is protected. Open it with its password first.';
  if (/Failed to parse|Invalid PDF|No PDF header/i.test(msg)) return 'This file could not be read as a PDF. It may be damaged.';
  return msg;
}

function titleFor(files: OutFile[]): string {
  if (files.length > 1) return `${files.length} files downloaded as a ZIP`;
  const f = files[0];
  if (/\.pdf$/i.test(f.name)) return 'PDF downloaded';
  return 'File downloaded';
}

export function useRunner(): Runner {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ResultData | null>(null);
  const busyRef = useRef(false);

  const reset = useCallback(() => {
    setResult(null);
    setError('');
  }, []);

  const run: Runner['run'] = useCallback(async (job, opts = {}) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError('');
    setResult(null);
    setBusy('Working…');
    try {
      const out = await job((m) => setBusy(m));
      const files = !out ? [] : Array.isArray(out) ? out : [out];
      if (!files.length) return;
      let zip: OutFile | undefined;
      if (opts.download !== false) {
        if (files.length === 1) downloadBlob(files[0].blob, files[0].name);
        else {
          setBusy('Packing the ZIP…');
          zip = { name: opts.zipName ?? 'sarva.zip', blob: await zipFiles(files) };
          downloadBlob(zip.blob, zip.name);
        }
      }
      setResult({ title: opts.title ? opts.title(files) : titleFor(files), files, zip, note: opts.note?.(files) });
    } catch (err) {
      // Mistakes the person can fix (e.g. a wrong password) are shown, not logged as faults.
      if (!(err instanceof Error && (err as Error & { expected?: boolean }).expected)) console.error(err);
      setError(errorText(err));
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  }, []);

  return { busy, error, result, setError, reset, run };
}

/** Clears the last result whenever any of the given values change. */
export function useResetOn(runner: Runner, deps: unknown[]) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    runner.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function Status({ runner }: { runner: Runner }) {
  const { busy, error, result } = runner;
  if (!busy && !error && !result) return null;
  return (
    <div className="flex flex-col gap-2 pt-1">
      {busy && (
        <p role="status" aria-live="polite" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
          <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
          {busy}
        </p>
      )}
      {error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
      {result && <ResultCard result={result} />}
    </div>
  );
}

function ResultCard({ result }: { result: ResultData }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = result.files.map((f) => URL.createObjectURL(f.blob));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [result]);
  const single = result.files.length === 1 ? result.files[0] : null;
  const canPreview = (f: OutFile) => /\.(pdf|png|jpe?g|webp|txt|html?|svg)$/i.test(f.name);
  return (
    <div data-result className="flex flex-col gap-2 rounded-xl bg-accent-soft p-4">
      <p className="m-0 text-sm font-semibold">{result.title}</p>
      {single ? (
        <>
          <p className="m-0 break-all text-sm text-ink2">{single.name} · {formatBytes(single.blob.size)}</p>
          {result.note && <p className="m-0 text-sm text-ink2">{result.note}</p>}
          <div className="flex flex-wrap gap-4 text-sm font-medium">
            {canPreview(single) && urls[0] && <a className="text-accent-strong" href={urls[0]} target="_blank" rel="noopener">Preview</a>}
            <button type="button" className="border-0 bg-transparent p-0 text-accent-strong underline" onClick={() => downloadBlob(single.blob, single.name)}>Download again</button>
          </div>
        </>
      ) : (
        <>
          {result.zip && <p className="m-0 break-all text-sm text-ink2">{result.zip.name} · {formatBytes(result.zip.blob.size)}</p>}
          {result.note && <p className="m-0 text-sm text-ink2">{result.note}</p>}
          <ul className="m-0 flex max-h-56 list-none flex-col gap-1 overflow-auto p-0 text-sm">
            {result.files.map((f, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-ink2" title={f.name}>{f.name}</span>
                <span className="flex-none text-xs text-muted">{formatBytes(f.blob.size)}</span>
                <button type="button" className="flex-none border-0 bg-transparent p-0 text-xs font-semibold text-accent-strong underline" onClick={() => downloadBlob(f.blob, f.name)} aria-label={`Download ${f.name}`}>Save</button>
              </li>
            ))}
          </ul>
          {result.zip && (
            <button type="button" className="self-start border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" onClick={() => downloadBlob(result.zip!.blob, result.zip!.name)}>Download ZIP again</button>
          )}
        </>
      )}
    </div>
  );
}
