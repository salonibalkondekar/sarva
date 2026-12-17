import { useState } from 'react';
import { FileInput, useFileIntake } from '../ui/useFileIntake.tsx';
import { putHandoff } from '../lib/handoff.ts';
import { formatBytes } from '../lib/format.ts';

interface ToolRef {
  slug: string;
  name: string;
  group: string;
  mime: string[];
  ext: string[];
}

function matches(tool: ToolRef, file: File): boolean {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  return tool.mime.includes(file.type) || tool.ext.includes(ext);
}

const KINDS = ['PDF', 'Word', 'Excel', 'CSV', 'JSON', 'Image', 'Audio', 'Video', 'ZIP', 'SVG'];
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Home page drop box: looks at what was dropped and offers the tools that fit. */
export default function HomeDrop({ tools, base }: { tools: ToolRef[]; base: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [pasteNote, setPasteNote] = useState('');
  const intake = useFileIntake((f) => {
    setPasteNote('');
    setFiles(f);
  });
  const fits = files.length ? tools.filter((t) => files.every((f) => matches(t, f))) : [];

  async function openTool(slug: string) {
    await putHandoff(files);
    window.location.href = `${base}/tools/${slug}/`;
  }

  async function paste() {
    try {
      const items = await navigator.clipboard.read();
      const out: File[] = [];
      for (const item of items) {
        const type = item.types.find((t) => !t.startsWith('text/'));
        if (!type) continue;
        const blob = await item.getType(type);
        out.push(new File([blob], `pasted.${type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin'}`, { type }));
      }
      if (out.length) {
        setPasteNote('');
        setFiles(out);
      } else setPasteNote('There is no picture or file on the clipboard. Copy one first.');
    } catch {
      setPasteNote(`Press ${isMac ? '⌘' : 'Ctrl'} + V to paste.`);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        {...intake.dropProps}
        className={`relative flex flex-col gap-5 rounded-2xl border p-6 sm:p-7 ${intake.over ? 'border-ink bg-mark/40' : 'border-line-strong bg-drop'}`}
        style={{ ['--h' as string]: 175 }}
      >
        <FileInput intake={intake} accept="*/*" />
        <span className="absolute right-5 top-5 rounded-md border border-line-strong bg-surface px-2 py-1 text-xs font-semibold text-ink2">Any file</span>
        <span className="lifted flex h-[72px] w-[72px] -rotate-[5deg] items-center justify-center rounded-2xl text-ink" aria-hidden="true">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        <div className="flex flex-col gap-1.5">
          <p className="h-hero m-0 text-[40px] sm:text-[46px]">Drop any file</p>
          <p className="m-0 text-lg font-semibold text-ink2">Sarva works out what it is and shows the tools that fit.</p>
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Works with">
          {KINDS.map((k) => (
            <li key={k} className="rounded-md border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-ink2">
              {k}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary h-12 px-6 text-[16px]" onClick={intake.open}>
            Choose files
          </button>
          <button type="button" className="btn btn-ghost h-12 gap-2.5 px-5 text-[16px]" onClick={paste}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2" /></svg>
            Paste
            <span className="flex gap-1" aria-hidden="true"><span className="kbd">{isMac ? '⌘' : 'Ctrl'}</span><span className="kbd">V</span></span>
          </button>
          <span className="ml-auto flex items-center gap-2 text-sm font-semibold text-ink2">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
            Nothing leaves this device
          </span>
        </div>
        {pasteNote && <p className="m-0 text-sm text-ink2" role="status">{pasteNote}</p>}
      </div>
      {files.length > 0 && (
        <div role="status" className="card flex flex-col gap-3 p-5">
          <p className="m-0 text-sm text-ink2">
            <strong className="text-ink">{files.length === 1 ? files[0].name : `${files.length} files`}</strong> · {formatBytes(files.reduce((s, f) => s + f.size, 0))}
          </p>
          {fits.length > 0 && fits.length <= 4 ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-ink2">Open with:</span>
              {fits.map((t) => (
                <button key={t.slug} type="button" className="btn btn-primary" onClick={() => openTool(t.slug)}>
                  {t.name}
                </button>
              ))}
            </div>
          ) : fits.length > 4 ? (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-sm text-ink2">{fits.length} tools can open this. Pick one:</p>
              {[...new Set(fits.map((t) => t.group))].map((g) => (
                <div key={g} className="flex flex-col gap-1.5">
                  <p className="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {fits.filter((t) => t.group === g).map((t) => (
                      <button key={t.slug} type="button" className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] font-medium text-ink hover:border-ink" onClick={() => openTool(t.slug)}>
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0 text-sm text-ink2">No Sarva tool opens this kind of file.</p>
          )}
          <button type="button" className="self-start border-0 bg-transparent p-0 text-sm text-ink underline" onClick={() => setFiles([])}>
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
