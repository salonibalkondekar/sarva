import { useEffect, useMemo, useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, type OutFile } from '../../ui/run.tsx';
import { Check } from '../../ui/fields.tsx';
import { AddFileButtons, FilesDrop, useFileList, type ListItem } from '../../ui/files/FileList.tsx';
import { fmtSize } from '../../ui/files/charts.tsx';
import { Pill, Stats, csvFile } from '../pdf-inspect/common.tsx';
import { findCopies, lookAlikes, pictureHash, type DupeGroup } from '../../lib/files/dupes.ts';
import { dirOf } from '../../lib/files/folder.ts';
import { downloadBlob } from '../../lib/download.ts';

type Keep = 'first' | 'short' | 'new' | 'old';
type Near = 'close' | 'loose';
const PIC = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img src={url} alt="" loading="lazy" className="h-10 w-10 flex-none rounded-md bg-surface2 object-cover" /> : null;
}

function pickKeep(ids: number[], byId: Map<number, ListItem>, rule: Keep): number {
  const files = ids.map((id) => byId.get(id)!);
  const best = files.reduce((a, b) => {
    if (rule === 'short') return b.path.length < a.path.length ? b : a;
    if (rule === 'new') return b.file.lastModified > a.file.lastModified ? b : a;
    if (rule === 'old') return b.file.lastModified < a.file.lastModified ? b : a;
    return a;
  });
  return best.id;
}

