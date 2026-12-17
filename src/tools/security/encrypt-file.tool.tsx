import { useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { Status, useResetOn, useRunner, type OutFile } from '../../ui/run.tsx';
import { AddFileButtons, FilesDrop, useFileList } from '../../ui/files/FileList.tsx';
import { fmtSize } from '../../ui/files/charts.tsx';
import { makeZip } from '../../lib/files/archive.ts';
import { lock } from '../../lib/security/crypt.ts';
import { LockFields, emptyLock, lockProblem, lockWith, type LockState } from './lockui.tsx';

export default function EncryptFile() {
  const list = useFileList();
  const runner = useRunner();
  const [ls, setLs] = useState<LockState>(emptyLock);
  const set = (p: Partial<LockState>) => setLs((x) => ({ ...x, ...p }));
  const [together, setTogether] = useState<'each' | 'one'>('each');
  const [asText, setAsText] = useState(false);
  useResetOn(runner, [list.items, ls, together, asText]);

  const items = list.items;
  const total = items.reduce((a, x) => a + x.file.size, 0);
  const problem = lockProblem(ls, 'lock');
  const one = together === 'one' && items.length > 1;
  const textTooBig = asText && (one ? total : Math.max(0, ...items.map((x) => x.file.size))) > 50 * 1024 * 1024;

  const go = () =>
    runner.run(
      async (progress) => {
        const w = lockWith(ls, 'lock');
        const say = (name: string) => (p: number) => progress(`Locking ${name}… ${Math.round(p * 100)}%`);
        if (one) {
          progress('Packing the files…');
          const zip = await makeZip(items.map((x) => ({ path: x.path, blob: x.file, date: new Date(x.file.lastModified) })), { level: 0 });
          const base = items[0].path.includes('/') ? items[0].path.split('/')[0] : 'locked-files';
          progress('Locking…');
          return { name: `${base}.zip.age`, blob: await lock(zip, w, { armor: asText, progress: say(`${base}.zip`) }) };
        }
        const out: OutFile[] = [];
        for (const it of items) {
          progress(`Locking ${it.file.name}…`);
          out.push({ name: `${it.path.split('/').pop()}.age`, blob: await lock(it.file, w, { armor: asText, progress: say(it.file.name) }) });
        }
        return out;
      },
      {
        zipName: 'locked-files.zip',
        title: (f) => (f.length === 1 ? 'Locked and saved' : `${f.length} files locked and saved as a ZIP`),
        note: () => (ls.mode === 'password' ? 'Open it with Sarva’s Decrypt File, or with the free age app: age -d file.age' : 'Only the people whose keys you added can open it.'),
      },
    );

  if (!items.length) {
    return (
      <ToolLayout mainLabel="Files" onFiles={list.add}>
        <FilesDrop title="Drop files to lock" hint="Any type and any size, one or many" onFiles={list.add} />
      </ToolLayout>
    );
  }

  return (
    <ToolLayout
      mainLabel="Files"
      onFiles={list.add}
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <PrimaryButton label={items.length === 1 || one ? 'Lock and save' : `Lock ${items.length} files`} icon={icons.lock} busy={!!runner.busy} disabled={!!problem || textTooBig} onClick={go} />
        </>
      }
      panelTitle="Lock"
      runner={runner}
      panel={
        <>
          <LockFields s={ls} set={set} purpose="lock" />
          {items.length > 1 && <Segmented label="Several files" name="together" value={together} onChange={setTogether} options={[{ value: 'each', label: 'Each on its own' }, { value: 'one', label: 'All in one' }]} />}
          <Segmented label="Save as" name="astext" value={asText ? 'text' : 'file'} onChange={(v) => setAsText(v === 'text')} options={[{ value: 'file', label: 'File' }, { value: 'text', label: 'Text' }]} />
          {textTooBig && <p className="m-0 text-xs text-warn">Text is for small files, up to 50 MB.</p>}
          {problem && (ls.pass || ls.repeat || ls.keys) ? <p className="m-0 text-xs text-muted" data-problem>{problem}</p> : null}
        </>
      }
    >
      <div className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
          <span className="text-[13px] font-semibold" data-count>{items.length} file{items.length === 1 ? '' : 's'} · {fmtSize(total)}</span>
          <button type="button" className="icon-quiet ml-auto h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={list.clear}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        </div>
        <ul className="m-0 max-h-[calc(100vh-200px)] list-none overflow-auto p-0" data-files>
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0" data-file={it.path}>
              <Icon d={icons.file} size={15} />
              <span className="min-w-0 flex-1 truncate">{it.path}</span>
              <span className="flex-none tabular-nums text-xs text-muted">{fmtSize(it.file.size)}</span>
              <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${it.path}`} onClick={() => list.remove(new Set([it.id]))}>
                <Icon d={icons.x} size={14} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </ToolLayout>
  );
}
