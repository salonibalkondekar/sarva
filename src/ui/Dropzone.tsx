import { useRef } from 'react';
import { FileInput, FolderInput, useFileIntake } from './useFileIntake.tsx';

interface Props {
  title: string;
  hint?: string;
  /** Value for the file input's accept attribute, e.g. "image/*". */
  accept: string;
  multiple?: boolean;
  /** "hero" is the large centred box a tool shows when empty; "bar" is the wide strip on the home page. */
  variant?: 'hero' | 'bar';
  /** Also offer a folder picker. */
  folders?: boolean;
  onFiles: (files: File[]) => void;
}

const UploadIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
  </svg>
);

const PASTE = typeof navigator !== 'undefined' && !/Mac|iPhone|iPad/.test(navigator.platform) ? 'Ctrl' : '⌘';

export default function Dropzone({ title, hint, accept, multiple = true, variant = 'bar', folders, onFiles }: Props) {
  const intake = useFileIntake(onFiles);
  const folderRef = useRef<HTMLInputElement>(null);
  const state = intake.over ? 'border-ink bg-mark/40' : 'cat-soft';

  if (variant === 'hero') {
    return (
      <div {...intake.dropProps} className={`flex w-full max-w-3xl flex-col items-center gap-4 rounded-2xl border px-6 py-12 text-center ${state}`}>
        <FileInput intake={intake} accept={accept} multiple={multiple} />
        {folders && <FolderInput inputRef={folderRef} onFiles={onFiles} />}
        <div className="lifted flex h-16 w-16 -rotate-[5deg] items-center justify-center rounded-2xl text-ink"><UploadIcon size={26} /></div>
        <div className="flex flex-col gap-1.5">
          <p className="h-hero m-0 text-[32px] sm:text-[36px]">{title}</p>
          {hint && <p className="m-0 text-[15px] text-ink2">{hint}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" className="btn btn-primary h-11 px-5 text-[15px]" onClick={intake.open}>{multiple ? 'Choose files' : 'Choose file'}</button>
          {folders && <button type="button" className="btn btn-ghost h-11 px-5 text-[15px]" onClick={() => folderRef.current?.click()}>Choose folder</button>}
          {!folders && <span className="flex items-center gap-1.5 text-sm text-muted">or paste <span className="kbd">{PASTE}</span><span className="kbd">V</span></span>}
        </div>
        {folders && <p className="m-0 -mt-1 text-sm text-muted">or drag a folder here</p>}
        <p className="m-0 flex items-center gap-2 text-sm font-medium text-ink2">
          <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
          Your files stay on this device
        </p>
      </div>
    );
  }

  return (
    <div {...intake.dropProps} className={`flex flex-wrap items-center gap-5 rounded-2xl border p-8 ${state}`}>
      <FileInput intake={intake} accept={accept} multiple={multiple} />
      <div className="lifted flex h-16 w-16 flex-none -rotate-[5deg] items-center justify-center rounded-2xl text-ink"><UploadIcon size={28} /></div>
      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
        <p className="h-display m-0 text-2xl font-semibold">{title}</p>
        {hint && <p className="m-0 text-sm leading-relaxed text-ink2">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={intake.open}>{multiple ? 'Choose files' : 'Choose file'}</button>
        <span className="flex items-center gap-1.5 text-sm text-muted">or paste <span className="kbd">{PASTE}</span><span className="kbd">V</span></span>
      </div>
    </div>
  );
}
