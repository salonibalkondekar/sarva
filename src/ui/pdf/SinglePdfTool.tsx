import { useEffect, useState, type ReactNode } from 'react';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile, type Runner } from '../run.tsx';
import { FileBar, useSinglePdf } from './useSinglePdf.tsx';
import PageGrid from './PageGrid.tsx';
import { SelectionField, useSelection, type Selection } from './selection.tsx';
import type { LoadedPdf } from './load.ts';

export interface Ctx<S> {
  pdf: LoadedPdf;
  s: S;
  set: (patch: Partial<S>) => void;
  sel: Selection;
  runner: Runner;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  /** Label of the main button in the top bar. Leave out for tools that only show information. */
  action?: string;
  actionIcon?: string;
  panelTitle?: string;
  initial: S;
  panel?: (c: Ctx<S>) => ReactNode;
  /** Replaces the default page preview. */
  main?: (c: Ctx<S>) => ReactNode;
  /**
   * Page picking in the preview: 'keep' marks chosen pages, 'remove' crosses
   * them out. Adds a Pages field to the panel.
   */
  pick?: 'keep' | 'remove';
  pickInitial?: 'all' | 'none';
  pickLabel?: string;
  /** Explains why the action cannot run yet, or null when it can. */
  blocked?: (c: Ctx<S>) => string | null;
  run?: (c: Ctx<S>, progress: (msg: string) => void) => Promise<OutFile[] | OutFile | null | void>;
  zipName?: (c: Ctx<S>) => string;
  resultNote?: (c: Ctx<S>, files: OutFile[]) => string | undefined;
  wide?: boolean;
  /** Called with each newly opened file, e.g. to read its current settings. */
  onOpen?: (pdf: LoadedPdf, set: (patch: Partial<S>) => void) => void | Promise<void>;
}

/** The common shape of a tool that takes one PDF and gives back a file. */
export default function SinglePdfTool<S extends object>(p: Props<S>) {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty(p.dropTitle, p.dropHint)}</>;
  return <Workspace key={single.pdf.id} p={p} pdf={single.pdf} replace={single.addFiles} clear={single.clear} />;
}

function Workspace<S extends object>({ p, pdf, replace, clear }: { p: Props<S>; pdf: LoadedPdf; replace: (f: File[]) => void; clear: () => void }) {
  const [s, setS] = useState<S>(p.initial);
  const runner = useRunner();
  const sel = useSelection(pdf.pages, p.pickInitial ?? 'none');
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  const ctx: Ctx<S> = { pdf, s, set, sel, runner };
  useResetOn(runner, [s, sel.set]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    p.onOpen?.(pdf, set);
  }, []);

  const reason = p.blocked?.(ctx) ?? null;
  const go = () => {
    if (!p.run) return;
    if (reason) {
      runner.setError(reason);
      return;
    }
    runner.run((progress) => p.run!(ctx, progress), { zipName: p.zipName?.(ctx) ?? `${pdf.name}.zip`, note: p.resultNote ? (files) => p.resultNote!(ctx, files) : undefined });
  };

  const grid = (
    <PageGrid
      items={Array.from({ length: pdf.pages }, (_, i) => ({
        key: String(i),
        doc: pdf.doc,
        page: i + 1,
        label: String(i + 1),
        tone: p.pick && sel.set.has(i) ? (p.pick === 'remove' ? 'removed' : 'selected') : undefined,
      }))}
      onToggle={p.pick ? (key, e) => sel.toggle(Number(key), e.shiftKey) : undefined}
      toggleLabel={(it) => `Page ${it.label}`}
    />
  );

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this PDF instead"
      actions={p.action ? <PrimaryButton label={p.action} icon={p.actionIcon} busy={!!runner.busy} onClick={go} /> : undefined}
      panelTitle={p.panelTitle ?? (p.panel || p.pick ? 'Options' : undefined)}
      panel={
        p.panel || p.pick ? (
          <>
            {p.pick && <SelectionField sel={sel} total={pdf.pages} label={p.pickLabel} />}
            {p.panel?.(ctx)}
          </>
        ) : undefined
      }
      runner={runner}
      wide={p.wide}
    >
      <FileBar pdf={pdf} onChange={clear} />
      {p.main ? p.main(ctx) : grid}
    </ToolLayout>
  );
}
