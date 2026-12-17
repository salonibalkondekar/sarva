import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Icon, Slider } from '../../ui/fields.tsx';
import { PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { downloadBlob } from '../../lib/download.ts';
import { preset } from '../../lib/social/presets.ts';
import { PresetList } from './common.tsx';
import { imageToDataUrl } from '../biz-docs/parts.tsx';

type Layout = 'center' | 'left' | 'quote' | 'split';
type Bg = 'solid' | 'gradient' | 'photo';
type Font = 'modern' | 'clean' | 'serif' | 'mono';

export interface Design {
  size: string;
  layout: Layout;
  bg: Bg;
  c1: string;
  c2: string;
  angle: number;
  dim: number;
  ink: string;
  autoInk: boolean;
  accent: string;
  font: Font;
  title: string;
  sub: string;
  foot: string;
  scale: number;
  align: 'left' | 'center';
  border: boolean;
}

const FONTS: Record<Font, string> = {
  modern: '"Space Grotesk Variable", "Inter Variable", system-ui, sans-serif',
  clean: '"Inter Variable", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};

const THEMES: { name: string; d: Partial<Design> }[] = [
  { name: 'Teal', d: { bg: 'gradient', c1: '#0f766e', c2: '#134e4a', accent: '#5eead4', autoInk: true } },
  { name: 'Sunset', d: { bg: 'gradient', c1: '#f97316', c2: '#be185d', accent: '#fde68a', autoInk: true } },
  { name: 'Night', d: { bg: 'gradient', c1: '#1e1b4b', c2: '#0f172a', accent: '#a78bfa', autoInk: true } },
  { name: 'Paper', d: { bg: 'solid', c1: '#faf7f0', c2: '#faf7f0', accent: '#b45309', autoInk: true } },
  { name: 'Lemon', d: { bg: 'solid', c1: '#fde047', c2: '#fde047', accent: '#111827', autoInk: true } },
  { name: 'Ocean', d: { bg: 'gradient', c1: '#0ea5e9', c2: '#1d4ed8', accent: '#e0f2fe', autoInk: true } },
];

const lum = (hex: string) => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Wraps words to a width; a word too long for the line is cut. */
function wrapText(g: Ctx2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width <= width || !line) line = t;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** The biggest size (up to max) at which the text fits the box. */
function fit(g: Ctx2D, text: string, weight: number, family: string, width: number, height: number, max: number, lh: number): { size: number; lines: string[] } {
  let size = max;
  for (let i = 0; i < 60; i++) {
    g.font = `${weight} ${size}px ${family}`;
    const lines = wrapText(g, text, width);
    const widest = Math.max(0, ...lines.map((l) => g.measureText(l).width));
    if ((lines.length * size * lh <= height && widest <= width * 1.001) || size < 10) return { size, lines };
    size *= 0.93;
  }
  g.font = `${weight} ${size}px ${family}`;
  return { size, lines: wrapText(g, text, width) };
}

export function drawDesign(g: Ctx2D, d: Design, W: number, H: number, photo: ImageBitmap | null, logo: ImageBitmap | null) {
  const u = Math.min(W, H) / 100;
  const fam = FONTS[d.font];
  const split = d.layout === 'split' && photo;
  const textX0 = split ? W * 0.5 : 0;
  const tw = split ? W * 0.5 : W;

  // Background.
  const bgColour = d.bg === 'photo' && photo ? '#000000' : d.c1;
  if (d.bg === 'gradient' || (d.bg === 'photo' && !photo)) {
    const a = ((d.angle ?? 135) * Math.PI) / 180;
    const r = Math.hypot(W, H) / 2;
    const gr = g.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    gr.addColorStop(0, d.c1);
    gr.addColorStop(1, d.c2);
    g.fillStyle = gr;
  } else g.fillStyle = d.c1;
  g.fillRect(0, 0, W, H);
  if (photo && (d.bg === 'photo' || split)) {
    const [bx, bw] = split ? [0, W * 0.5] : [0, W];
    const k = Math.max(bw / photo.width, H / photo.height);
    g.save();
    g.beginPath();
    g.rect(bx, 0, bw, H);
    g.clip();
    g.drawImage(photo, bx + (bw - photo.width * k) / 2, (H - photo.height * k) / 2, photo.width * k, photo.height * k);
    if (!split && d.dim > 0) {
      g.fillStyle = `rgba(0,0,0,${d.dim / 100})`;
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  }
  const dark = d.bg === 'photo' && photo && !split ? true : d.bg === 'gradient' ? (lum(d.c1) + lum(d.c2)) / 2 < 0.4 : lum(d.c1) < 0.4;
  const ink = d.autoInk ? (dark ? '#ffffff' : '#111827') : d.ink;
  const soft = d.autoInk ? (dark ? 'rgba(255,255,255,0.78)' : 'rgba(17,24,39,0.7)') : d.ink;

  if (d.border) {
    g.strokeStyle = d.accent;
    g.lineWidth = u * 1.2;
    g.strokeRect(u * 3, u * 3, W - u * 6, H - u * 6);
  }

  const pad = u * 9;
  const x0 = textX0 + pad;
  const w = tw - pad * 2;
  const center = d.layout === 'center' || (d.layout !== 'left' && d.align === 'center');
  g.textAlign = center ? 'center' : 'left';
  g.textBaseline = 'alphabetic';
  const tx = center ? textX0 + tw / 2 : x0;

  // Footer first, so the title knows how much room it has.
  const footH = d.foot.trim() ? u * 4.2 : 0;
  const logoH = logo ? u * 9 : 0;
  const bottom = H - pad - Math.max(footH, logoH);
  let top = pad;
  if (d.layout === 'quote') {
    g.fillStyle = d.accent;
    g.font = `700 ${u * 26}px Georgia, serif`;
    g.fillText('“', center ? tx : x0 - u, pad + u * 17);
    top = pad + u * 16;
  }
  const subFit = d.sub.trim() ? fit(g, d.sub.trim(), 400, fam, w, (bottom - top) * 0.3, u * 4.6 * d.scale, 1.35) : { size: 0, lines: [] as string[] };
  const subH = subFit.lines.length * subFit.size * 1.35;
  const gap = d.sub.trim() ? u * 3.5 : 0;
  const accentH = d.layout === 'left' ? u * 4 : 0;
  const titleBox = bottom - top - subH - gap - accentH - u * 2;
  const tf = fit(g, d.title.trim() || ' ', 700, d.layout === 'quote' && d.font !== 'mono' ? FONTS.serif : fam, w, titleBox, u * 11 * d.scale, 1.12);
  const titleH = tf.lines.length * tf.size * 1.12;
  const block = accentH + titleH + gap + subH;
  let y = d.layout === 'left' ? bottom - block - u * 2 : top + (bottom - top - block) / 2;
  if (d.layout === 'left') {
    g.fillStyle = d.accent;
    g.fillRect(x0, y, u * 12, u * 1.3);
    y += accentH;
  }
  g.fillStyle = ink;
  g.font = `700 ${tf.size}px ${d.layout === 'quote' && d.font !== 'mono' ? FONTS.serif : fam}`;
  tf.lines.forEach((l, i) => g.fillText(l, tx, y + tf.size * (0.92 + i * 1.12)));
  y += titleH + gap;
  if (subFit.lines.length) {
    g.fillStyle = soft;
    g.font = `400 ${subFit.size}px ${fam}`;
    subFit.lines.forEach((l, i) => g.fillText(l, tx, y + subFit.size * (0.95 + i * 1.35)));
  }

  // Footer: logo and handle, side by side.
  const fy = H - pad;
  g.font = `600 ${u * 3.4}px ${fam}`;
  const footText = d.foot.trim();
  const textW = footText ? g.measureText(footText).width : 0;
  let lw = 0;
  let lh = 0;
  if (logo) {
    lh = logoH;
    lw = (logo.width * lh) / logo.height;
    if (lw > w * 0.4) {
      lw = w * 0.4;
      lh = (logo.height * lw) / logo.width;
    }
  }
  const gapF = logo && footText ? u * 2.5 : 0;
  const rowW = lw + gapF + textW;
  let fx = center ? textX0 + tw / 2 - rowW / 2 : x0;
  if (logo) {
    g.drawImage(logo, fx, fy - lh, lw, lh);
    fx += lw + gapF;
  }
  if (footText) {
    g.fillStyle = soft;
    g.textAlign = 'left';
    g.fillText(footText, fx, logo ? fy - lh / 2 + u * 1.2 : fy);
  }
  void bgColour;
}

async function loadFonts(d: Design) {
  try {
    await Promise.all([document.fonts.load(`700 40px ${FONTS[d.font]}`), document.fonts.load(`400 40px ${FONTS[d.font]}`), document.fonts.load(`600 40px ${FONTS[d.font]}`)]);
  } catch {
    /* system fallbacks */
  }
}

export default function SocialImageMaker({ slug = 'social-image-maker' }: { slug?: string }) {
  const og = slug === 'og-image-maker';
  const [d, set, reset] = useSaved<Design>(og ? 'og-maker' : 'social-maker', {
    size: og ? 'og' : 'ig-square',
    layout: og ? 'left' : 'center',
    bg: 'gradient',
    c1: '#0f766e',
    c2: '#134e4a',
    angle: 135,
    dim: 45,
    ink: '#ffffff',
    autoInk: true,
    accent: '#5eead4',
    font: 'modern',
    title: og ? 'How we cut our build time in half' : 'Big news: we’re open on Sundays',
    sub: og ? 'Five small changes that made our pipeline twice as fast.' : 'From 15 December, 10 am to 4 pm',
    foot: og ? 'example.com/blog' : '@yourhandle',
    scale: 1,
    align: 'center',
    border: false,
  });
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [logo, setLogo] = useState<ImageBitmap | null>(null);
  const [fmt, setFmt] = useState<'png' | 'jpg'>(og ? 'png' : 'jpg');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const view = useRef<HTMLCanvasElement>(null);
  const p = preset(d.size);
  const deps = useMemo(() => JSON.stringify(d), [d]);

  useEffect(() => {
    let live = true;
    (async () => {
      await loadFonts(d);
      if (!live || !view.current) return;
      const k = Math.min(1, 900 / Math.max(p.w, p.h));
      const c = view.current;
      c.width = Math.round(p.w * k);
      c.height = Math.round(p.h * k);
      drawDesign(c.getContext('2d')!, d, c.width, c.height, photo, logo);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, photo, logo]);

  const pickImage = (onDone: (b: ImageBitmap | null) => void) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      onDone(await createImageBitmap(f));
    } catch {
      try {
        const url = await imageToDataUrl(f, 2400);
        onDone(await createImageBitmap(await (await fetch(url)).blob()));
      } catch {
        setNote('That picture couldn’t be opened.');
      }
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await loadFonts(d);
      const c = new OffscreenCanvas(p.w, p.h);
      drawDesign(c.getContext('2d')!, d, p.w, p.h, photo, logo);
      const blob = await encodeCanvas(c, fmt, { quality: 90 });
      const name = (d.title.trim() || 'social image').slice(0, 40).replace(/[\\/:*?"<>|]+/g, '').trim();
      downloadBlob(blob, `${name} ${p.w}x${p.h}.${fmt}`);
      setNote(`Saved ${fmt.toUpperCase()} · ${p.w}×${p.h} · ${(blob.size / 1024).toFixed(0)} KB`);
    } finally {
      setBusy(false);
    }
  };

  const fileBtn = (label: string, has: boolean, onPick: (e: React.ChangeEvent<HTMLInputElement>) => void, onClear: () => void) => (
    <div className="flex items-center gap-2">
      <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink">
        <Icon d="M12 5v14M5 12h14" size={14} />
        {has ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
        <input type="file" accept="image/*" className="sr-only" aria-label={label} onChange={onPick} />
      </label>
      {has && (
        <button type="button" className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-danger" onClick={onClear}>
          Remove
        </button>
      )}
    </div>
  );

  return (
    <ToolLayout
      mainLabel="Design"
      wide
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => (reset(), setPhoto(null), setLogo(null))}>
            Reset
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            {busy ? 'Working…' : `Save ${fmt.toUpperCase()}`}
          </button>
        </>
      }
      panelTitle="Look"
      panel={
        <>
          {!og && <PresetList value={d.size} onChange={(size) => set({ size })} />}
          <Segmented label="Layout" name="sm-layout" value={d.layout} onChange={(layout) => set({ layout })} options={[{ value: 'center', label: 'Centre' }, { value: 'left', label: 'Left' }, { value: 'quote', label: 'Quote' }, { value: 'split', label: 'Split' }]} />
          <div className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Theme
            <div className="flex flex-wrap gap-1.5" data-themes>
              {THEMES.map((t) => (
                <button key={t.name} type="button" title={t.name} aria-label={`Theme ${t.name}`} className="h-8 w-8 rounded-full border-2 border-surface shadow ring-1 ring-line-strong" style={{ background: `linear-gradient(135deg, ${t.d.c1}, ${t.d.c2})` }} onClick={() => set({ ...t.d, bg: d.bg === 'photo' ? 'photo' : t.d.bg })} />
              ))}
            </div>
          </div>
          <Segmented label="Background" name="sm-bg" value={d.bg} onChange={(bg) => set({ bg })} options={[{ value: 'solid', label: 'Colour' }, { value: 'gradient', label: 'Gradient' }, { value: 'photo', label: 'Photo' }]} />
          {(d.bg === 'photo' || d.layout === 'split') && fileBtn('Photo', !!photo, pickImage(setPhoto), () => setPhoto(null))}
          {d.bg === 'photo' && d.layout !== 'split' && <Slider label="Darken the photo" value={d.dim} onChange={(dim) => set({ dim })} min={0} max={80} format={(v) => `${v}%`} />}
          {d.bg !== 'photo' && <ColorField label={d.bg === 'gradient' ? 'From' : 'Colour'} value={d.c1} onChange={(c1) => set({ c1 })} />}
          {d.bg === 'gradient' && <ColorField label="To" value={d.c2} onChange={(c2) => set({ c2 })} />}
          <ColorField label="Accent" value={d.accent} onChange={(accent) => set({ accent })} />
          <Check label="Text colour picks itself" checked={d.autoInk} onChange={(autoInk) => set({ autoInk })} />
          {!d.autoInk && <ColorField label="Text colour" value={d.ink} onChange={(ink) => set({ ink })} />}
          <PickGrid label="Font" columns={4} value={d.font} onChange={(font) => set({ font })} options={[{ value: 'modern', label: 'Modern' }, { value: 'clean', label: 'Clean' }, { value: 'serif', label: 'Serif' }, { value: 'mono', label: 'Mono' }]} />
          <Slider label="Text size" value={Math.round(d.scale * 100)} onChange={(v) => set({ scale: v / 100 })} min={50} max={160} format={(v) => `${v}%`} />
          {d.layout !== 'center' && d.layout !== 'left' && <Segmented label="Align" name="sm-align" value={d.align} onChange={(align) => set({ align })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }]} />}
          <Check label="Frame" checked={d.border} onChange={(border) => set({ border })} />
          <Segmented label="Save as" name="sm-fmt" value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} />
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-3">
        <section className="card grid gap-3 p-3.5" data-inputs>
          <TextIn label={og ? 'Page title' : 'Headline'} value={d.title} onChange={(title) => set({ title })} area rows={2} />
          <TextIn label={og ? 'Description' : 'Smaller text'} value={d.sub} onChange={(sub) => set({ sub })} area rows={2} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextIn label={og ? 'Site name or address' : 'Handle or website'} value={d.foot} onChange={(foot) => set({ foot })} />
            <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Logo
              {fileBtn('Logo', !!logo, pickImage(setLogo), () => setLogo(null))}
            </div>
          </div>
        </section>
        <figure className="m-0 flex flex-col items-center gap-2">
          <canvas ref={view} data-preview aria-label="Your image" className="block h-auto max-h-[max(280px,calc(100vh-440px))] w-auto max-w-full rounded-lg border border-line shadow-sm" />
          <figcaption className="text-[12.5px] text-ink2" data-size>
            {p.platform} {p.name.toLowerCase()} · {p.w}×{p.h}
          </figcaption>
        </figure>
        {og && (
          <section className="card mx-auto w-full max-w-[520px] overflow-hidden p-0" aria-label="How a shared link looks" data-link-card>
            <div className="border-b border-line px-3.5 py-2 text-[12px] font-medium text-muted">How a shared link looks</div>
            <OgMock canvas={view} deps={deps + String(!!photo) + String(!!logo)} title={d.title} desc={d.sub} site={d.foot} />
          </section>
        )}
        {note && (
          <p className="m-0 text-center text-[12.5px] text-ink2" role="status">
            {note}
          </p>
        )}
      </div>
    </ToolLayout>
  );
}

function OgMock({ canvas, deps, title, desc, site }: { canvas: React.RefObject<HTMLCanvasElement | null>; deps: string; title: string; desc: string; site: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setUrl(canvas.current?.toDataURL('image/jpeg', 0.7) ?? ''), 300);
    return () => clearTimeout(t);
  }, [deps, canvas]);
  return (
    <div className="flex flex-col bg-surface2/50">
      {url && <img src={url} alt="" className="aspect-[1200/630] w-full object-cover" />}
      <div className="flex flex-col gap-0.5 px-3.5 py-2.5">
        <span className="text-[11.5px] uppercase tracking-wide text-muted">{site.replace(/^https?:\/\//, '').split('/')[0] || 'example.com'}</span>
        <span className="truncate text-[14px] font-semibold text-ink">{title || 'Page title'}</span>
        <span className="line-clamp-2 text-[12.5px] text-ink2">{desc}</span>
      </div>
    </div>
  );
}
