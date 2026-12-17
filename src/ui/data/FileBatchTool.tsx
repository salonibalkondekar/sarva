import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../ToolLayout.tsx';
import { Icon, icons } from '../fields.tsx';
import { FileInput, useFileIntake } from '../useFileIntake.tsx';
import { useRunner, useResetOn, type OutFile } from '../run.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';

export interface BatchItem<T> {
  id: number;
  file: File;
  /** What reading the file found (e.g. the opened workbook). */
  probe?: { info: string; data: T };
  probeError?: string;
  status: 'waiting' | 'working' | 'done' | 'failed';
  progress: number;
  out?: OutFile & { note?: string };
  error?: string;
}

export interface BatchCtx<S, T> {
  s: S;
  set: (patch: Partial<S>) => void;
  items: BatchItem<T>[];
}

interface Props<S, T> {
  dropTitle: string;
  dropHint?: string;
  accept: string;
  initial: S;
  panel?: (c: BatchCtx<S, T>) => ReactNode;
  /** Opens one file and says what it is; throw to refuse it. */
  read: (file: File) => Promise<{ info: string; data: T }>;
  /** Converts one file. */
  convert: (item: BatchItem<T> & { probe: { info: string; data: T } }, s: S, progress: (p: number) => void) => Promise<OutFile & { note?: string }>;
  action: string | ((s: S) => string);
  zipName: string;
  noun?: [string, string];
  /** A quiet line under the list. */
  footer?: ReactNode;
}

let nextId = 0;

/** Many files in, one result each: reads them, converts one after another, shows progress. */
export default function FileBatchTool<S extends object, T>(p: Props<S, T>) {
  const [items, setItems] = useState<BatchItem<T>[]>([]);
  const [s, setS] = useState<S>(p.initial);
  const runner = useRunner();
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  const update = (id: number, patch: Partial<BatchItem<T>>) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const [one, many] = p.noun ?? ['file', 'files'];

  const add = (files: File[]) => {
    const fresh = files.map((file) => ({ id: (nextId += 1), file, status: 'waiting' as const, progress: 0 }));
    setItems((prev) => [...prev, ...fresh]);
    for (const it of fresh) {
      p.read(it.file)
        .then((pr) => update(it.id, { probe: pr }))
        .catch((e) => update(it.id, { probeError: e instanceof Error ? e.message : 'This file could not be read.' }));
    }
  };
  const intake = useFileIntake(add, items.length > 0);
  useEffect(() => {
    takeHandoff().then((f) => f.length && add(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useResetOn(runner, [s, items.length]);
  useEffect(() => setItems((prev) => prev.map((x) => (x.status === 'done' || x.status === 'failed' ? { ...x, status: 'waiting', out: undefined, error: undefined, progress: 0 } : x))), [s]);

  if (!items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint} accept={p.accept} onFiles={add} />
      </div>
    );
  }

  const go = () => {
    const usable = itemsRef.current.filter((x) => x.probe && !x.probeError);
    if (!usable.length) {
      runner.setError(itemsRef.current.some((x) => !x.probe && !x.probeError) ? `Still reading your ${many}. One moment.` : `None of these ${many} can be used.`);
      return;
    }
    runner.run(
      async (progress) => {
        const outs: OutFile[] = [];
        for (const [k, it] of usable.entries()) {
          progress(`${usable.length > 1 ? `${k + 1} of ${usable.length}: ` : ''}${it.file.name}`);
          update(it.id, { status: 'working', progress: 0, error: undefined });
          try {
            const out = await p.convert(it as BatchItem<T> & { probe: { info: string; data: T } }, s, (x) => {
              update(it.id, { progress: x });
              progress(`${usable.length > 1 ? `${k + 1} of ${usable.length}: ` : ''}${it.file.name} · ${Math.round(x * 100)}%`);
            });
            update(it.id, { status: 'done', out, progress: 1 });
            outs.push(out);
          } catch (e) {
            console.error(e);
            update(it.id, { status: 'failed', error: e instanceof Error ? e.message : 'This file could not be converted.' });
          }
        }
        if (!outs.length) throw new Error(usable.length === 1 ? (itemsRef.current.find((x) => x.id === usable[0].id)?.error ?? 'This file could not be converted.') : `None of the ${many} could be converted.`);
        return outs;
      },
      { zipName: p.zipName, title: (f) => (f.length > 1 ? `${f.length} ${many} saved as a ZIP` : `${one[0].toUpperCase()}${one.slice(1)} saved`) },
    );
  };

  return (
    <ToolLayout
      onFiles={add}
      overlayText={`Drop to add ${many}`}
      mainLabel={many[0].toUpperCase() + many.slice(1)}
      actions={
        <>
          <AddButton label={`Add ${many}`} onClick={intake.open} />
          <PrimaryButton label={typeof p.action === 'function' ? p.action(s) : p.action} busy={!!runner.busy} onClick={go} />
        </>
      }
      panelTitle={p.panel ? 'Options' : undefined}
      panel={p.panel?.({ s, set, items })}
      runner={runner}
    >
      <FileInput intake={intake} accept={p.accept} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{items.length} {items.length === 1 ? one : many}</strong> · {formatBytes(items.reduce((n, i) => n + i.file.size, 0))}
        </p>
        <button type="button" className="btn btn-ghost" disabled={!!runner.busy} onClick={() => { setItems([]); runner.reset(); }}>Remove all</button>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={many}>
        {items.map((it) => (
          <li key={it.id} data-item={it.file.name} className="card flex items-center gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p data-name className="m-0 truncate text-[13px] font-medium" title={it.file.name}>{it.file.name}</p>
              <p className="m-0 truncate text-xs text-muted">
                {it.probeError ? <span className="text-danger">{it.probeError}</span> : it.probe ? `${it.probe.info} · ${formatBytes(it.file.size)}` : 'Reading…'}
              </p>
              {it.status === 'working' && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={Math.round(it.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Converting ${it.file.name}`}>
                  <div className="h-full bg-accent-strong transition-[width]" style={{ width: `${it.progress * 100}%` }} />
                </div>
              )}
              {it.status === 'done' && it.out && (
                <p className="m-0 text-xs font-semibold text-accent-strong" data-done>
                  → {it.out.name} · {formatBytes(it.out.blob.size)}{it.out.note ? ` · ${it.out.note}` : ''}
                </p>
              )}
              {it.status === 'failed' && <p className="m-0 text-xs font-medium text-danger">{it.error}</p>}
            </div>
            {it.status === 'done' && it.out && (
              <button type="button" className="icon-quiet h-8 w-8 flex-none" aria-label={`Download ${it.out.name}`} onClick={() => downloadBlob(it.out!.blob, it.out!.name)}>
                <Icon d={icons.download} size={15} />
              </button>
            )}
            <button type="button" className="icon-quiet h-8 w-8 flex-none" aria-label={`Remove ${it.file.name}`} disabled={it.status === 'working'} onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}>
              <Icon d={icons.trash} size={14} />
            </button>
          </li>
        ))}
      </ul>
      {p.footer && <p className="m-0 text-xs text-muted">{p.footer}</p>}
    </ToolLayout>
  );
}