export default function DuplicateFileFinder() {
  const list = useFileList();
  const runner = useRunner();
  const [groups, setGroups] = useState<DupeGroup[] | null>(null);
  const [progress, setProgress] = useState('');
  const [rule, setRule] = useState<Keep>('first');
  const [similar, setSimilar] = useState(false);
  const [near, setNear] = useState<Near>('close');
  const [hashes, setHashes] = useState<Map<number, bigint> | null>(null);
  // Files the person chose to drop (ticked off). Starts from the rule.
  const [dropped, setDropped] = useState<Set<number>>(new Set());
  const byId = useMemo(() => new Map(list.items.map((x) => [x.id, x])), [list.items]);

  useEffect(() => {
    if (!list.items.length) return;
    const signal = { cancelled: false };
    setGroups(null);
    findCopies(list.items, (d, t) => setProgress(t && d < t ? `Comparing ${d} of ${t} same-size files…` : ''), signal).then((g) => {
      if (signal.cancelled) return;
      setGroups(g);
      setProgress('');
    });
    return () => {
      signal.cancelled = true;
    };
  }, [list.items]);
  useEffect(() => {
    if (!similar) return;
    const signal = { cancelled: false };
    (async () => {
      const m = new Map(hashes ?? []);
      const pics = list.items.filter((x) => PIC.test(x.file.name) && !m.has(x.id));
      for (const [k, it] of pics.entries()) {
        if (signal.cancelled) return;
        setProgress(`Looking at picture ${k + 1} of ${pics.length}…`);
        const h = await pictureHash(it.file);
        if (h !== null) m.set(it.id, h);
      }
      if (!signal.cancelled) {
        setHashes(m);
        setProgress('');
      }
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [similar, list.items]); // eslint-disable-line react-hooks/exhaustive-deps

  const exactOf = useMemo(() => {
    const m = new Map<number, string>();
    for (const g of groups ?? []) for (const id of g.ids) m.set(id, g.key);
    return m;
  }, [groups]);
  const near_ = useMemo(() => {
    if (!similar || !hashes) return [];
    // Exact copies are already listed; compare each copy group once.
    const seen = new Set<string>();
    const hs = [...hashes.entries()].filter(([id]) => {
      const k = exactOf.get(id);
      if (!k) return true;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return lookAlikes(hs.map(([id, h]) => ({ id, h })), near === 'close' ? 6 : 12, () => false);
  }, [similar, hashes, near, exactOf]);
  useEffect(() => {
    const d = new Set<number>();
    for (const g of groups ?? []) {
      const keep = pickKeep(g.ids, byId, rule);
      g.ids.forEach((id) => id !== keep && d.add(id));
    }
    setDropped(d);
  }, [groups, rule, byId]);

  if (!list.items.length) return <FilesDrop title="Drop files or a folder to find copies" hint="Finds exact copies even when the names differ, and optionally photos that look alike." onFiles={list.add} />;

  const extra = (groups ?? []).reduce((n, g) => n + g.ids.length - 1, 0);
  const wasted = (groups ?? []).reduce((n, g) => n + g.size * (g.ids.length - 1), 0);
  const empties = list.items.filter((x) => !x.file.size).length;
  const fmt = (n: number) => fmtSize(n, 1000);
  const toggle = (id: number) => setDropped((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const save = () =>
    runner.run(
      async () => list.items.filter((x) => !dropped.has(x.id)).map((x): OutFile => ({ name: x.path, blob: x.file })),
      { zipName: 'without copies.zip', title: (f) => `${f.length} files kept, saved as a ZIP`, note: () => `${dropped.size} ${dropped.size === 1 ? 'copy' : 'copies'} left out · ${fmt([...dropped].reduce((n, id) => n + (byId.get(id)?.file.size ?? 0), 0))} saved` },
    );
  const report = () => {
    const rows: (string | number)[][] = [['Group', 'Kind', 'File', 'Size (bytes)', 'Modified', 'Keep', 'Fingerprint (SHA-256)']];
    (groups ?? []).forEach((g, i) => g.ids.forEach((id) => { const x = byId.get(id)!; rows.push([i + 1, 'Exact copy', x.path, x.file.size, new Date(x.file.lastModified).toISOString(), dropped.has(id) ? 'no' : 'yes', g.key]); }));
    near_.forEach((g, i) => g.forEach((id) => { const x = byId.get(id)!; rows.push([`L${i + 1}`, 'Looks alike', x.path, x.file.size, new Date(x.file.lastModified).toISOString(), dropped.has(id) ? 'no' : 'yes', '']); }));
    const f = csvFile('duplicates.csv', rows);
    downloadBlob(f.blob, f.name);
  };

  const Row = ({ id, exact }: { id: number; exact: boolean }) => {
    const x = byId.get(id)!;
    const keep = !dropped.has(id);
    return (
      <li className={`flex items-center gap-3 px-3 py-1.5 ${keep ? '' : 'opacity-60'}`} data-file={x.path}>
        <input type="checkbox" className="h-4 w-4 flex-none accent-[var(--accent)]" checked={keep} onChange={() => toggle(id)} aria-label={`Keep ${x.path}`} />
        {PIC.test(x.file.name) && <Thumb file={x.file} />}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${keep ? 'text-ink' : 'text-ink2 line-through'}`} title={x.path}>{x.file.name}</span>
          <span className="block truncate text-xs text-muted">{dirOf(x.path) || 'Top level'} · {new Date(x.file.lastModified).toLocaleDateString(undefined, { dateStyle: 'medium' })}{exact ? '' : ` · ${fmt(x.file.size)}`}</span>
        </span>
        {keep ? <Pill tone="ok">Keep</Pill> : <Pill>Leave out</Pill>}
      </li>
    );
  };

  return (
    <ToolLayout
      onFiles={list.add}
      overlayText="Drop to add files"
      mainLabel="Copies"
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <PrimaryButton label="Save without copies" busy={!!runner.busy} disabled={!dropped.size} onClick={save} />
        </>
      }
      panelTitle="Copies"
      panel={
        <>
          <Segmented label="Keep the copy that's" name="keep" columns={2} value={rule} onChange={setRule} options={[{ value: 'first', label: 'Added first' }, { value: 'short', label: 'Shortest path' }, { value: 'new', label: 'Newest' }, { value: 'old', label: 'Oldest' }]} />
          <Check label="Also find look-alike photos" hint="Resized or re-saved copies of the same picture." checked={similar} onChange={setSimilar} />
          {similar && <Segmented label="How alike" name="near" value={near} onChange={setNear} options={[{ value: 'close', label: 'Very' }, { value: 'loose', label: 'Roughly' }]} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" disabled={!groups} onClick={report}>Save report</button>
            <button type="button" className="btn btn-ghost" onClick={() => (list.clear(), setHashes(null))}>Clear</button>
          </div>
        </>
      }
      runner={runner}
    >
      <Stats
        items={[
          { label: 'Files checked', value: list.items.length.toLocaleString(), hint: empties ? `${empties} empty ${empties === 1 ? 'file' : 'files'} skipped` : undefined },
          { label: 'Sets of copies', value: groups ? groups.length.toLocaleString() : '…' },
          { label: 'Extra copies', value: groups ? extra.toLocaleString() : '…' },
          { label: 'Space to free', value: groups ? fmt(wasted) : '…' },
        ]}
      />
      {progress && <p role="status" className="m-0 text-sm text-ink2">{progress}</p>}
      <div className="flex min-h-0 flex-col gap-3 overflow-auto" style={{ maxHeight: 'max(300px, calc(100vh - 250px))' }} data-groups>
        {groups && !groups.length && !near_.length && <p className="m-0 rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-ink">No copies found. Every file is different.</p>}
        {(groups ?? []).map((g) => (
          <section key={g.key} className="card overflow-hidden" data-group="exact">
            <h3 className="m-0 flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-[13px] font-semibold text-ink">
              <span>{g.ids.length} identical files</span>
              <span className="font-normal text-muted">{fmt(g.size)} each</span>
            </h3>
            <ul className="m-0 list-none divide-y divide-line p-0">{g.ids.map((id) => <Row key={id} id={id} exact />)}</ul>
          </section>
        ))}
        {near_.map((g, i) => (
          <section key={`n${i}`} className="card overflow-hidden" data-group="near">
            <h3 className="m-0 flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-[13px] font-semibold text-ink">
              <span>{g.length} photos look alike</span>
              <span className="font-normal text-muted">Not identical: check before leaving one out</span>
            </h3>
            <ul className="m-0 list-none divide-y divide-line p-0">{g.map((id) => <Row key={id} id={id} exact={false} />)}</ul>
          </section>
        ))}
      </div>
    </ToolLayout>
  );
}
