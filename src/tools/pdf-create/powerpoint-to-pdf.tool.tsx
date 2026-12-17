import FileToPdf from './FileToPdf.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import { pptxNotes, pptxToPdf, readPptx, type Pptx } from './pptx.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  hidden: boolean;
  name: string;
}

export default function PowerPointToPdf() {
  return (
    <FileToPdf<Pptx, S>
      dropTitle="Drop a PowerPoint file"
      dropHint="Each slide of a .pptx becomes a PDF page, with real text you can select and search."
      accept=".pptx,.ppsx,.potx,.pptm,application/vnd.openxmlformats-officedocument.presentationml.presentation"
      isFile={(f) => /\.(pptx|ppsx|potx|pptm|ppt|pps)$/i.test(f.name)}
      wrongFile="That is not a PowerPoint file. Choose a .pptx file."
      initial={{ hidden: false, name: '' }}
      load={async (f) => {
        const p = await readPptx(new Uint8Array(await f.arrayBuffer()));
        return { model: p, notes: pptxNotes(p) };
      }}
      nameOf={(s) => s.name}
      panel={({ s, set, loaded }) => {
        const hiddenCount = loaded.model.slides.filter((x) => x.hidden).length;
        return (
          <>
            <p className="m-0 text-[13px] text-ink2">
              {loaded.model.slides.length} slide{loaded.model.slides.length === 1 ? '' : 's'} · page size follows the slides ({Math.round(loaded.model.width)} × {Math.round(loaded.model.height)} pt)
            </p>
            {hiddenCount > 0 && <Check label={`Include ${hiddenCount} hidden slide${hiddenCount > 1 ? 's' : ''}`} checked={s.hidden} onChange={(hidden) => set({ hidden })} />}
            <TextField label="File name" value={s.name} placeholder={baseName(loaded.file.name)} onChange={(name) => set({ name })} />
          </>
        );
      }}
      build={async (l, s, progress) => {
        const visible = l.model.slides.some((x) => !x.hidden);
        return pptxToPdf(l.model, { hidden: s.hidden || !visible }, progress);
      }}
    />
  );
}
