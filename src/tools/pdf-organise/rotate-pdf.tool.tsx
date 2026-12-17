
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import PageGrid, { PageAction } from '../../ui/pdf/PageGrid.tsx';
import { icons } from '../../ui/fields.tsx';
import { buildFromPages } from './ops.ts';

interface S {
  turns: number[];
}

export default function RotatePdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to rotate"
      dropHint="Turn every page, or only the ones that are sideways or upside down."
      action="Save rotated PDF"
      pick="keep"
      pickLabel="Pages to turn with the buttons below"
      pickInitial="all"
      initial={{ turns: [] }}
      panel={({ s, set, sel, pdf }) => {
        const turn = (deg: number) => {
          const t = Array.from({ length: pdf.pages }, (_, i) => s.turns[i] ?? 0);
          sel.list.forEach((i) => (t[i] = (t[i] + deg + 360) % 360));
          set({ turns: t });
        };
        const changed = s.turns.filter((t) => t % 360).length;
        return (
          <>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className="btn btn-ghost px-2" onClick={() => turn(-90)} disabled={!sel.list.length}>↺ Left</button>
              <button type="button" className="btn btn-ghost px-2" onClick={() => turn(90)} disabled={!sel.list.length}>↻ Right</button>
              <button type="button" className="btn btn-ghost px-2" onClick={() => turn(180)} disabled={!sel.list.length}>180°</button>
            </div>
            <p className="m-0 text-[13px] text-ink2">
              {changed ? `${changed} page${changed === 1 ? '' : 's'} will be turned.` : 'No pages turned yet. You can also turn single pages under each picture.'}
            </p>
            {changed > 0 && <button type="button" className="self-start border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" onClick={() => set({ turns: [] })}>Undo all turns</button>}
          </>
        );
      }}
      main={({ pdf, s, set, sel }) => (
        <PageGrid
          items={Array.from({ length: pdf.pages }, (_, i) => ({ key: String(i), doc: pdf.doc, page: i + 1, rotate: s.turns[i] ?? 0, label: `${i + 1}${s.turns[i] ? ` · ${s.turns[i]}°` : ''}`, tone: sel.set.has(i) ? ('selected' as const) : undefined }))}
          onToggle={(key, e) => sel.toggle(Number(key), e.shiftKey)}
          actions={(it) => {
            const i = Number(it.key);
            const spin = (d: number) => {
              const t = Array.from({ length: pdf.pages }, (_, k) => s.turns[k] ?? 0);
              t[i] = (t[i] + d + 360) % 360;
              set({ turns: t });
            };
            return (
              <>
                <PageAction label={`Turn page ${i + 1} left`} d={icons.rotateLeft} onClick={() => spin(-90)} />
                <PageAction label={`Turn page ${i + 1} right`} d={icons.rotate} onClick={() => spin(90)} />
              </>
            );
          }}
        />
      )}
      blocked={({ s }) => (s.turns.some((t) => t % 360) ? null : 'Turn at least one page first.')}
      run={async ({ pdf, s }, progress) => {
        const picks = Array.from({ length: pdf.pages }, (_, index) => ({ src: 0, index, rotate: s.turns[index] ?? 0 }));
        const blob = await buildFromPages([{ bytes: pdf.bytes, password: pdf.password }], picks, { progress });
        return { name: `${pdf.name} (rotated).pdf`, blob };
      }}
    />
  );
}
