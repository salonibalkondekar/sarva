import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { NumInput, useSaved } from '../../ui/calc/kit.tsx';
import { Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { zipFiles } from '../../lib/zip.ts';
import { kb, naturalSize, rasterize, readSvg } from '../../lib/design/svg.ts';
import { ColorIn } from '../design-color/common.tsx';
import { BACKDROP, BackdropPick, SVG_ACCEPT, SvgStart, useSvgFiles, type Backdrop, type SvgFile } from './common.tsx';

type Fmt = 'png' | 'webp' | 'jpeg';
type Mode = 'scale' | 'width' | 'height' | 'icons';
type Bg = 'clear' | 'colour';
const ICONS = [16, 32, 48, 64, 128, 180, 192, 256, 512];
const MAX = 16384;
const START = { fmt: 'png' as Fmt, mode: 'scale' as Mode, scale: 2, width: 1024, height: 1024, bg: 'clear' as Bg, color: '#ffffff', quality: 90, backdrop: 'checks' as Backdrop };
type Opts = typeof START;

/** The sizes each file is saved at. */
function sizesFor(file: SvgFile, o: Opts): { w: number; h: number }[] {
  const n = naturalSize(readSvg(file.text).documentElement);
  const r = n.h / n.w;
  if (o.mode === 'icons') return ICONS.map((s) => (r >= 1 ? { w: Math.max(1, Math.round(s / r)), h: s } : { w: s, h: Math.max(1, Math.round(s * r)) }));
  if (o.mode === 'width') return [{ w: Math.round(o.width), h: Math.max(1, Math.round(o.width * r)) }];
  if (o.mode === 'height') return [{ w: Math.max(1, Math.round(o.height / r)), h: Math.round(o.height) }];
  return [{ w: Math.max(1, Math.round(n.w * o.scale)), h: Math.max(1, Math.round(n.h * o.scale)) }];
}

const ext = (f: Fmt) => (f === 'jpeg' ? 'jpg' : f);
const LABEL: Record<Fmt, string> = { png: 'PNG', webp: 'WebP', jpeg: 'JPG' };
async function render(file: SvgFile, s: { w: number; h: number }, o: Opts): Promise<Blob> {
  if (s.w > MAX || s.h > MAX || s.w * s.h > 268e6) throw new Error(`${s.w} × ${s.h} is bigger than browsers can draw.`);
  const bg = o.fmt === 'jpeg' ? (o.bg === 'colour' ? o.color : '#ffffff') : o.bg === 'colour' ? o.color : undefined;
  const c = await rasterize(file.text, s.w, s.h, bg);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('The picture couldn’t be saved.'))), `image/${o.fmt}`, o.quality / 100));
}

