import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { PickGrid, ResetBtn, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { css, deltaE, fromOklch, simulate, simulatePixels, splitColors, textOn, toHex, VISIONS, type Rgb, type Vision } from '../../lib/design/color.ts';
import { canvasBlob } from './common.tsx';

type Mode = 'picture' | 'colours';
type View = 'all' | 'one';
const SHOW = 1400;

function sample(): ImageData {
  const w = 800;
  const h = 500;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 300; y += 4) {
      g.fillStyle = css(fromOklch([0.92 - (y / 300) * 0.6, 0.16, (x / w) * 360]));
      g.fillRect(x, y, 1, 4);
    }
  }
  const chips = ['#d62728', '#2ca02c', '#1f77b4', '#ff7f0e', '#9467bd', '#8c564b', '#e377c2', '#bcbd22'];
  chips.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(20 + i * 97, 320, 85, 85);
  });
  g.fillStyle = '#2ca02c';
  g.font = '600 34px system-ui, sans-serif';
  g.fillText('Go', 24, 470);
  g.fillStyle = '#d62728';
  g.fillText('Stop', 110, 470);
  g.fillStyle = '#1f77b4';
  g.fillText('Info', 230, 470);
  return g.getImageData(0, 0, w, h);
}

function Sim({ src, v, className, label }: { src: ImageData; v: Vision; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    c.width = src.width;
    c.height = src.height;
    const d = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
    simulatePixels(d.data, v);
    c.getContext('2d')!.putImageData(d, 0, 0);
  }, [src, v]);
  return <canvas ref={ref} className={className} aria-label={label} data-sim={v} />;
}

