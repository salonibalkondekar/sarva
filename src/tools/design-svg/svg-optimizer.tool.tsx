import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { zipFiles } from '../../lib/zip.ts';
import { byteLength, kb, naturalSize, pixelDiff, rasterize, readSvg } from '../../lib/design/svg.ts';
import { OPT_START, optimizeSvg, type OptimizeOpts } from '../../lib/design/optimize.ts';
import { BACKDROP, BackdropPick, SVG_ACCEPT, SvgImg, SvgStart, useSvgFiles, type Backdrop } from './common.tsx';

interface Result {
  key: string;
  out?: string;
  error?: string;
  /** 'same' | 'close' | 'changed' once compared */
  look?: 'same' | 'close' | 'changed' | 'unknown';
  diff?: number;
}

/** Draw both versions small and compare them pixel by pixel. */
async function compare(a: string, b: string): Promise<{ look: Result['look']; diff: number }> {
  try {
    const n = naturalSize(readSvg(a).documentElement);
    const k = Math.min(1, 480 / Math.max(n.w, n.h));
    const w = Math.max(1, Math.round(n.w * k));
    const h = Math.max(1, Math.round(n.h * k));
    const [ca, cb] = await Promise.all([rasterize(a, w, h), rasterize(b, w, h)]);
    const d = pixelDiff(ca, cb);
    return { look: d.changed === 0 && d.max <= 8 ? 'same' : d.changed < 0.002 ? 'close' : 'changed', diff: d.changed };
  } catch {
    return { look: 'unknown', diff: 0 };
  }
}

const LOOK: Record<NonNullable<Result['look']>, [string, string]> = {
  same: ['Looks the same', 'text-accent-strong'],
  close: ['Tiny edge changes', 'text-ink2'],
  changed: ['Looks different', 'text-danger'],
  unknown: ['Couldn’t compare', 'text-muted'],
};

