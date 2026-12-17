import { useEffect, useState } from 'react';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { NumberField, Icon, icons } from '../../ui/fields.tsx';
import { formatBytes } from '../../lib/format.ts';
import { scanImages, type FoundImage } from './image-scan.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

interface S {
  found: FoundImage[] | null;
  off: string[];
  min: number;
}

function visible(s: S) {
  return (s.found ?? []).filter((f) => f.width >= s.min && f.height >= s.min);
}

function Scan({ pdf, s, set }: { pdf: LoadedPdf; s: S; set: (p: Partial<S>) => void }) {
  const [prog, setProg] = useState('Looking for pictures…');
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    scanImages(pdf, (d, t) => live && setProg(`Looking for pictures: page ${d} of ${t}…`))
      .then((found) => live && set({ found }))
      .catch(() => live && setErr('The pictures in this PDF could not be read.'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf]);
  useEffect(() => () => s.found?.forEach((f) => URL.revokeObjectURL(f.url)), [s.found]);

  if (err) return <p role="alert" className="m-0 text-sm font-medium text-danger">{err}</p>;
  if (!s.found)
    return (
      <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
        {prog}
      </p>
    );
  const list = visible(s);
  if (!list.length) return <p className="m-0 text-sm text-ink2">No pictures found{s.found.length ? ` at least ${s.min} pixels wide` : ''} in this PDF.</p>;
  const off = new Set(s.off);
  return (
    <ol className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
      {list.map((f) => {
        const on = !off.has(f.id);
        return (
          <li key={f.id} data-image className="flex flex-col gap-1">
            <button
              type="button"
              aria-pressed={on}
              aria-label={`Picture from page ${f.page}, ${f.width} by ${f.height}`}
              onClick={() => set({ off: on ? [...s.off, f.id] : s.off.filter((x) => x !== f.id) })}
              className={`relative flex aspect-square items-center justify-center rounded-lg border bg-surface2 p-2 ${on ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'border-line opacity-60'}`}
            >
              <img src={f.url} alt="" className="max-h-full max-w-full object-contain" />
              {on && <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent"><Icon d={icons.check} size={12} /></span>}
            </button>
            <span className="text-xs text-ink2">
              Page {f.page} · {f.width}×{f.height} · {f.kind.toUpperCase()} · {formatBytes(f.blob.size)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function ExtractImages() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to take out its pictures"
      dropHint="JPEG photos come out exactly as they were stored. Other pictures are saved as PNG."
      action="Save pictures"
      initial={{ found: null, off: [], min: 32 }}
      panel={({ s, set }) => {
        const list = visible(s);
        const chosen = list.filter((f) => !s.off.includes(f.id));
        return (
          <>
            <NumberField label="Skip pictures smaller than" value={s.min} min={0} max={2000} unit="px" onChange={(min) => set({ min })} />
            {s.found && (
              <>
                <p className="m-0 text-[13px] text-ink2">
                  {list.length} picture{list.length === 1 ? '' : 's'} found · {chosen.length} chosen
                </p>
                <div className="flex gap-1.5">
                  <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => set({ off: [] })}>All</button>
                  <button type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => set({ off: list.map((f) => f.id) })}>None</button>
                </div>
              </>
            )}
          </>
        );
      }}
      main={({ pdf, s, set }) => <Scan pdf={pdf} s={s} set={set} />}
      blocked={({ s }) => (!s.found ? 'Still looking for pictures. One moment.' : visible(s).some((f) => !s.off.includes(f.id)) ? null : 'There are no pictures chosen.')}
      zipName={({ pdf }) => `${pdf.name} (pictures).zip`}
      run={async ({ pdf, s }) => {
        const chosen = visible(s).filter((f) => !s.off.includes(f.id));
        return chosen.map((f, i) => ({ name: `${pdf.name} - page ${f.page} - ${i + 1}.${f.kind}`, blob: f.blob }));
      }}
    />
  );
}
