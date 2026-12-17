import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { ColorField, Icon, icons, NumberField, TextField } from '../../ui/fields.tsx';
import { formatBytes } from '../../lib/format.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import type { Spot } from '../../lib/pdflib.ts';
import { isPdf, loadPdf, PasswordNeeded, type LoadedPdf } from '../../ui/pdf/load.ts';
import StampPreview, { TextStampView } from './Preview.tsx';
import { SpotPicker } from './fields.tsx';
import { drawTextStamp } from './stamp.ts';
import { stampEach } from './run.ts';

interface S {
  prefix: string;
  start: number;
  digits: number;
  suffix: string;
  spot: Spot;
  size: number;
  color: string;
  margin: number;
}

export const batesLabel = (s: S, n: number) => `${s.prefix}${String(n).padStart(Math.max(1, s.digits), '0')}${s.suffix}`;

export default function Bates() {
  const [files, setFiles] = useState<LoadedPdf[]>([]);
  const [notice, setNotice] = useState('');
  const [s, setS] = useState<S>({ prefix: 'ABC', start: 1, digits: 6, suffix: '', spot: 'bottom-right', size: 10, color: '#000000', margin: 24 });
  const set = (p: Partial<S>) => setS((prev) => ({ ...prev, ...p }));
  const runner = useRunner();
  const filesRef = useRef(files);
  filesRef.current = files;
  useResetOn(runner, [s, files]);

  async function add(list: File[]) {
    const pdfs = list.filter(isPdf);
    const msgs: string[] = [];
    if (pdfs.length < list.length) msgs.push(`Skipped ${list.length - pdfs.length} file(s) that are not PDFs.`);
    const loaded: LoadedPdf[] = [];
    for (const f of pdfs) {
      try {
        loaded.push(await loadPdf(f));
      } catch (err) {
        msgs.push(err instanceof PasswordNeeded ? `${f.name} is locked. Unlock it first with Unlock PDF.` : `${f.name} could not be opened.`);
      }
    }
    setNotice(msgs.join(' '));
    if (loaded.length) setFiles((prev) => [...prev, ...loaded]);
  }

  useEffect(() => {
    takeHandoff().then((f) => { if (f.length) void add(f); });
    return () => filesRef.current.forEach((f) => void f.doc.loadingTask.destroy());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const intake = useFileIntake(add, files.length > 0);

  if (!files.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop PDFs to Bates number" hint="Several files are numbered in one run, carrying on from file to file." accept="application/pdf,.pdf" onFiles={add} />
        {notice && <p role="status" className="m-0 text-sm text-ink2">{notice}</p>}
      </div>
    );
  }

  // First number of each file.
  const starts: number[] = [];
  let n = s.start;
  for (const f of files) {
    starts.push(n);
    n += f.pages;
  }
  const move = (i: number, j: number) => setFiles((prev) => {
    if (j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    const [x] = next.splice(i, 1);
    next.splice(j, 0, x);
    return next;
  });

  const go = () =>
    runner.run(
      async (progress) => {
        const out = [];
        for (const [k, f] of files.entries()) {
          progress(`Numbering ${f.file.name} (${k + 1} of ${files.length})…`);
          const first = starts[k];
          const blob = await stampEach(f, new Set([...Array(f.pages).keys()]), (page, i, fonts) =>
            drawTextStamp(page, fonts, { spot: s.spot, size: s.size, color: s.color, margin: s.margin, text: batesLabel(s, first + i) }),
          );
          out.push({ name: `${f.name} (${batesLabel(s, first)}-${batesLabel(s, first + f.pages - 1)}).pdf`, blob });
        }
        return out;
      },
      { zipName: `Bates ${batesLabel(s, s.start)}-${batesLabel(s, n - 1)}.zip` },
    );

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add PDFs"
      actions={
        <>
          <AddButton label="Add PDFs" onClick={intake.open} />
          <PrimaryButton label="Add Bates numbers" busy={!!runner.busy} onClick={go} />
        </>
      }
      panelTitle="Numbering"
      panel={
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Prefix" value={s.prefix} onChange={(prefix) => set({ prefix })} />
            <TextField label="Suffix" value={s.suffix} onChange={(suffix) => set({ suffix })} />
            <NumberField label="Start at" value={s.start} min={0} onChange={(start) => set({ start })} />
            <NumberField label="Digits" value={s.digits} min={1} max={12} onChange={(digits) => set({ digits })} />
          </div>
          <p className="m-0 text-[13px] text-ink2">From <strong className="text-ink">{batesLabel(s, s.start)}</strong> to <strong className="text-ink">{batesLabel(s, n - 1)}</strong></p>
          <SpotPicker value={s.spot} onChange={(spot) => set({ spot })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Text size" value={s.size} min={5} max={40} unit="pt" onChange={(size) => set({ size })} />
            <NumberField label="Margin" value={s.margin} min={0} max={200} unit="pt" onChange={(margin) => set({ margin })} />
          </div>
          <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
        </>
      }
      runner={runner}
      mainLabel="Files"
    >
      <FileInput intake={intake} accept="application/pdf,.pdf" />
      {notice && <p role="status" className="m-0 text-sm text-ink2">{notice}</p>}
      <ol className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
        {files.map((f, i) => (
          <li key={f.id} className="flex items-center gap-2.5 px-3 py-1.5">
            <span className="w-5 text-center text-sm tabular-nums text-muted">{i + 1}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span data-name className="truncate text-sm font-medium" title={f.file.name}>{f.file.name}</span>
              <span className="text-xs text-muted">{f.pages} page{f.pages === 1 ? '' : 's'} · {formatBytes(f.file.size)} · {batesLabel(s, starts[i])} – {batesLabel(s, starts[i] + f.pages - 1)}</span>
            </span>
            <button type="button" className="icon-quiet" aria-label={`Move ${f.file.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}><Icon d={icons.up} /></button>
            <button type="button" className="icon-quiet" aria-label={`Move ${f.file.name} down`} disabled={i === files.length - 1} onClick={() => move(i, i + 1)}><Icon d={icons.down} /></button>
            <button type="button" className="icon-quiet" aria-label={`Remove ${f.file.name}`} onClick={() => setFiles((prev) => { void f.doc.loadingTask.destroy(); return prev.filter((x) => x !== f); })}><Icon d={icons.trash} /></button>
          </li>
        ))}
      </ol>
      <StampPreview
        key={files[0].id}
        doc={files[0].doc}
        pages={files[0].pages}
        overlay={(i, vw, vh) => <TextStampView vw={vw} vh={vh} s={{ spot: s.spot, size: s.size, color: s.color, margin: s.margin, text: batesLabel(s, starts[0] + i) }} />}
      />
    </ToolLayout>
  );
}
