import { useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { ColorField, Icon, icons, NumberField, Slider, TextField } from '../../ui/fields.tsx';
import { encodeCanvas } from '../../lib/image/convert.ts';

type Fmt = 'png' | 'jpg' | 'webp' | 'svg';
interface Spec {
  w: number;
  h: number;
}

const PRESETS: { label: string; w: number; h: number }[] = [
  { label: '150×150', w: 150, h: 150 },
  { label: '300×250', w: 300, h: 250 },
  { label: '640×480', w: 640, h: 480 },
  { label: '1080×1080', w: 1080, h: 1080 },
  { label: '1200×630', w: 1200, h: 630 },
  { label: '1280×720', w: 1280, h: 720 },
  { label: '1920×1080', w: 1920, h: 1080 },
  { label: '728×90', w: 728, h: 90 },
];

const FONT = 'system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif';
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Look {
  bg: string;
  fg: string;
  text: string;
  /** % of the shorter side; 0 = automatic. */
  size: number;
}

const label = (look: Look, s: Spec) => (look.text.trim() ? look.text.replace(/\{w\}/g, String(s.w)).replace(/\{h\}/g, String(s.h)) : `${s.w}×${s.h}`);

function fontPx(look: Look, s: Spec, text: string): number {
  if (look.size > 0) return Math.max(6, (Math.min(s.w, s.h) * look.size) / 100);
  // Fit: as big as possible within 80% width and 40% height.
  return Math.max(6, Math.min(s.h * 0.4, (s.w * 0.8) / Math.max(1, text.length * 0.56)));
}

function drawPlaceholder(look: Look, s: Spec): OffscreenCanvas {
  const c = new OffscreenCanvas(s.w, s.h);
  const g = c.getContext('2d')!;
  g.fillStyle = look.bg;
  g.fillRect(0, 0, s.w, s.h);
  const text = label(look, s);
  g.fillStyle = look.fg;
  g.font = `600 ${fontPx(look, s, text)}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, s.w / 2, s.h / 2);
  return c;
}

function svgPlaceholder(look: Look, s: Spec): string {
  const text = label(look, s);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}"><rect width="100%" height="100%" fill="${esc(look.bg)}"/><text x="50%" y="50%" fill="${esc(look.fg)}" font-family="${esc(FONT)}" font-weight="600" font-size="${Math.round(fontPx(look, s, text))}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text></svg>`;
}

async function make(look: Look, s: Spec, fmt: Fmt): Promise<Blob> {
  if (fmt === 'svg') return new Blob([svgPlaceholder(look, s)], { type: 'image/svg+xml' });
  return encodeCanvas(drawPlaceholder(look, s), fmt, { quality: 90 });
}

export default function PlaceholderGenerator() {
  const runner = useRunner();
  const [spec, setSpec] = useState<Spec>({ w: 1200, h: 630 });
  const [look, setLook] = useState<Look>({ bg: '#d7dde4', fg: '#55606d', text: '', size: 0 });
  const [fmt, setFmt] = useState<Fmt>('png');
  const [batch, setBatch] = useState<Spec[]>([]);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  useResetOn(runner, [spec, look, fmt, batch]);

  const valid = spec.w >= 1 && spec.h >= 1 && spec.w <= 8000 && spec.h <= 8000;
  useEffect(() => {
    const el = ref.current;
    if (!el || !valid) return;
    const c = drawPlaceholder(look, spec);
    el.width = c.width;
    el.height = c.height;
    el.getContext('2d')!.drawImage(c, 0, 0);
  }, [look, spec, valid]);

  const dataUri = useMemo(() => (valid ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgPlaceholder(look, spec))}` : ''), [look, spec, valid]);
  const fileName = (s: Spec) => `placeholder-${s.w}x${s.h}.${fmt}`;

  const save = () => {
    if (!valid && !batch.length) {
      runner.setError('Width and height must be between 1 and 8000 px.');
      return;
    }
    const list = batch.length ? batch : [spec];
    runner.run(
      async (progress) => {
        const files: OutFile[] = [];
        for (const [i, s] of list.entries()) {
          progress(`Making ${i + 1} of ${list.length}…`);
          files.push({ name: fileName(s), blob: await make(look, s, fmt) });
        }
        return files;
      },
      { zipName: 'placeholders.zip', title: (f) => (f.length > 1 ? `${f.length} placeholders saved as a ZIP` : 'Placeholder saved') },
    );
  };

  return (
    <ToolLayout
      mainLabel="Preview"
      actions={<PrimaryButton label={batch.length ? `Download ${batch.length} sizes` : 'Download image'} busy={!!runner.busy} onClick={save} />}
      panelTitle="Placeholder"
      panel={
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Width" unit="px" value={spec.w} min={1} max={8000} onChange={(w) => setSpec((s) => ({ ...s, w }))} />
            <NumberField label="Height" unit="px" value={spec.h} min={1} max={8000} onChange={(h) => setSpec((s) => ({ ...s, h }))} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => setSpec({ w: p.w, h: p.h })}>{p.label}</button>
            ))}
          </div>
          <ColorField label="Background" value={look.bg} onChange={(bg) => setLook((l) => ({ ...l, bg }))} />
          <ColorField label="Text colour" value={look.fg} onChange={(fg) => setLook((l) => ({ ...l, fg }))} />
          <TextField label="Text" value={look.text} placeholder={`${spec.w}×${spec.h}`} onChange={(text) => setLook((l) => ({ ...l, text }))} hint="Empty shows the size. {w} and {h} are filled in." />
          <Slider label="Text size" value={look.size} min={0} max={60} format={(v) => (v ? `${v}%` : 'Auto')} onChange={(size) => setLook((l) => ({ ...l, size }))} />
          <Segmented label="Format" name="fmt" columns={4} value={fmt} onChange={setFmt} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }, { value: 'webp', label: 'WebP' }, { value: 'svg', label: 'SVG' }]} />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink2">Several sizes at once</span>
              <button type="button" className="border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" disabled={!valid} onClick={() => setBatch((b) => (b.some((x) => x.w === spec.w && x.h === spec.h) ? b : [...b, spec]))}>Add this size</button>
            </div>
            {batch.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                {batch.map((b) => (
                  <li key={`${b.w}x${b.h}`} className="flex items-center justify-between">
                    <span className="tabular-nums text-ink2">{b.w}×{b.h}</span>
                    <button type="button" className="icon-quiet h-6 w-6" aria-label={`Remove ${b.w}×${b.h}`} onClick={() => setBatch((x) => x.filter((y) => y !== b))}><Icon d={icons.x} size={12} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      }
      runner={runner}
    >
      <div className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-surface2 p-4">
        {valid ? <canvas ref={ref} data-preview aria-label="Placeholder preview" className="max-h-[60vh] max-w-full object-contain shadow-sm" /> : <p className="text-sm text-danger">Width and height must be between 1 and 8000 px.</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink2">SVG data URI, for HTML or CSS</span>
          <button
            type="button"
            className="border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline"
            onClick={async () => {
              if (!(await copyText(dataUri))) return;
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <textarea readOnly aria-label="Data URI" value={dataUri} className="field min-h-16 resize-none py-2 font-mono text-xs" onFocus={(e) => e.target.select()} />
      </div>
    </ToolLayout>
  );
}
