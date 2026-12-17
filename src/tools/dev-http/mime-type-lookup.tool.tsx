import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { detectType } from '../../lib/files/magic.ts';
import { findMime, MIME_GROUPS, MIMES, type MimeGroup } from '../../lib/dev/mime.ts';

interface Found {
  name: string;
  real: string;
  realName: string;
  byName: string | undefined;
  sure: boolean;
}

export default function MimeTypeLookup() {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<'All' | MimeGroup>('All');
  const [found, setFound] = useState<Found[]>([]);
  const list = useMemo(() => findMime(q).filter((r) => group === 'All' || r.group === group), [q, group]);
  const onFiles = async (files: File[]) => {
    const out: Found[] = [];
    for (const f of files.slice(0, 20)) {
      const t = await detectType(f);
      const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '';
      out.push({ name: f.name, real: t.mime, realName: t.name, byName: ext ? MIMES.find((r) => r.exts.includes(ext))?.type : undefined, sure: t.by !== 'name' });
    }
    setFound(out);
  };
  const intake = useFileIntake(onFiles, false);
  return (
    <ToolLayout
      mainLabel="MIME types"
      onFiles={onFiles}
      overlayText="Drop files to see what they really are"
      actions={
        <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={intake.open}>
          <Icon d={icons.plus} />
          Check files
        </button>
      }
    >
      <FileInput intake={intake} />
      <div className="flex flex-col gap-3">
        <input className="field h-11 text-[15px]" type="search" aria-label="Search types" placeholder=".webp, image/png or “spreadsheet”, or drop a file" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
          {(['All', ...MIME_GROUPS] as const).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={`h-8 rounded-full border px-3 text-[13px] whitespace-nowrap ${group === g ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        {found.length > 0 && (
          <section className="card overflow-hidden" data-found>
            <ul className="m-0 list-none divide-y divide-line p-0">
              {found.map((f) => (
                <li key={f.name} className="flex flex-col gap-0.5 px-3.5 py-2 text-[13px]" data-file={f.name}>
                  <span className="font-medium">{f.name}</span>
                  <span>
                    {f.sure ? 'Is really ' : 'Looks like '}
                    <span className="font-semibold">{f.realName}</span> · <code className="font-mono" data-real>{f.real}</code>
                  </span>
                  {f.byName && f.byName !== f.real && f.sure && <span className="text-[var(--warn)]" data-mismatch>Its name says {f.byName}.</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card overflow-hidden">
          <table className="w-full border-collapse text-[13px]" aria-label="Types">
            <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
              <tr>
                <th className="border-b border-line px-3.5 py-2 font-medium">Extension</th>
                <th className="border-b border-line px-3 py-2 font-medium">MIME type</th>
                <th className="border-b border-line px-3 py-2 font-medium">What it is</th>
                <th className="border-b border-line" />
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 300).map((r) => (
                <tr key={r.type + r.exts[0]} className="border-b border-line last:border-b-0" data-mime={r.exts[0]}>
                  <td className="px-3.5 py-1.5 font-mono">{r.exts.map((e) => `.${e}`).join(' ')}</td>
                  <td className="px-3 py-1.5 font-mono break-all" data-type>{r.type}</td>
                  <td className="px-3 py-1.5 text-ink2">{r.name}</td>
                  <td className="w-16 px-2 py-1 text-right">
                    <CopyBtn small label="Copy" text={() => r.type} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="m-0 p-3.5 text-sm text-muted">Nothing matches. Try the extension without the dot, or part of the type.</p>}
        </section>
      </div>
    </ToolLayout>
  );
}
