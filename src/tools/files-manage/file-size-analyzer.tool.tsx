import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { AddFileButtons, FilesDrop, useFileList } from '../../ui/files/FileList.tsx';
import { BarList, SizeBands, fmtSize, type Bar, type Base } from '../../ui/files/charts.tsx';
import { Card, Stats, csvFile } from '../pdf-inspect/common.tsx';
import { extOf, kindFromName, KIND_LABEL } from '../../lib/files/magic.ts';
import { dirOf } from '../../lib/files/folder.ts';
import { downloadBlob } from '../../lib/download.ts';

type Group = 'kind' | 'ext' | 'folder';
type Top = 20 | 100 | 0;

export default function FileSizeAnalyzer() {
  const list = useFileList();
  const [base, setBase] = useState<Base>(1000);
  const [group, setGroup] = useState<Group>('kind');
  const [top, setTop] = useState<Top>(20);
  const items = list.items;
  const fmt = (n: number) => fmtSize(n, base);

  const sizes = useMemo(() => items.map((x) => x.file.size).sort((a, b) => a - b), [items]);
  const total = sizes.reduce((n, x) => n + x, 0);
  const hasFolders = items.some((x) => x.path.includes('/'));
  const bars = useMemo((): Bar[] => {
    const m = new Map<string, Bar>();
    for (const it of items) {
      const key = group === 'kind' ? KIND_LABEL[kindFromName(it.file.name)] : group === 'ext' ? (extOf(it.file.name) ? `.${extOf(it.file.name)}` : 'No extension') : dirOf(it.path).split('/').slice(0, 2).join('/') || '(top level)';
      const b = m.get(key) ?? { label: key, value: 0, count: 0 };
      b.value += it.file.size;
      b.count += 1;
      m.set(key, b);
    }
    return [...m.values()].sort((a, b) => b.value - a.value || b.count - a.count);
  }, [items, group]);
  const biggest = useMemo(() => [...items].sort((a, b) => b.file.size - a.file.size), [items]);

  if (!items.length) return <FilesDrop title="Drop files or a folder to see what takes up space" hint="Totals by kind, the biggest files, and how sizes spread out." onFiles={list.add} />;

  const median = sizes.length % 2 ? sizes[(sizes.length - 1) / 2] : (sizes[sizes.length / 2 - 1] + sizes[sizes.length / 2]) / 2;
  const shown = top ? biggest.slice(0, top) : biggest;
  const report = () => {
    const f = csvFile('file sizes.csv', [['File', 'Folder', 'Kind', 'Extension', 'Size (bytes)', 'Size', 'Share of total (%)'], ...biggest.map((x) => [x.file.name, dirOf(x.path), KIND_LABEL[kindFromName(x.file.name)], extOf(x.file.name), x.file.size, fmt(x.file.size), ((x.file.size / Math.max(1, total)) * 100).toFixed(2)])]);
    downloadBlob(f.blob, f.name);
  };

  return (
    <ToolLayout
      onFiles={list.add}
      overlayText="Drop to add files"
      mainLabel="Sizes"
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <button type="button" className="btn btn-primary" onClick={report}>Save report</button>
        </>
      }
      panelTitle="View"
      panel={
        <>
          <Segmented label="Group by" name="group" value={group} onChange={setGroup} options={[{ value: 'kind', label: 'Kind' }, { value: 'ext', label: 'Extension' }, ...(hasFolders ? [{ value: 'folder' as const, label: 'Folder' }] : [])]} />
          <Segmented label="Biggest files" name="top" value={top} onChange={setTop} options={[{ value: 20, label: 'Top 20' }, { value: 100, label: 'Top 100' }, { value: 0, label: 'All' }]} />
          <Segmented label="1 KB is" name="base" value={base} onChange={setBase} options={[{ value: 1000, label: '1000 bytes' }, { value: 1024, label: '1024 bytes' }]} />
          <button type="button" className="btn btn-ghost self-start" onClick={list.clear}>Clear list</button>
        </>
      }
    >
      <Stats
        items={[
          { label: 'Files', value: items.length.toLocaleString() },
          { label: 'Total', value: fmt(total), hint: `${total.toLocaleString()} bytes` },
          { label: 'Average', value: fmt(Math.round(total / items.length)) },
          { label: 'Median', value: fmt(Math.round(median)), hint: 'Half are smaller' },
          { label: 'Largest', value: fmt(sizes[sizes.length - 1]), hint: `${((sizes[sizes.length - 1] / Math.max(1, total)) * 100).toFixed(0)}% of the total` },
        ]}
      />
      <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
        <Card title={group === 'kind' ? 'By kind' : group === 'ext' ? 'By extension' : 'By folder'}>
          <div className="px-4 py-2"><BarList rows={bars} format={fmt} label={group === 'kind' ? 'Size by kind' : group === 'ext' ? 'Size by extension' : 'Size by folder'} /></div>
        </Card>
        <Card title="How sizes spread">
          <div className="px-3 pb-2 pt-3"><SizeBands sizes={sizes} base={base} /></div>
        </Card>
      </div>
      <Card title={top && biggest.length > top ? `Biggest ${top} of ${items.length.toLocaleString()}` : 'Biggest files'}>
        <div className="max-h-[42vh] overflow-auto">
          <table className="w-full table-fixed border-collapse text-sm" aria-label="Biggest files" data-biggest>
            <colgroup><col /><col className="w-32" /><col className="w-24" /><col className="w-32" /></colgroup>
            <thead className="sticky top-0">
              <tr>
                {['File', 'Kind', 'Size', 'Share'].map((h, i) => <th key={h} className={`whitespace-nowrap border-b border-line bg-surface2 px-3 py-2 text-xs font-semibold text-ink2 ${i >= 2 ? 'text-right' : 'text-left'}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id} className="border-b border-line last:border-b-0">
                  <td className="truncate px-3 py-1.5 text-ink" title={x.path}>{x.file.name}{dirOf(x.path) && <span className="ml-2 text-xs text-muted">{dirOf(x.path)}</span>}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-ink2">{KIND_LABEL[kindFromName(x.file.name)]}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-ink">{fmt(x.file.size)}</td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-xs tabular-nums text-muted">{((x.file.size / Math.max(1, total)) * 100).toFixed(1)}%</span>
                      <span className="h-1.5 w-12 rounded-full bg-surface2"><span className="block h-full rounded-full bg-accent-strong/70" style={{ width: `${Math.max(2, (x.file.size / Math.max(1, sizes[sizes.length - 1])) * 100)}%` }} /></span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </ToolLayout>
  );
}
