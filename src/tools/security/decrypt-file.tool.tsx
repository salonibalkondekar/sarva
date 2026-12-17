import { useEffect, useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { Icon, icons, NumberField } from '../../ui/fields.tsx';
import { Status, useResetOn, useRunner, type OutFile } from '../../ui/run.tsx';
import { AddFileButtons, FilesDrop, useFileList } from '../../ui/files/FileList.tsx';
import { fmtSize } from '../../ui/files/charts.tsx';
import { CryptError, inspectLocked, unlockAge, unlockOpenSSL, type Locked } from '../../lib/security/crypt.ts';
import { putHandoff } from '../../lib/handoff.ts';
import { toolHref } from '../../lib/paths.ts';
import { LockFields, emptyLock, lockProblem, lockWith, type LockState } from './lockui.tsx';

function describe(l: Locked | null | undefined): string {
  if (l === undefined) return 'Checking…';
  if (!l) return 'Not a locked file Sarva knows';
  if (l.format === 'openssl') return 'OpenSSL · password';
  const kind = l.format === 'age-text' ? 'age text' : 'age';
  if (l.password) return `${kind} · password`;
  if (l.keys.length) return `${kind} · ${l.people === 1 ? `one ${l.keys[0]}` : `${l.people} people’s keys`}`;
  return kind;
}

/** The name the file had before it was locked. */
export function unlockedName(name: string): string {
  const n = name.replace(/\.(age|enc|aes|locked)$/i, '');
  return n === name ? `${name}.unlocked` : n || 'unlocked';
}

export default function DecryptFile() {
  const list = useFileList();
  const runner = useRunner();
  const [ls, setLs] = useState<LockState>(emptyLock);
  const set = (p: Partial<LockState>) => setLs((x) => ({ ...x, ...p }));
  const [kinds, setKinds] = useState<Record<number, Locked | null>>({});
  const [rounds, setRounds] = useState(10000);
  const [out, setOut] = useState<OutFile[]>([]);
  useResetOn(runner, [list.items, ls, rounds]);

  useEffect(() => {
    let live = true;
    for (const it of list.items) {
      if (it.id in kinds) continue;
      inspectLocked(it.file).then((k) => live && setKinds((m) => ({ ...m, [it.id]: k })));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.items]);

  const known = list.items.filter((it) => kinds[it.id]);
  const needKey = known.length > 0 && known.every((it) => !kinds[it.id]!.password);
  const needPassword = known.some((it) => kinds[it.id]!.password);
  const hasOpenSSL = known.some((it) => kinds[it.id]!.format === 'openssl');
  // Pick the right way in for the files given.
  useEffect(() => {
    if (needKey && ls.mode !== 'key') set({ mode: 'key' });
    if (!needKey && needPassword && !known.some((it) => kinds[it.id]!.keys.length) && ls.mode !== 'password') set({ mode: 'password' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needKey, needPassword]);

  const problem = lockProblem(ls, 'unlock');
  const opened = out.find((f) => /\.zip$/i.test(f.name));

  const go = () => {
    setOut([]);
    return runner.run(
      async (progress) => {
        const results: OutFile[] = [];
        for (const it of known) {
          const k = kinds[it.id]!;
          progress(`Unlocking ${it.file.name}…`);
          try {
            let blob: Blob;
            if (k.format === 'openssl') {
              if (ls.mode !== 'password') throw new CryptError('OpenSSL files open with a password, not a key.', 'wrong');
              blob = (await unlockOpenSSL(it.file, ls.pass, rounds)).blob;
            } else blob = await unlockAge(it.file, lockWith(ls, 'unlock'), (p) => progress(`Unlocking ${it.file.name}… ${Math.round(p * 100)}%`));
            results.push({ name: unlockedName(it.path.split('/').pop()!), blob });
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            const err = new Error(known.length > 1 ? `${it.file.name}: ${msg}` : msg) as Error & { expected?: boolean };
            err.expected = e instanceof CryptError;
            throw err;
          }
        }
        setOut(results);
        return results;
      },
      { zipName: 'unlocked-files.zip', title: (f) => (f.length === 1 ? 'Unlocked and saved' : `${f.length} files unlocked and saved as a ZIP`) },
    );
  };

  if (!list.items.length) {
    return (
      <ToolLayout mainLabel="Files" onFiles={list.add}>
        <FilesDrop title="Drop locked files" hint="age files (.age) and OpenSSL files" onFiles={list.add} />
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
          <PrimaryButton label={known.length > 1 ? `Unlock ${known.length} files` : 'Unlock and save'} icon={icons.unlock} busy={!!runner.busy} disabled={!known.length || !!problem} onClick={go} />
        </>
      }
      panelTitle="Unlock"
      panel={
        <>
          <LockFields s={ls} set={set} purpose="unlock" />
          {hasOpenSSL && ls.mode === 'password' && <NumberField label="OpenSSL rounds (-iter)" value={rounds} min={1} max={10_000_000} onChange={setRounds} />}
          <Status runner={runner} />
          {opened && !runner.busy && (
            <button
              type="button"
              className="btn btn-ghost self-start"
              onClick={async () => {
                await putHandoff([new File([opened.blob], opened.name, { type: 'application/zip' })]);
                location.href = toolHref('zip-extractor');
              }}
            >
              Open {opened.name} in ZIP Extractor
            </button>
          )}
        </>
      }
    >
      <div className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
          <span className="text-[13px] font-semibold">{list.items.length} file{list.items.length === 1 ? '' : 's'}</span>
          <button type="button" className="icon-quiet ml-auto h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => { list.clear(); setOut([]); }}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        </div>
        <ul className="m-0 max-h-[calc(100vh-200px)] list-none overflow-auto p-0" data-files>
          {list.items.map((it) => (
            <li key={it.id} className={`flex items-center gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0 ${kinds[it.id] === null ? 'opacity-60' : ''}`} data-file={it.path}>
              <Icon d={kinds[it.id] ? icons.lock : icons.file} size={15} />
              <span className="min-w-0 flex-1 truncate">{it.path}</span>
              <span className="flex-none text-xs text-ink2" data-kind>{describe(kinds[it.id])}</span>
              <span className="w-16 flex-none text-right tabular-nums text-xs text-muted">{fmtSize(it.file.size)}</span>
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
