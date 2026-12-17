import { useRef } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { kb, naturalSize, readSvg, viewBoxOf } from '../../lib/design/svg.ts';
import { BACKDROP, BackdropPick, SVG_ACCEPT, SvgImg, SvgStart, useSvgFiles, type Backdrop } from './common.tsx';

type View = 'picture' | 'both' | 'code';
type Zoom = 'fit' | 'set';

export default function SvgViewer() {
  const f = useSvgFiles();
  const [o, set] = useSaved('design-svg-viewer', { view: 'both' as View, zoom: 'fit' as Zoom, scale: 100, bg: 'checks' as Backdrop });
  const more = useRef<HTMLInputElement>(null);
  const cur = f.cur;
  let size: { w: number; h: number } | null = null;
  let vb = '';
  if (cur && !cur.error) {
    const root = readSvg(cur.text).documentElement;
    size = naturalSize(root);
    const b = viewBoxOf(root);
    vb = b ? `${b.x} ${b.y} ${b.w} ${b.h}` : 'none';
  }
  const fit = o.zoom === 'fit';

  return (
    <ToolLayout
      mainLabel="SVG"
      onFiles={f.add}
      overlayText="Drop SVG files to view them"
      actions={
        cur ? (
          <>
            <button type="button" className="btn" onClick={() => more.current?.click()}>
              <Icon d="M12 5v14M5 12h14" />
              Open more
            </button>
            <button type="button" className="btn" disabled={!!cur.error} onClick={() => downloadBlob(new Blob([cur.text], { type: 'image/svg+xml' }), cur.name.endsWith('.svg') ? cur.name : `${cur.name}.svg`)}>
              <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
              Save SVG
            </button>
            <CopyBtn primary label="Copy code" text={() => cur.text} />
          </>
        ) : undefined
      }
      panel={
        cur ? (
          <>
            <Segmented label="Show" name="sv-view" value={o.view} options={[{ value: 'picture', label: 'Picture' }, { value: 'both', label: 'Both' }, { value: 'code', label: 'Code' }]} onChange={(view: View) => set({ view })} />
            <Segmented label="Zoom" name="sv-zoom" value={o.zoom} options={[{ value: 'fit', label: 'Fit' }, { value: 'set', label: 'Set size' }]} onChange={(zoom: Zoom) => set({ zoom })} />
            {!fit && <Slider label="Size" value={o.scale} min={10} max={800} step={10} onChange={(scale) => set({ scale })} format={(v) => `${v}%`} />}
            {size && (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]" data-facts>
                <dt className="text-ink2">Size</dt>
                <dd className="m-0 text-ink tabular-nums" data-size>
                  {Math.round(size.w * 100) / 100} × {Math.round(size.h * 100) / 100}
                </dd>
                <dt className="text-ink2">viewBox</dt>
                <dd className="m-0 text-ink tabular-nums">{vb}</dd>
                <dt className="text-ink2">File</dt>
                <dd className="m-0 text-ink tabular-nums" data-bytes>
                  {kb(cur.bytes)}
                </dd>
              </dl>
            )}
            {f.files.length > 1 && (
              <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Files</legend>
                {f.files.map((x, i) => (
                  <div key={x.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${i === f.sel ? 'border-accent-strong bg-accent-soft' : 'border-line'}`}>
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px]" onClick={() => f.setSel(i)} data-file={x.name} aria-pressed={i === f.sel}>
                      {x.error ? <span className="h-8 w-8 flex-none rounded bg-danger-soft" /> : <SvgImg text={x.text} className="h-8 w-8 flex-none object-contain" />}
                      <span className="min-w-0 [overflow-wrap:anywhere]">{x.name}</span>
                    </button>
                    <button type="button" className="icon-btn h-7 w-7 flex-none" aria-label={`Close ${x.name}`} onClick={() => f.remove(x.id)}>
                      ×
                    </button>
                  </div>
                ))}
              </fieldset>
            )}
            <button type="button" className="btn btn-ghost" onClick={f.clear}>
              Close {f.files.length > 1 ? 'all' : 'file'}
            </button>
          </>
        ) : undefined
      }
    >
      <input ref={more} type="file" hidden multiple accept={SVG_ACCEPT} onChange={(e) => (f.add([...(e.target.files ?? [])]), (e.target.value = ''))} />
      {!cur ? (
        <SvgStart title="Drop SVG files to view them" hint="Or paste the code. Nothing leaves your device." onFiles={f.add} onText={f.addText} />
      ) : (
        <div className={`mx-auto grid w-full max-w-[1100px] gap-3 ${o.view === 'both' ? 'lg:grid-cols-2' : ''}`}>
          {o.view !== 'code' && (
            <section className="relative flex min-h-[420px] items-center justify-center overflow-auto rounded-xl border border-line p-4" style={BACKDROP[o.bg]} data-stage>
              <div className="absolute top-2 right-2 z-10">
                <BackdropPick value={o.bg} onChange={(bg) => set({ bg })} />
              </div>
              {cur.error ? (
                <p className="m-0 max-w-sm rounded-lg bg-surface p-3 text-[13px] text-danger" role="alert">
                  {cur.error}
                </p>
              ) : (
                <SvgImg text={cur.text} alt={cur.name} className={fit ? 'h-[52vh] max-h-[560px] w-full object-contain' : 'max-w-none'} style={fit ? undefined : { width: (size!.w * o.scale) / 100, height: (size!.h * o.scale) / 100 }} />
              )}
            </section>
          )}
          {o.view !== 'picture' && (
            <section className="card flex flex-col overflow-hidden">
              <label htmlFor="sv-code" className="border-b border-line px-3.5 py-2 text-[13px] font-medium text-ink2">
                Code — edit it and the picture follows
              </label>
              <textarea id="sv-code" className="min-h-[420px] flex-1 resize-y border-0 bg-transparent p-3.5 font-mono text-[12.5px] leading-relaxed text-ink outline-none" spellCheck={false} value={cur.text} onChange={(e) => f.update(cur.id, e.target.value)} />
            </section>
          )}
        </div>
      )}
    </ToolLayout>
  );
}
