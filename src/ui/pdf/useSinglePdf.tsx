import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { isPdf, loadPdf, PasswordNeeded, type LoadedPdf } from './load.ts';
import { errorText } from '../run.tsx';
import { Icon, icons } from '../fields.tsx';

export interface SinglePdf {
  pdf: LoadedPdf | null;
  addFiles: (files: File[]) => void;
  clear: () => void;
  /** What to show while there is no open PDF: the drop box, a password box, or loading. */
  empty: (title: string, hint?: string) => ReactNode;
}

/** Holds the one PDF a tool works on, asking for its password if needed. */
export function useSinglePdf(opts: { accept?: (f: File) => boolean; acceptAttr?: string } = {}): SinglePdf {
  const accept = opts.accept ?? isPdf;
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [locked, setLocked] = useState<{ file: File; bytes: Uint8Array; wrong: boolean } | null>(null);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const pdfRef = useRef(pdf);
  pdfRef.current = pdf;

  async function open(file: File, password?: string, bytes?: Uint8Array) {
    setLoading(file.name);
    setError('');
    try {
      const data = bytes ?? new Uint8Array(await file.arrayBuffer());
      try {
        const loaded = await loadPdf(file, password, data);
        void pdfRef.current?.doc.loadingTask.destroy();
        setPdf(loaded);
        setLocked(null);
      } catch (err) {
        if (err instanceof PasswordNeeded) setLocked({ file, bytes: data, wrong: err.wrong });
        else throw err;
      }
    } catch (err) {
      setError(errorText(err, 'This file could not be opened.'));
    } finally {
      setLoading('');
    }
  }

  function addFiles(files: File[]) {
    const f = files.find(accept);
    if (!f) {
      setError(files.length ? 'That is not a PDF file. Choose a file ending in .pdf.' : '');
      return;
    }
    open(f);
  }

  useEffect(() => {
    takeHandoff().then((files) => files.length && addFiles(files));
    return () => void pdfRef.current?.doc.loadingTask.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clear() {
    void pdf?.doc.loadingTask.destroy();
    setPdf(null);
    setLocked(null);
    setError('');
  }

  const empty = (title: string, hint?: string) => (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      {loading ? (
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
          Opening {loading}…
        </p>
      ) : locked ? (
        <PasswordBox file={locked.file} wrong={locked.wrong} onOpen={(pw) => open(locked.file, pw, locked.bytes)} onCancel={() => setLocked(null)} />
      ) : (
        <Dropzone variant="hero" title={title} hint={hint} accept={opts.acceptAttr ?? 'application/pdf,.pdf'} multiple={false} onFiles={addFiles} />
      )}
      {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
    </div>
  );

  return { pdf, addFiles, clear, empty };
}

export function PasswordBox({ file, wrong, onOpen, onCancel }: { file: File; wrong: boolean; onOpen: (pw: string) => void; onCancel: () => void }) {
  const [pw, setPw] = useState('');
  return (
    <form
      className="card flex w-full max-w-sm flex-col gap-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (pw) onOpen(pw);
      }}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent-soft text-accent-strong"><Icon d={icons.lock} size={18} /></span>
        <div className="min-w-0">
          <p className="m-0 font-semibold">This PDF is locked</p>
          <p className="m-0 truncate text-sm text-ink2">{file.name}</p>
        </div>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Password
        <input className={`field ${wrong ? 'border-danger' : ''}`} type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" />
        {wrong && <span className="text-xs font-normal text-danger">That password is not right. Try again.</span>}
      </label>
      <p className="m-0 text-xs text-muted">The password is used only on this device to open the file.</p>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={!pw}>Open</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Choose another file</button>
      </div>
    </form>
  );
}

/** The strip above a tool's content showing the open file. */
export function FileBar({ pdf, onChange, children }: { pdf: LoadedPdf; onChange?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-surface2 text-ink2"><Icon d={icons.file} /></span>
      <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
        <strong data-name className="block truncate text-ink" title={pdf.file.name}>{pdf.file.name}</strong>
        {pdf.pages} page{pdf.pages === 1 ? '' : 's'} · {formatBytes(pdf.file.size)}{pdf.password ? ' · unlocked' : ''}
      </p>
      {children}
      {onChange && <button type="button" className="btn btn-ghost" onClick={onChange}>Change file</button>}
    </div>
  );
}
