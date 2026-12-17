import { useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check } from '../../ui/fields.tsx';
import PageGrid from '../../ui/pdf/PageGrid.tsx';
import { useMultiPdf } from '../../ui/pdf/useMultiPdf.tsx';
import { formatBytes } from '../../lib/format.ts';
import { buildFromPages, type PagePick } from './ops.ts';

const FRONT = '#0f766e';
const BACK = '#7c3aed';

export default function Interleave() {
  const multi = useMultiPdf();
  const runner = useRunner();
  const [reverseBacks, setReverseBacks] = useState(true);
  const intake = useFileIntake((f) => multi.add(f.slice(0, Math.max(0, 2 - multi.files.length))), multi.files.length > 0);
  useResetOn(runner, [multi.files, reverseBacks]);

  if (!multi.files.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop your front and back scans" hint="Two PDFs (fronts, then backs), or one PDF with all fronts followed by all backs." accept="application/pdf,.pdf" onFiles={(f) => multi.add(f.slice(0, 2))} />
        {multi.notices}
      </div>
    );
  }

  const two = multi.files.length >= 2;
  const fronts = multi.files[0];
  const backs = two ? multi.files[1] : multi.files[0];
  // One file: first half fronts, second half backs.
  const frontPages = two ? [...Array(fronts.pages).keys()] : [...Array(Math.ceil(fronts.pages / 2)).keys()];
  let backPages = two ? [...Array(backs.pages).keys()] : [...Array(fronts.pages).keys()].slice(Math.ceil(fronts.pages / 2));
  if (reverseBacks) backPages = [...backPages].reverse();

  const order: PagePick[] = [];
  for (let i = 0; i < Math.max(frontPages.length, backPages.length); i += 1) {
    if (i < frontPages.length) order.push({ src: 0, index: frontPages[i] });
    if (i < backPages.length) order.push({ src: two ? 1 : 0, index: backPages[i] });
  }
  const uneven = frontPages.length !== backPages.length;

  const save = () =>
    runner.run(async (progress) => {
      const blob = await buildFromPages(multi.files.slice(0, 2).map((f) => ({ bytes: f.bytes, password: f.password })), order, { progress });
      return { name: `${fronts.name} (combined).pdf`, blob };
    });

  const slot = (label: string, color: string, f: typeof fronts, count: number) => (
    <div className="card flex min-w-0 flex-1 items-center gap-3 p-3">
      <span className="h-8 w-1.5 flex-none rounded" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
        <p data-name className="m-0 truncate text-sm font-medium" title={f.file.name}>{f.file.name}</p>
        <p className="m-0 text-xs text-muted">{count} page{count === 1 ? '' : 's'} · {formatBytes(f.file.size)}</p>
      </div>
    </div>
  );

  return (
    <ToolLayout
      onFiles={(f) => multi.add(f.slice(0, Math.max(0, 2 - multi.files.length)))}
      overlayText={two ? 'Remove a file to replace it' : 'Drop the backs PDF'}
      mainLabel="Pages"
      actions={
        <>
          {!two && <AddButton label="Add backs PDF" onClick={intake.open} />}
          <PrimaryButton label="Combine pages" busy={!!runner.busy} onClick={save} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Check label="Backs are in reverse order" hint="Most scanners feed the stack upside down for the second pass, so the last back comes first." checked={reverseBacks} onChange={setReverseBacks} />
          {two && (
            <button type="button" className="btn btn-ghost" onClick={() => multi.move(0, 1)}>Swap fronts and backs</button>
          )}
          {uneven && <p className="m-0 text-[13px] text-ink2">The fronts and backs have different page counts. The extra pages go at the end.</p>}
          <button type="button" className="btn btn-ghost" onClick={multi.clear}>Start again</button>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept="application/pdf,.pdf" multiple={false} />
      {multi.notices}
      <div className="flex flex-col gap-3 sm:flex-row">
        {slot('Fronts', FRONT, fronts, frontPages.length)}
        {two ? slot('Backs', BACK, backs, backPages.length) : (
          <div className="card flex min-w-0 flex-1 items-center gap-3 border-dashed p-3 text-sm text-ink2">
            <span className="h-8 w-1.5 flex-none rounded" style={{ background: BACK }} />
            Backs: the second half of the same file ({backPages.length} page{backPages.length === 1 ? '' : 's'}). Or add a separate backs PDF.
          </div>
        )}
      </div>
      <p className="m-0 text-[13px] text-ink2">Result: {order.length} pages</p>
      <PageGrid
        items={order.map((p, i) => {
          const f = multi.files[p.src];
          const isFront = p.src === 0 && (two || frontPages.includes(p.index));
          return { key: `${i}`, doc: f.doc, page: p.index + 1, label: `${i + 1}`, tag: { text: `${isFront ? 'F' : 'B'}${p.index + 1}`, color: isFront ? FRONT : BACK } };
        })}
      />
    </ToolLayout>
  );
}
