import { useEffect, useRef, useState, type ReactNode } from 'react';
import { takeHandoff } from '../../lib/handoff.ts';
import { errorText } from '../run.tsx';
import { isPdf, loadPdf, PasswordNeeded, type LoadedPdf } from './load.ts';
import { PasswordBox } from './useSinglePdf.tsx';

export interface MultiPdf {
  files: LoadedPdf[];
  add: (files: File[]) => void;
  remove: (id: string) => void;
  move: (from: number, to: number) => void;
  clear: () => void;
  /** Password boxes, loading line and errors; render above the list. */
  notices: ReactNode;
  loading: boolean;
}

/** Several PDFs at once, in an order the user controls. */
export function useMultiPdf(): MultiPdf {
  const [files, setFiles] = useState<LoadedPdf[]>([]);
  const [locked, setLocked] = useState<{ file: File; bytes: Uint8Array; wrong: boolean }[]>([]);
  const [loading, setLoading] = useState(0);
  const [error, setError] = useState('');
  const filesRef = useRef(files);
  filesRef.current = files;

  async function open(file: File, password?: string, bytes?: Uint8Array) {
    setLoading((n) => n + 1);
    try {
      const data = bytes ?? new Uint8Array(await file.arrayBuffer());
      try {
        const pdf = await loadPdf(file, password, data);
        setFiles((prev) => [...prev, pdf]);
        setLocked((prev) => prev.filter((l) => l.file !== file));
      } catch (err) {
        if (err instanceof PasswordNeeded) {
          setLocked((prev) => [...prev.filter((l) => l.file !== file), { file, bytes: data, wrong: err.wrong }]);
        } else throw err;
      }
    } catch (err) {
      setError(`${file.name}: ${errorText(err, 'could not be opened.')}`);
    } finally {
      setLoading((n) => n - 1);
    }
  }

  async function add(list: File[]) {
    const pdfs = list.filter(isPdf);
    const skipped = list.length - pdfs.length;
    setError(skipped ? `Skipped ${skipped} file${skipped > 1 ? 's' : ''} that ${skipped > 1 ? 'are' : 'is'} not a PDF.` : '');
    // Open one after another so the list keeps the order the files were given in.
    for (const f of pdfs) await open(f);
  }

  useEffect(() => {
    takeHandoff().then((f) => { if (f.length) add(f); });
    return () => filesRef.current.forEach((f) => f.doc.loadingTask.destroy());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notices = (
    <>
      {loading > 0 && (
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
          Opening…
        </p>
      )}
      {locked.map((l) => (
        <PasswordBox key={l.file.name + l.file.size} file={l.file} wrong={l.wrong} onOpen={(pw) => open(l.file, pw, l.bytes)} onCancel={() => setLocked((prev) => prev.filter((x) => x !== l))} />
      ))}
      {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
    </>
  );

  return {
    files,
    add,
    remove: (id) =>
      setFiles((prev) => {
        prev.find((f) => f.id === id)?.doc.loadingTask.destroy();
        return prev.filter((f) => f.id !== id);
      }),
    move: (from, to) =>
      setFiles((prev) => {
        if (to < 0 || to >= prev.length) return prev;
        const next = [...prev];
        const [x] = next.splice(from, 1);
        next.splice(to, 0, x);
        return next;
      }),
    clear: () => {
      filesRef.current.forEach((f) => f.doc.loadingTask.destroy());
      setFiles([]);
      setLocked([]);
      setError('');
    },
    notices,
    loading: loading > 0 || locked.length > 0,
  };
}

export const FILE_COLORS = ['#0f766e', '#7c3aed', '#c2410c', '#1d4ed8', '#be123c', '#4d7c0f', '#a16207', '#0e7490', '#9333ea', '#b45309'];
