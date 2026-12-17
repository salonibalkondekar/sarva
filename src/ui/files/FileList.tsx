import { useEffect, useRef, useState } from 'react';
import Dropzone from '../Dropzone.tsx';
import { AddButton } from '../ToolLayout.tsx';
import { FileInput, FolderInput, useFileIntake } from '../useFileIntake.tsx';
import { Icon } from '../fields.tsx';
import { relPath } from '../../lib/files/folder.ts';
import { takeHandoff } from '../../lib/handoff.ts';

export interface ListItem {
  id: number;
  file: File;
  /** Path inside the folder it came from, or the name. */
  path: string;
}

let nextId = 0;

/** A growing list of files and folders, with the same file never added twice. */
export function useFileList() {
  const [items, setItems] = useState<ListItem[]>([]);
  const add = (files: File[]) =>
    setItems((prev) => {
      const seen = new Set(prev.map((x) => `${x.path}:${x.file.size}:${x.file.lastModified}`));
      const fresh = files.map((file) => ({ id: (nextId += 1), file, path: relPath(file) })).filter((x) => !seen.has(`${x.path}:${x.file.size}:${x.file.lastModified}`));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
  useEffect(() => {
    takeHandoff().then((f) => f.length && add(f));
  }, []);
  return { items, add, setItems, clear: () => setItems([]), remove: (ids: Set<number>) => setItems((p) => p.filter((x) => !ids.has(x.id))) };
}

export function FilesDrop({ title, hint, onFiles, accept = '*/*' }: { title: string; hint?: string; onFiles: (f: File[]) => void; accept?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <Dropzone variant="hero" title={title} hint={hint} accept={accept} folders onFiles={onFiles} />
    </div>
  );
}

/** "Add files" and "Add folder" for the top bar. */
export function AddFileButtons({ onFiles, accept = '*/*' }: { onFiles: (f: File[]) => void; accept?: string }) {
  const intake = useFileIntake(onFiles, true);
  const folderRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <FileInput intake={intake} accept={accept} />
      <FolderInput inputRef={folderRef} onFiles={onFiles} />
      <AddButton label="Add files" onClick={intake.open} />
      <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => folderRef.current?.click()}>
        <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6" />
        Add folder
      </button>
    </>
  );
}