export default function SvgToPng() {
  const f = useSvgFiles();
  const [o, set, reset] = useSaved('design-svg-png', START);
  const [preview, setPreview] = useState<{ url: string; bytes: number; key: string } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const more = useRef<HTMLInputElement>(null);
  const cur = f.cur;
  const ok = f.files.filter((x) => !x.error);
  const sizeOk = o.mode === 'scale' ? o.scale > 0 : o.mode === 'width' ? o.width >= 1 : o.mode === 'height' ? o.height >= 1 : true;
  const curSizes = cur && !cur.error && sizeOk ? sizesFor(cur, o) : [];
  const shown = curSizes[curSizes.length - 1];

  // draw the picked file the way it will be saved
  useEffect(() => {
    if (!cur || cur.error || !shown) return setPreview(null);
    let live = true;
    const t = setTimeout(async () => {
      try {
        const b = await render(cur, shown.w * shown.h > 4e6 ? { w: Math.round(shown.w / Math.sqrt((shown.w * shown.h) / 4e6)), h: Math.round(shown.h / Math.sqrt((shown.w * shown.h) / 4e6)) } : shown, o);
        if (!live) return;
        setErr('');
        setPreview((p) => {
          if (p) URL.revokeObjectURL(p.url);
          return { url: URL.createObjectURL(b), bytes: b.size, key: `${shown.w}x${shown.h}` };
        });
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : 'This SVG couldn’t be drawn.');
      }
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id, cur?.text, JSON.stringify(o), shown?.w, shown?.h]);

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const out: { name: string; blob: Blob }[] = [];
      for (const file of ok) {
        const base = file.name.replace(/\.svg$/i, '');
        const sizes = sizesFor(file, o);
        for (const s of sizes) out.push({ name: o.mode === 'icons' ? `${base}-${s.w}x${s.h}.${ext(o.fmt)}` : `${base}.${ext(o.fmt)}`, blob: await render(file, s, o) });
      }
      if (out.length === 1) downloadBlob(out[0].blob, out[0].name);
      else downloadBlob(await zipFiles(out), o.mode === 'icons' && ok.length === 1 ? `${ok[0].name.replace(/\.svg$/i, '')}-icons.zip` : `svg-${ext(o.fmt)}.zip`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Saving failed.');
    } finally {
      setBusy(false);
    }
  };
  const count = ok.length * (o.mode === 'icons' ? ICONS.length : 1);

  return (
    <ToolLayout
      mainLabel="SVG"
      onFiles={f.add}
      overlayText="Drop SVG files to turn them into pictures"
      actions={
        cur ? (
          <>
            <button type="button" className="btn" onClick={() => more.current?.click()}>
              <Icon d="M12 5v14M5 12h14" />
              Add files
            </button>
            <button type="button" className="btn btn-primary" disabled={!count || busy || !sizeOk} onClick={save}>
              <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
              {busy ? 'Saving…' : count > 1 ? `Save ${count} (ZIP)` : `Save ${LABEL[o.fmt]}`}
            </button>
          </>
        ) : undefined
      }
      panel={
        <>
          <Segmented label="Format" name="sp-fmt" value={o.fmt} options={[{ value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }, { value: 'jpeg', label: 'JPG' }]} onChange={(fmt: Fmt) => set({ fmt })} />
          <Segmented label="Size" name="sp-mode" columns={2} value={o.mode} options={[{ value: 'scale', label: 'Times bigger' }, { value: 'width', label: 'Width' }, { value: 'height', label: 'Height' }, { value: 'icons', label: 'Icon set' }]} onChange={(mode: Mode) => set({ mode })} />
          {o.mode === 'scale' && <Segmented label="Times" name="sp-scale" value={o.scale} options={[0.5, 1, 2, 3, 4, 8].map((v) => ({ value: v, label: `${v}×` }))} onChange={(scale) => set({ scale })} />}
          {o.mode === 'width' && <NumInput label="Width" value={o.width} onChange={(width) => set({ width })} unit="px" min={1} max={MAX} integer />}
          {o.mode === 'height' && <NumInput label="Height" value={o.height} onChange={(height) => set({ height })} unit="px" min={1} max={MAX} integer />}
          {o.mode === 'icons' && <p className="m-0 text-[13px] text-ink2">{ICONS.join(', ')} px</p>}
          <Segmented label="Background" name="sp-bg" value={o.bg} options={[{ value: 'clear', label: o.fmt === 'jpeg' ? 'White' : 'See-through' }, { value: 'colour', label: 'A colour' }]} onChange={(bg: Bg) => set({ bg })} />
          {o.bg === 'colour' && <ColorIn compact label="Background colour" value={o.color} onChange={(color) => set({ color })} />}
          {o.fmt !== 'png' && <Slider label="Quality" value={o.quality} min={30} max={100} onChange={(quality) => set({ quality })} format={(v) => `${v}%`} />}
          <button type="button" className="btn btn-ghost" onClick={reset}>
            Reset options
          </button>
        </>
      }
    >
      <input ref={more} type="file" hidden multiple accept={SVG_ACCEPT} onChange={(e) => (f.add([...(e.target.files ?? [])]), (e.target.value = ''))} />
      {!cur ? (
        <SvgStart title="Drop SVG files to turn them into PNG" hint="Or WebP or JPG, at any size. Nothing leaves your device." onFiles={f.add} onText={f.addText} />
      ) : (
        <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
          <section className="relative flex h-[400px] items-center justify-center overflow-hidden rounded-xl border border-line p-6" style={BACKDROP[o.backdrop]} data-stage>
            <div className="absolute top-2 right-2 z-10">
              <BackdropPick value={o.backdrop} onChange={(backdrop) => set({ backdrop })} />
            </div>
            {cur.error ? (
              <p className="m-0 rounded-lg bg-surface p-3 text-[13px] text-danger" role="alert">
                {cur.error}
              </p>
            ) : (
              preview && <img src={preview.url} alt={`${cur.name} as ${LABEL[o.fmt]}`} className="max-h-full max-w-full object-contain" style={{ imageRendering: shown && shown.w < 64 ? 'pixelated' : undefined }} data-result />
            )}
            {shown && !cur.error && (
              <span className="absolute bottom-2 left-2 rounded-md bg-white/85 px-2 py-0.5 text-[12px] font-medium text-zinc-800 tabular-nums shadow-sm" data-dims>
                {shown.w} × {shown.h} px{preview && preview.key === `${shown.w}x${shown.h}` ? ` · about ${kb(preview.bytes)}` : ''}
              </span>
            )}
          </section>
          {err && (
            <p className="m-0 text-[13px] text-danger" role="alert">
              {err}
            </p>
          )}
          <section className="card overflow-hidden" data-files>
            {f.files.map((x, i) => {
              const s = !x.error && sizeOk ? sizesFor(x, o) : [];
              return (
                <div key={x.id} className={`flex items-center gap-3 border-b border-line px-3.5 py-2 text-[13px] last:border-0 ${i === f.sel ? 'bg-accent-soft/50' : ''}`} data-row={x.name}>
                  <button type="button" className="min-w-0 flex-1 text-left [overflow-wrap:anywhere] text-ink hover:underline" onClick={() => f.setSel(i)}>
                    {x.name}
                  </button>
                  <span className={`whitespace-nowrap tabular-nums ${x.error ? 'text-danger' : 'text-ink2'}`}>{x.error ? 'Can’t be read' : s.length > 1 ? `${s.length} sizes` : s[0] ? `${s[0].w} × ${s[0].h}` : ''}</span>
                  <button type="button" className="icon-btn h-7 w-7 flex-none" aria-label={`Remove ${x.name}`} onClick={() => f.remove(x.id)}>
                    ×
                  </button>
                </div>
              );
            })}
          </section>
        </div>
      )}
    </ToolLayout>
  );
}