function Compare({ src, v }: { src: ImageData; v: Vision }) {
  const [at, setAt] = useState(50);
  return (
    <div className="flex flex-col gap-2">
      <div className="relative self-center overflow-hidden rounded-lg border border-line" style={{ maxWidth: '100%' }}>
        <Sim src={src} v="normal" className="block max-h-[440px] w-auto max-w-full" label="Original" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${at}%)` }}>
          <Sim src={src} v={v} className="block h-full w-full" label={v} />
        </div>
        <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0_/_0.35)]" style={{ left: `${at}%` }} />
      </div>
      <label className="flex items-center gap-3 text-[13px] text-ink2">
        <span className="whitespace-nowrap">Original</span>
        <input type="range" className="flex-1 accent-[var(--accent)]" min={0} max={100} value={at} onChange={(e) => setAt(e.target.valueAsNumber)} aria-label="Split" />
        <span className="whitespace-nowrap">Simulated</span>
      </label>
    </div>
  );
}

function Colours({ list }: { list: { text: string; c: Rgb }[] }) {
  // pairs that are clear to typical eyes but close for someone
  const clashes = useMemo(() => {
    const out: { v: Vision; a: Rgb; b: Rgb }[] = [];
    for (const vi of VISIONS.slice(1)) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i].c;
          const b = list[j].c;
          if (deltaE(a, b) > 0.08 && deltaE(simulate(a, vi.value), simulate(b, vi.value)) < 0.04) out.push({ v: vi.value, a, b });
        }
      }
    }
    return out;
  }, [list]);
  return (
    <>
      <section className="card overflow-auto" data-rows-sim>
        <table className="w-full border-collapse text-[13px]">
          <tbody>
            {VISIONS.map((vi) => (
              <tr key={vi.value} className="border-b border-line last:border-b-0" data-vision={vi.value}>
                <th scope="row" className="w-56 px-3 py-2 text-left align-middle font-normal whitespace-nowrap">
                  <span className="block font-medium text-ink">{vi.label}</span>
                  <span className="block text-[12px] text-muted">{vi.about}</span>
                </th>
                <td className="px-2 py-2">
                  <div className="flex gap-1.5">
                    {list.map((x, i) => {
                      const sc = simulate(x.c, vi.value);
                      return (
                        <span key={i} className="flex h-11 min-w-[64px] flex-1 items-end rounded-md px-1.5 pb-1 font-mono text-[10.5px]" style={{ background: css(sc), color: textOn(sc) }} data-chip={toHex(sc)}>
                          {toHex(sc)}
                        </span>
                      );
                    })}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card p-3.5" data-clashes>
        <h2 className="m-0 mb-2 text-[13px] font-semibold">{clashes.length ? 'Colours that look alike' : 'No colours look alike'}</h2>
        {clashes.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
            {clashes.map((x, i) => (
              <li key={i} className="flex items-center gap-2" data-clash={x.v}>
                <span className="h-4 w-6 rounded border border-line" style={{ background: css(x.a) }} />
                <span className="font-mono">{toHex(x.a)}</span>
                <span className="text-muted">and</span>
                <span className="h-4 w-6 rounded border border-line" style={{ background: css(x.b) }} />
                <span className="font-mono">{toHex(x.b)}</span>
                <span className="text-ink2">{`with ${VISIONS.find((v) => v.value === x.v)!.label.toLowerCase()}`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function ColorBlindnessSimulator() {
  const [s, set, reset] = useSaved('design-cvd', { mode: 'picture' as Mode, view: 'all' as View, vision: 'deuteranopia' as Vision, colours: '#d62728, #2ca02c, #1f77b4, #ff7f0e, #9467bd' });
  const [img, setImg] = useState<{ show: ImageData; file?: File; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { colors, bad } = useMemo(() => splitColors(s.colours), [s.colours]);

  const open = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'));
    if (!f) return;
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, SHOW / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    setImg({ show: c.getContext('2d')!.getImageData(0, 0, c.width, c.height), file: f, name: f.name.replace(/\.[^.]+$/, '') });
    set({ mode: 'picture' });
  };
  const save = async () => {
    if (!img) return;
    let data: ImageData = img.show;
    if (img.file) {
      // full size for the saved file
      const bmp = await createImageBitmap(img.file);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext('2d')!.drawImage(bmp, 0, 0);
      data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    } else data = new ImageData(new Uint8ClampedArray(img.show.data), img.show.width, img.show.height);
    simulatePixels(data.data, s.vision);
    const c = document.createElement('canvas');
    c.width = data.width;
    c.height = data.height;
    c.getContext('2d')!.putImageData(data, 0, 0);
    downloadBlob(await canvasBlob(c), `${img.name}-${s.vision}.png`);
  };

  return (
    <ToolLayout
      mainLabel="Colour vision"
      onFiles={open}
      overlayText="Drop a picture to see it as others do"
      actions={
        <>
          <ResetBtn
            onClick={() => {
              reset();
              setImg(null);
            }}
          />
          {s.mode === 'picture' && img && (
            <button type="button" className="btn btn-primary" onClick={save}>
              <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
              Save PNG
            </button>
          )}
        </>
      }
      panel={
        <>
          <Segmented label="Check" name="cb-mode" value={s.mode} options={[{ value: 'picture', label: 'A picture' }, { value: 'colours', label: 'Colours' }]} onChange={(mode) => set({ mode })} />
          {s.mode === 'picture' && <Segmented label="Show" name="cb-view" value={s.view} options={[{ value: 'all', label: 'All types' }, { value: 'one', label: 'One type' }]} onChange={(view) => set({ view })} />}
          {s.mode === 'picture' && (s.view === 'one' || img) && <PickGrid label={s.view === 'one' ? 'Colour vision' : 'Saved as'} value={s.vision} options={VISIONS.slice(1).map((v) => ({ value: v.value, label: v.label }))} onChange={(vision) => set({ vision })} />}
        </>
      }
    >
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => open([...(e.target.files ?? [])])} />
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
        {s.mode === 'picture' ? (
          <>
            <section className="card flex flex-wrap items-center gap-2 p-3" data-source>
              <span className="text-[14px] text-ink2">{img ? (img.file ? img.file.name : 'Sample picture') : 'Drop a picture here, or'}</span>
              <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
                {img ? 'Use another picture' : 'Open a picture'}
              </button>
              {!img?.file && !img && (
                <button type="button" className="btn btn-ghost" onClick={() => setImg({ show: sample(), name: 'sample' })}>
                  Use a sample
                </button>
              )}
            </section>
            {img &&
              (s.view === 'all' ? (
                <div className="grid gap-3 sm:grid-cols-2" data-grid>
                  {VISIONS.map((vi) => (
                    <figure key={vi.value} className="card m-0 flex flex-col gap-1.5 p-2">
                      <Sim src={img.show} v={vi.value} className="block h-auto w-full rounded-md" label={vi.label} />
                      <figcaption className="flex items-baseline gap-2 px-1 text-[13px]">
                        <span className="font-medium text-ink">{vi.label}</span>
                        <span className="text-muted">{vi.about}</span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <Compare src={img.show} v={s.vision} />
              ))}
          </>
        ) : (
          <>
            <TextIn label="Colours" value={s.colours} onChange={(colours) => set({ colours })} area rows={2} mono error={bad.length ? `Not colours: ${bad.slice(0, 3).join(', ')}` : undefined} />
            {colors.length > 0 && <Colours list={colors.slice(0, 12)} />}
          </>
        )}
      </div>
    </ToolLayout>
  );
}
