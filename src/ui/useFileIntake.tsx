import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
import { filesFromDrop, filesFromPicker } from '../lib/files/folder.ts';

export interface FileIntake {
  /** True while files are being dragged over the drop area. */
  over: boolean;
  /** Spread onto the element that should accept dropped files. */
  dropProps: {
    onDragOver: (e: DragEvent) => void;
    onDragLeave: (e: DragEvent) => void;
    onDrop: (e: DragEvent) => void;
  };
  /** Opens the file picker. */
  open: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onFiles: (files: File[]) => void;
}

/** Drag-and-drop, paste and file-picker handling shared by every tool. */
export function useFileIntake(onFiles: (files: File[]) => void, paste = true): FileIntake {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  cb.current = onFiles;

  useEffect(() => {
    if (!paste) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        cb.current(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [paste]);

  return {
    over,
    inputRef,
    open: () => inputRef.current?.click(),
    onFiles: (files) => cb.current(files),
    dropProps: {
      onDragOver: (e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setOver(true);
        }
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e) => {
        setOver(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        // Folders are walked, so dropping a folder gives the files inside it.
        filesFromDrop(e.dataTransfer).then((files) => files.length && cb.current(files)).catch(() => cb.current(Array.from(e.dataTransfer.files)));
      },
    },
  };
}

/** The hidden file input that goes with useFileIntake. Render it once. */
export function FileInput({ intake, accept, multiple = true }: { intake: FileIntake; accept?: string; multiple?: boolean }) {
  return (
    <input
      ref={intake.inputRef}
      type="file"
      accept={accept}
      multiple={multiple}
      aria-label={multiple ? 'Choose files' : 'Choose file'}
      tabIndex={-1}
      className="sr-only"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length) intake.onFiles(files);
      }}
    />
  );
}

/** A hidden folder picker: every file inside the chosen folder, with its path. */
export function FolderInput({ inputRef, onFiles }: { inputRef: RefObject<HTMLInputElement | null>; onFiles: (files: File[]) => void }) {
  return (
    <input
      ref={(el) => {
        inputRef.current = el;
        el?.setAttribute('webkitdirectory', '');
      }}
      type="file"
      multiple
      aria-label="Choose folder"
      tabIndex={-1}
      className="sr-only"
      onChange={(e) => {
        const files = filesFromPicker(e.target.files);
        e.target.value = '';
        if (files.length) onFiles(files);
      }}
    />
  );
}
