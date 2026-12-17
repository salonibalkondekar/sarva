import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { icons, TextField } from '../../ui/fields.tsx';
import PageGrid, { PageAction } from '../../ui/pdf/PageGrid.tsx';
import { FILE_COLORS, useMultiPdf } from '../../ui/pdf/useMultiPdf.tsx';
import { safeFileName } from '../../lib/format.ts';
import { buildFromPages } from './ops.ts';

interface Item {
  key: string;
  /** File id, or '' for a blank page. */
  file: string;
  page: number;
  rotate: number;
}

let k = 0;
const key = () => `p${(k += 1)}`;

export default function PdfOrganizer() {
  const multi = useMultiPdf();
  const runner = useRunner();
  const [items, setItems] = useState<Item[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const known = useRef(new Set<string>());
  const intake = useFileIntake(multi.add, multi.files.length > 0);
  useResetOn(runner, [items]);

  // New files add their pages at the end; removed files take theirs away.
  useEffect(() => {
    const ids = new Set(multi.files.map((f) => f.id));
    setItems((prev) => {
      let next = prev.filter((it) => it.file === '' || ids.has(it.file));
      for (const f of multi.files) {
        if (known.current.has(f.id)) continue;
        known.current.add(f.id);
        next = [...next, ...Array.from({ length: f.pages }, (_, i) => ({ key: key(), file: f.id, page: i + 1, rotate: 0 }))];
      }
      return next;
    });
  }, [multi.files]);

  if (!multi.files.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop PDFs to organise" hint="Reorder, rotate, delete, duplicate and add blank pages, across one or more files." accept="application/pdf,.pdf" onFiles={multi.add} />
        {multi.notices}
      </div>
    );
  }

  const fileIndex = new Map(multi.files.map((f, i) => [f.id, i]));
  const update = (fn: (list: Item[]) => Item[]) => setItems((prev) => fn(prev));
  const at = (key: string) => items.findIndex((i) => i.key === key);
  const selected = items.filter((i) => picked.has(i.key));

  const save = () => {
    if (!items.length) {
      runner.setError('There are no pages left. Add a PDF or undo a delete.');
      return;
    }
    runner.run(async (progress) => {
      const blob = await buildFromPages(
        multi.files.map((f) => ({ bytes: f.bytes, password: f.password })),
        items.map((it) => (it.file ? { src: fileIndex.get(it.file)!, index: it.page - 1, rotate: it.rotate } : { src: -1, index: 0, rotate: it.rotate })),
        { progress },
      );
      return { name: `${safeFileName(name, multi.files[0].name)}${name ? '' : ' (organised)'}.pdf`, blob };
    });
  };

  const bulk = (fn: (it: Item) => Item | Item[] | null) =>
    update((list) => list.flatMap((it) => (picked.has(it.key) ? (fn(it) ?? []) : [it])));

  return (
    <ToolLayout
      onFiles={multi.add}
      overlayText="Drop to add pages from more PDFs"
      mainLabel="Pages"
      actions={
        <>
          <AddButton label="Add PDFs" onClick={intake.open} />
          <PrimaryButton label="Save PDF" busy={!!runner.busy} onClick={save} />
        </>
      }
      panelTitle="Pages"
      panel={
        <>
          <p className="m-0 text-[13px] text-ink2">
            <strong className="text-ink">{items.length} page{items.length === 1 ? '' : 's'}</strong>
            {selected.length ? ` · ${selected.length} selected` : ' · click pages to select them'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost px-2" disabled={!selected.length} onClick={() => bulk((it) => ({ ...it, rotate: (it.rotate + 270) % 360 }))}>↺ Turn left</button>
            <button type="button" className="btn btn-ghost px-2" disabled={!selected.length} onClick={() => bulk((it) => ({ ...it, rotate: (it.rotate + 90) % 360 }))}>↻ Turn right</button>
            <button type="button" className="btn btn-ghost px-2" disabled={!selected.length} onClick={() => bulk((it) => [it, { ...it, key: key() }])}>Duplicate</button>
            <button type="button" className="btn btn-ghost px-2" disabled={!selected.length} onClick={() => { bulk(() => null); setPicked(new Set()); }}>Delete</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => setPicked(new Set(items.map((i) => i.key)))}>Select all</button>
            <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => setPicked(new Set())}>Select none</button>
            <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => update((l) => [...l].reverse())}>Reverse order</button>
            <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => update((l) => [...l, { key: key(), file: '', page: 0, rotate: 0 }])}>Add blank page</button>
          </div>
          {multi.files.length > 1 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
              {multi.files.map((f, i) => (
                <li key={f.id} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ background: FILE_COLORS[i % FILE_COLORS.length] }} />
                  <span className="min-w-0 flex-1 truncate text-ink2" title={f.file.name}>{f.file.name}</span>
                  <button type="button" className="icon-quiet h-6 w-6" aria-label={`Remove ${f.file.name}`} onClick={() => multi.remove(f.id)}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <TextField label="File name" value={name} placeholder={`${multi.files[0].name} (organised)`} onChange={setName} />
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept="application/pdf,.pdf" />
      {multi.notices}
      <PageGrid
        items={items.map((it, i) => {
          const fi = fileIndex.get(it.file);
          const f = fi === undefined ? null : multi.files[fi];
          return {
            key: it.key,
            doc: f?.doc ?? null,
            page: it.page,
            rotate: it.rotate,
            label: f ? `${i + 1}${multi.files.length > 1 ? '' : ` · p${it.page}`}` : `${i + 1} · blank`,
            tone: picked.has(it.key) ? ('selected' as const) : undefined,
            tag: f && multi.files.length > 1 ? { text: `${String.fromCharCode(65 + (fi! % 26))}${it.page}`, color: FILE_COLORS[fi! % FILE_COLORS.length] } : undefined,
          };
        })}
        onToggle={(key) => setPicked((p) => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; })}
        toggleLabel={(it) => `Select page ${it.label}`}
        onMove={(from, to) => update((l) => { const n = [...l]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; })}
        actions={(it) => (
          <>
            <PageAction label={`Turn page ${it.label} right`} d={icons.rotate} onClick={() => update((l) => l.map((x) => (x.key === it.key ? { ...x, rotate: (x.rotate + 90) % 360 } : x)))} />
            <PageAction label={`Duplicate page ${it.label}`} d={icons.copy} onClick={() => update((l) => { const n = [...l]; const i = at(it.key); n.splice(i + 1, 0, { ...l[i], key: key() }); return n; })} />
            <PageAction label={`Delete page ${it.label}`} d={icons.trash} onClick={() => update((l) => l.filter((x) => x.key !== it.key))} />
          </>
        )}
      />
    </ToolLayout>
  );
}
