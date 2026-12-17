import type { ReactNode } from 'react';
import HeaderActions from './HeaderActions.tsx';
import { useFileIntake } from './useFileIntake.tsx';
import { PanelTitle } from './fields.tsx';
import { Status, type Runner } from './run.tsx';

interface Props {
  /** Buttons for the top bar (the main action goes last). */
  actions?: ReactNode;
  /** Files dropped anywhere on the workspace. */
  onFiles?: (files: File[]) => void;
  overlayText?: string;
  mainLabel?: string;
  children: ReactNode;
  panelTitle?: string;
  panel?: ReactNode;
  runner?: Runner;
  /** Wider settings panel for tools with lots of fields. */
  wide?: boolean;
}

/** The workspace every tool uses: content on the left, settings on the right. */
export default function ToolLayout({ actions, onFiles, overlayText, mainLabel = 'Document', children, panelTitle, panel, runner, wide }: Props) {
  const intake = useFileIntake(onFiles ?? (() => {}), !!onFiles);
  return (
    <div {...(onFiles ? intake.dropProps : {})} className="relative flex min-w-0 flex-1 flex-col lg:flex-row">
      {actions && <HeaderActions>{actions}</HeaderActions>}
      {onFiles && intake.over && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent-strong bg-accent-soft/90">
          <p className="h-display m-0 text-2xl font-semibold">{overlayText ?? 'Drop to add files'}</p>
        </div>
      )}
      <section aria-label={mainLabel} className="flex min-w-0 flex-1 flex-col gap-3 p-4 lg:p-5">
        {children}
      </section>
      {(panel || runner) && (
        <aside aria-label={panelTitle ?? 'Options'} className={`flex flex-none flex-col gap-3.5 border-t border-line bg-surface p-4 lg:border-l lg:border-t-0 lg:p-5 ${wide ? 'lg:w-[340px]' : 'lg:w-[300px]'}`}>
          {panelTitle && <PanelTitle>{panelTitle}</PanelTitle>}
          {panel}
          {runner && <Status runner={runner} />}
        </aside>
      )}
    </div>
  );
}

/** Top-bar buttons. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      {label}
    </button>
  );
}

export function PrimaryButton({ label, busy, disabled, onClick, icon = 'M12 4v12M6 10l6 6 6-6M4 20h16' }: { label: string; busy?: boolean; disabled?: boolean; onClick: () => void; icon?: string }) {
  return (
    <button type="button" className="btn btn-primary" disabled={busy || disabled} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
      {busy ? 'Working…' : label}
    </button>
  );
}