export default function SvgOptimizer() {
  const f = useSvgFiles();
  const [o, set, reset] = useSaved('design-svg-opt', { ...OPT_START, bg: 'checks' as Backdrop, show: 'after' as 'before' | 'after' });
  const opts: OptimizeOpts = o;
  const key = JSON.stringify({ ...opts, bg: undefined, show: undefined });
  const [res, setRes] = useState<Record<number, Result>>({});
  const more = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      for (const file of f.files) {
        if (file.error) continue;
        const k = `${key}|${file.text.length}|${file.id}`;
        if (res[file.id]?.key === k) continue;
        try {
          const out = await optimizeSvg(file.text, opts);
          if (!live) return;
          setRes((r) => ({ ...r, [file.id]: { key: k, out } }));
          const c = await compare(file.text, out);
          if (!live) return;
          setRes((r) => (r[file.id]?.key === k ? { ...r, [file.id]: { ...r[file.id], ...c } } : r));
        } catch (e) {
          if (!live) return;
          setRes((r) => ({ ...r, [file.id]: { key: k, error: e instanceof Error ? e.message : 'This file couldn’t be optimised.' } }));
        }
      }
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.files, key]);

  const cur = f.cur;
  const r = cur ? res[cur.id] : undefined;
  const done = f.files.filter((x) => res[x.id]?.out);
  const before = done.reduce((s, x) => s + x.bytes, 0);
  const after = done.reduce((s, x) => s + byteLength(res[x.id].out!), 0);
  const pct = (a: number, b: number) => (a ? Math.round((1 - b / a) * 1000) / 10 : 0);
  const name = (n: string) => n.replace(/\.svg$/i, '') + '.min.svg';
  const saveAll = async () => {
    if (done.length === 1) return downloadBlob(new Blob([res[done[0].id].out!], { type: 'image/svg+xml' }), name(done[0].name));
    downloadBlob(await zipFiles(done.map((x) => ({ name: name(x.name), blob: new Blob([res[x.id].out!], { type: 'image/svg+xml' }) }))), 'optimised-svgs.zip');
  };

  return (
    <ToolLayout
      mainLabel="SVG"
      onFiles={f.add}
      overlayText="Drop SVG files to optimise them"
      actions={
        cur ? (
          <>
            <button type="button" className="btn" onClick={() => more.current?.click()}>
              <Icon d="M12 5v14M5 12h14" />
              Add files
            </button>
            <button type="button" className="btn" disabled={!done.length} onClick={saveAll}>
              <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
              {done.length > 1 ? 'Save all (ZIP)' : 'Save SVG'}
            </button>
            <CopyBtn primary label="Copy code" text={() => r?.out ?? ''} />
          </>
        ) : undefined
      }
      panel={
        <>
          <Slider label="Decimal places" value={o.precision} min={0} max={6} onChange={(precision) => set({ precision })} />
          <Check label="Keep the viewBox" hint="Needed to resize the SVG with CSS" checked={o.keepViewBox} onChange={(keepViewBox) => set({ keepViewBox })} />
          <Check label="Remove width and height" checked={o.removeSize} onChange={(removeSize) => set({ removeSize })} />
          <Check label="Keep IDs" hint="Turn on if CSS or scripts use them" checked={o.keepIds} onChange={(keepIds) => set({ keepIds })} />
          <Check label="Keep title and description" hint="Screen readers read them" checked={o.keepTitle} onChange={(keepTitle) => set({ keepTitle })} />
          <Check label="Keep drawing-app data" checked={o.keepEditorData} onChange={(keepEditorData) => set({ keepEditorData })} />
          <Check label="Join paths together" checked={o.mergePaths} onChange={(mergePaths) => set({ mergePaths })} />
          <Check label="Turn shapes into paths" checked={o.shapesToPaths} onChange={(shapesToPaths) => set({ shapesToPaths })} />
          <Check label="Remove scripts and event handlers" checked={o.removeScripts} onChange={(removeScripts) => set({ removeScripts })} />
          <Check label="Readable layout" hint="Line breaks and indents" checked={o.pretty} onChange={(pretty) => set({ pretty })} />
          <button type="button" className="btn btn-ghost" onClick={reset}>
            Reset options
          </button>
        </>
      }
    >
      <input ref={more} type="file" hidden multiple accept={SVG_ACCEPT} onChange={(e) => (f.add([...(e.target.files ?? [])]), (e.target.value = ''))} />
      {!cur ? (
        <SvgStart title="Drop SVG files to make them smaller" hint="Many at once is fine. Nothing leaves your device." onFiles={f.add} onText={f.addText} />
      ) : (
        <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
          <section className="card overflow-hidden" data-results>
            <table className="w-full border-collapse text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-ink2">
                  <th className="px-3.5 py-2 font-medium">File</th>
                  <th className="px-3 py-2 text-right font-medium">Before</th>
                  <th className="px-3 py-2 text-right font-medium">After</th>
                  <th className="px-3 py-2 text-right font-medium">Saved</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Check</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {f.files.map((x, i) => {
                  const rr = res[x.id];
                  const a = rr?.out ? byteLength(rr.out) : 0;
                  return (
                    <tr key={x.id} className={`border-b border-line last:border-0 ${i === f.sel ? 'bg-accent-soft/50' : ''}`} data-row={x.name}>
                      <td className="px-3.5 py-2">
                        <button type="button" className="text-left [overflow-wrap:anywhere] text-ink hover:underline" onClick={() => f.setSel(i)}>
                          {x.name}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">{kb(x.bytes)}</td>
                      {x.error || rr?.error ? (
                        <td colSpan={3} className="px-3 py-2 text-danger" role="alert">
                          {x.error ?? rr?.error}
                        </td>
                      ) : (
                        <>
                          <td className="px-3 py-2 text-right whitespace-nowrap" data-after>
                            {rr?.out ? kb(a) : '…'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium whitespace-nowrap text-accent-strong" data-saved>
                            {rr?.out ? `${pct(x.bytes, a)}%` : ''}
                          </td>
                          <td className={`hidden px-3 py-2 whitespace-nowrap sm:table-cell ${rr?.look ? LOOK[rr.look][1] : 'text-muted'}`} data-look={rr?.look ?? ''}>
                            {rr?.look ? LOOK[rr.look][0] : rr?.out ? 'Comparing…' : ''}
                          </td>
                        </>
                      )}
                      <td className="px-1 py-1">
                        <button type="button" className="icon-btn h-7 w-7" aria-label={`Remove ${x.name}`} onClick={() => f.remove(x.id)}>
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {done.length > 1 && (
                <tfoot>
                  <tr className="border-t border-line-strong font-medium">
                    <td className="px-3.5 py-2">All {done.length} files</td>
                    <td className="px-3 py-2 text-right">{kb(before)}</td>
                    <td className="px-3 py-2 text-right">{kb(after)}</td>
                    <td className="px-3 py-2 text-right text-accent-strong" data-total>
                      {pct(before, after)}%
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </section>
          {r?.out && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['before', 'after'] as const).map((side) => (
                  <section key={side} className="relative flex h-[300px] flex-col overflow-hidden rounded-xl border border-line" style={BACKDROP[o.bg]} data-side={side}>
                    <span className="absolute top-2 left-2 z-10 rounded-md bg-white/85 px-2 py-0.5 text-[12px] font-medium text-zinc-800 shadow-sm">
                      {side === 'before' ? `Before · ${kb(cur.bytes)}` : `After · ${kb(byteLength(r.out!))}`}
                    </span>
                    {side === 'after' && (
                      <div className="absolute top-2 right-2 z-10">
                        <BackdropPick value={o.bg} onChange={(bg) => set({ bg })} />
                      </div>
                    )}
                    <SvgImg text={side === 'before' ? cur.text : r.out!} className="h-full w-full object-contain p-8" alt={side} />
                  </section>
                ))}
              </div>
              <section className="card overflow-hidden" data-code>
                <div className="flex items-center border-b border-line px-3 py-1.5">
                  <div className="w-[208px]">
                    <Segmented label="Code" hideLabel name="so-show" value={o.show} options={[{ value: 'before', label: 'Before' }, { value: 'after', label: 'After' }]} onChange={(show) => set({ show })} />
                  </div>
                </div>
                <pre className="m-0 max-h-[320px] overflow-auto p-3.5 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all text-ink" data-out>
                  {o.show === 'after' ? r.out : cur.text}
                </pre>
              </section>
            </>
          )}
        </div>
      )}
    </ToolLayout>
  );
}
