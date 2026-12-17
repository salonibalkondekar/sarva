import { useEffect, useState, type ReactNode } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { errorText, useRunner, useResetOn } from '../../ui/run.tsx';
import { baseName, formatBytes, safeFileName } from '../../lib/format.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { PreviewPages, usePdfPreview } from './shared.tsx';

export interface Loaded<M> {
  file: File;
  model: M;
  /** Things worth knowing about the file, e.g. parts that could not be kept. */
  notes: string[];
}

interface Props<M, S> {
  dropTitle: string;
  dropHint: string;
  accept: string;
  isFile: (f: File) => boolean;
  wrongFile: string;
  initial: S;
  /** Settings that depend on the opened file. */
  initialFor?: (loaded: Loaded<M>) => Partial<S>;
  load: (file: File) => Promise<{ model: M; notes?: string[] }>;
  panel: (c: { s: S; set: (p: Partial<S>) => void; loaded: Loaded<M> }) => ReactNode;
  build: (loaded: Loaded<M>, s: S, progress?: (m: string) => void) => Promise<Blob>;
  /** The file name chosen in the panel, if any. */
  nameOf: (s: S) => string;
}

/** Office document in, PDF out, with a live preview of the pages. */
export default function FileToPdf<M, S extends object>(p: Props<M, S>) {
  const [loaded, setLoaded] = useState<Loaded<M> | null>(null);
  const [opening, setOpening] = useState('');
  const [error, setError] = useState('');

  async function addFiles(files: File[]) {
    const f = files.find(p.isFile);
    if (!f) {
      setError(files.length ? p.wrongFile : '');
      return;
    }
    setError('');
    setOpening(f.name);
    try {
      const r = await p.load(f);
      setLoaded({ file: f, model: r.model, notes: r.notes ?? [] });
    } catch (err) {
      console.error(err);
      setError(errorText(err, 'This file could not be read.'));
    } finally {
      setOpening('');
    }
  }
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) addFiles(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!loaded)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        {opening ? (
          <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
            Reading {opening}…
          </p>
        ) : (
          <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint} accept={p.accept} multiple={false} onFiles={addFiles} />
        )}
        {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
      </div>
    );
  return <Workspace key={loaded.file.name + loaded.file.lastModified} p={p} loaded={loaded} replace={addFiles} clear={() => setLoaded(null)} error={error} />;
}

function Workspace<M, S extends object>({ p, loaded, replace, clear, error }: { p: Props<M, S>; loaded: Loaded<M>; replace: (f: File[]) => void; clear: () => void; error: string }) {
  const [s, setS] = useState<S>(() => ({ ...p.initial, ...p.initialFor?.(loaded) }));
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  const runner = useRunner();
  useResetOn(runner, [s]);
  const preview = usePdfPreview(() => p.build(loaded, s), [s]);
  const name = safeFileName(p.nameOf(s), baseName(loaded.file.name));

  const create = () =>
    runner.run(async (progress) => ({ name: `${name}.pdf`, blob: preview.blob && !preview.building ? preview.blob : await p.build(loaded, s, progress) }));

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this file instead"
      actions={<PrimaryButton label="Create PDF" busy={!!runner.busy} onClick={create} />}
      panelTitle="Page setup"
      panel={
        <>
          {p.panel({ s, set, loaded })}
          {loaded.notes.map((n) => (
            <p key={n} className="m-0 rounded-lg bg-surface2 px-3 py-2 text-[13px] text-ink2">{n}</p>
          ))}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-surface2 text-ink2"><Icon d={icons.file} /></span>
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink" title={loaded.file.name}>{loaded.file.name}</strong>
          {formatBytes(loaded.file.size)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
      </div>
      {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
      <PreviewPages {...preview} />
    </ToolLayout>
  );
}
