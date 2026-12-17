import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { Check, NumberField, TextField } from '../../ui/fields.tsx';
import { AddFileButtons, FilesDrop, useFileList } from '../../ui/files/FileList.tsx';
import { csvFile } from '../pdf-inspect/common.tsx';
import { dirOf } from '../../lib/files/folder.ts';
import { downloadBlob } from '../../lib/download.ts';
import { allNames, patternError, TOKENS, type Case, type ExtCase, type Rules, type Source, type Spaces } from './rename.ts';

type Order = 'added' | 'name' | 'date' | 'size';

const START: Rules = { template: '{name}', find: '', replace: '', regex: false, matchCase: false, caseMode: 'keep', spaces: 'keep', start: 1, step: 1, digits: 2, ext: 'keep' };

export default function BatchRename() {
  const list = useFileList();
  const runner = useRunner();
  const [r, setR] = useState<Rules>(START);
  const [order, setOrder] = useState<Order>('added');
  const [keepFolders, setKeepFolders] = useState(true);
  const [taken, setTaken] = useState<Map<number, Date>>(new Map());
  const tpl = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Rules>) => setR((x) => ({ ...x, ...p }));
  useResetOn(runner, [r, order, keepFolders, list.items]);

  // Photo dates are read only when the pattern asks for them.
  const wantTaken = r.template.includes('{taken}');
  useEffect(() => {
    if (!wantTaken) return;
    let live = true;
    (async () => {
      const exifr = (await import('exifr')).default;
      for (const it of list.items) {
        if (taken.has(it.id) || !/\.(jpe?g|heic|heif|tiff?|png|webp|avif|dng|cr2|cr3|nef|arw)$/i.test(it.file.name)) continue;
        const d = await exifr.parse(it.file, ['DateTimeOriginal', 'CreateDate']).catch(() => null);
        const when = d?.DateTimeOriginal ?? d?.CreateDate;
        if (live && when instanceof Date && !Number.isNaN(when.getTime())) setTaken((m) => new Map(m).set(it.id, when));
      }
    })();
    return () => {
      live = false;
    };
  }, [wantTaken, list.items]); // eslint-disable-line react-hooks/exhaustive-deps

  const ordered = useMemo(() => {
    const a = [...list.items];
    if (order === 'name') a.sort((x, y) => x.path.localeCompare(y.path, undefined, { numeric: true, sensitivity: 'base' }));
    else if (order === 'date') a.sort((x, y) => (taken.get(x.id)?.getTime() ?? x.file.lastModified) - (taken.get(y.id)?.getTime() ?? y.file.lastModified));
    else if (order === 'size') a.sort((x, y) => x.file.size - y.file.size);
    return a;
  }, [list.items, order, taken]);
  const names = useMemo(() => {
    const srcs: Source[] = ordered.map((it) => ({ name: it.file.name, folder: dirOf(it.path), modified: it.file.lastModified, size: it.file.size, taken: taken.get(it.id) }));
    return allNames(srcs, r);
  }, [ordered, r, taken]);

  if (!list.items.length) return <FilesDrop title="Drop files to rename them together" hint="Add numbers, dates, find and replace, change capitals. See every new name before saving." onFiles={list.add} />;

  const err = patternError(r);
  const changed = names.filter((n, i) => n.name !== ordered[i].file.name).length;
  const clashes = names.filter((n) => n.clash).length;
  const hasFolders = list.items.some((x) => x.path.includes('/'));
  const outPath = (i: number) => (keepFolders && dirOf(ordered[i].path) ? `${dirOf(ordered[i].path)}/${names[i].name}` : names[i].name);
  const save = () =>
    runner.run(
      async () => ordered.map((it, i): OutFile => ({ name: ordered.length === 1 ? names[i].name : outPath(i), blob: it.file })),
      { zipName: 'renamed files.zip', title: (f) => (f.length > 1 ? `${f.length} files renamed, saved as a ZIP` : 'File renamed and saved') },
    );
  const insert = (tok: string) => {
    const el = tpl.current;
    const at = el?.selectionStart ?? r.template.length;
    const end = el?.selectionEnd ?? at;
    set({ template: r.template.slice(0, at) + tok + r.template.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + tok.length, at + tok.length);
    });
  };

  return (
    <ToolLayout
      onFiles={list.add}
      overlayText="Drop to add files"
      mainLabel="Names"
      wide
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <button type="button" className="btn btn-ghost" onClick={() => { const f = csvFile('new names.csv', [['Old name', 'New name'], ...ordered.map((it, i) => [it.path, outPath(i)])]); downloadBlob(f.blob, f.name); }}>Save list</button>
          <PrimaryButton label={ordered.length === 1 ? 'Save renamed file' : 'Save renamed files'} busy={!!runner.busy} disabled={!!err} onClick={save} />
        </>
      }
      panelTitle="New names"
      panel={
        <>
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Pattern
              <input ref={tpl} className="field font-mono text-[13px]" value={r.template} onChange={(e) => set({ template: e.target.value })} />
            </label>
            <div className="flex flex-wrap gap-1" aria-label="Add to the pattern">
              {TOKENS.map(([t, label]) => (
                <button key={t} type="button" className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[11px] text-ink2 hover:border-accent-strong" title={label} onClick={() => insert(t)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <TextField label="Find" value={r.find} onChange={(find) => set({ find })} error={err} />
            <TextField label="Replace with" value={r.replace} onChange={(replace) => set({ replace })} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Check label="Match case" checked={r.matchCase} onChange={(matchCase) => set({ matchCase })} />
            <Check label="Use a pattern" checked={r.regex} onChange={(regex) => set({ regex })} />
          </div>
          <Segmented label="Capitals" name="case" columns={3} value={r.caseMode} onChange={(caseMode: Case) => set({ caseMode })} options={[{ value: 'keep', label: 'Keep' }, { value: 'lower', label: 'abc' }, { value: 'upper', label: 'ABC' }, { value: 'title', label: 'Abc Def' }, { value: 'sentence', label: 'Abc def' }]} />
          <Segmented label="Spaces" name="spaces" value={r.spaces} onChange={(spaces: Spaces) => set({ spaces })} options={[{ value: 'keep', label: 'Keep' }, { value: 'dash', label: 'a-b' }, { value: 'under', label: 'a_b' }, { value: 'none', label: 'ab' }]} />
          {/\{n\}/.test(r.template) && (
            <div className="grid grid-cols-3 gap-2.5">
              <NumberField label="Start at" value={r.start} min={0} onChange={(start) => set({ start })} />
              <NumberField label="Step" value={r.step} min={1} onChange={(step) => set({ step })} />
              <NumberField label="Digits" value={r.digits} min={1} max={8} onChange={(digits) => set({ digits })} />
            </div>
          )}
          <Segmented label="Order" name="order" value={order} onChange={setOrder} options={[{ value: 'added', label: 'As added' }, { value: 'name', label: 'Name' }, { value: 'date', label: 'Date' }, { value: 'size', label: 'Size' }]} />
          <Segmented label="Extension" name="ext" value={r.ext} onChange={(ext: ExtCase) => set({ ext })} options={[{ value: 'keep', label: 'Keep' }, { value: 'lower', label: '.jpg' }, { value: 'upper', label: '.JPG' }]} />
          {hasFolders && <Check label="Keep folders" checked={keepFolders} onChange={setKeepFolders} />}
          <button type="button" className="btn btn-ghost self-start" onClick={() => setR(START)}>Reset rules</button>
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="m-0 mr-auto text-sm text-ink2" data-count>
          <strong className="text-ink">{changed.toLocaleString()} of {ordered.length.toLocaleString()}</strong> {ordered.length === 1 ? 'name changes' : 'names change'}
          {clashes > 0 && <span className="ml-2 text-[color:light-dark(#b45309,#fbbf24)]">· {clashes} would clash, so a number is added</span>}
        </p>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={list.clear}>Clear</button>
      </div>
      <div className="min-h-0 overflow-auto rounded-xl border border-line bg-surface" style={{ maxHeight: 'max(300px, calc(100vh - 200px))' }}>
        <table className="w-full table-fixed border-collapse text-sm" aria-label="Old and new names" data-names>
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-10 border-b border-line bg-surface2 px-2 py-2 text-right text-xs font-semibold text-muted">#</th>
              <th className="border-b border-line bg-surface2 px-3 py-2 text-left text-xs font-semibold text-ink2">Now</th>
              <th className="w-6 border-b border-line bg-surface2" />
              <th className="border-b border-line bg-surface2 px-3 py-2 text-left text-xs font-semibold text-ink2">Becomes</th>
            </tr>
          </thead>
          <tbody>
            {ordered.slice(0, 3000).map((it, i) => {
              const same = names[i].name === it.file.name;
              return (
                <tr key={it.id} className="border-b border-line last:border-b-0" data-old={it.file.name}>
                  <td className="px-2 py-1.5 text-right text-xs tabular-nums text-muted">{i + 1}</td>
                  <td className="truncate px-3 py-1.5 text-ink2" title={it.path}>{it.file.name}{dirOf(it.path) && <span className="ml-1.5 text-xs text-muted">{dirOf(it.path)}</span>}</td>
                  <td className="text-center text-muted">→</td>
                  <td className={`truncate px-3 py-1.5 ${same ? 'text-muted' : 'font-medium text-ink'} ${names[i].clash ? 'bg-warn-soft' : ''}`} title={names[i].name} data-new>{names[i].name}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {ordered.length > 3000 && <p className="m-0 border-t border-line px-3 py-2 text-xs text-muted">Showing 3,000 of {ordered.length.toLocaleString()}. All of them are renamed.</p>}
      </div>
    </ToolLayout>
  );
}
