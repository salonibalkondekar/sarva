import { useEffect, useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner } from '../../ui/run.tsx';
import { Icon, icons, Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { baseName } from '../../lib/format.ts';
import { CanvasView } from '../../ui/image/SingleImageTool.tsx';
import { useBitmaps } from '../image-combine/common.tsx';
import { copyText, hex, inkOn, rgbText } from './colour.ts';
import { kmeans, samplePixels, type Swatch } from './palette.ts';

type Code = 'css' | 'scss' | 'json' | 'tailwind';

function code(kind: Code, s: Swatch[]): string {
  const name = (i: number) => `color-${i + 1}`;
  if (kind === 'css') return `:root {\n${s.map((x, i) => `  --${name(i)}: ${hex(x.c)};`).join('\n')}\n}`;
  if (kind === 'scss') return s.map((x, i) => `$${name(i)}: ${hex(x.c)};`).join('\n');
  if (kind === 'json') return JSON.stringify(s.map((x) => ({ hex: hex(x.c), rgb: x.c, share: Math.round(x.share * 1000) / 10 })), null, 2);
  return `// theme.extend.colors\npalette: {\n${s.map((x, i) => `  ${(i + 1) * 100}: '${hex(x.c)}',`).join('\n')}\n},`;
}
const EXT: Record<Code, string> = { css: 'css', scss: 'scss', json: 'json', tailwind: 'js' };

export default function PaletteFromImage() {
  const imgs = useImages({ single: true });
  const bitmaps = useBitmaps(imgs.items);
  const item = imgs.items[0];
  const bmp = item ? bitmaps.get(item.id) : undefined;
  const runner = useRunner();
  const intake = useFileIntake(imgs.add, !!item);
  const [count, setCount] = useState(6);
  const [kind, setKind] = useState<Code>('css');
  const [copied, setCopied] = useState('');
  const [swatches, setSwatches] = useState<Swatch[]>([]);

  const px = useMemo(() => (bmp ? samplePixels(bmp) : null), [bmp]);
  useEffect(() => {
    if (!px) return setSwatches([]);
    const t = setTimeout(() => setSwatches(kmeans(px, count)), 60);
    return () => clearTimeout(t);
  }, [px, count]);

  const flash = async (key: string, text: string) => {
    if (await copyText(text)) {
      setCopied(key);
      setTimeout(() => setCopied(''), 1200);
    }
  };

  if (!item) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" multiple={false} title="Drop an image to get its colour palette" hint="Finds the main colours and how much of the picture each one covers." accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const text = code(kind, swatches);
  const swatchImage = async () => {
    const W = 120, H = 160;
    const c = new OffscreenCanvas(W * swatches.length, H);
    const x = c.getContext('2d')!;
    x.font = '600 15px system-ui, sans-serif';
    x.textAlign = 'center';
    swatches.forEach((s, i) => {
      x.fillStyle = hex(s.c);
      x.fillRect(i * W, 0, W, H);
      x.fillStyle = inkOn(s.c);
      x.fillText(hex(s.c), i * W + W / 2, H - 34);
      x.font = '13px system-ui, sans-serif';
      x.fillText(`${Math.round(s.share * 100)}%`, i * W + W / 2, H - 14);
      x.font = '600 15px system-ui, sans-serif';
    });
    return { name: `${baseName(item.file.name)} palette.png`, blob: await c.convertToBlob({ type: 'image/png' }) };
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to use this image"
      mainLabel="Palette"
      actions={
        <>
          <AddButton label="Other image" onClick={intake.open} />
          <PrimaryButton label="Save swatch image" disabled={!swatches.length} onClick={() => runner.run(swatchImage, { title: () => 'Swatch image saved' })} />
        </>
      }
      panelTitle="Palette"
      panel={
        <>
          <Slider label="Colours" value={count} min={2} max={16} onChange={setCount} format={(v) => String(v)} />
          <Segmented<Code> label="Code" name="code" value={kind} onChange={setKind} options={[{ value: 'css', label: 'CSS' }, { value: 'scss', label: 'SCSS' }, { value: 'json', label: 'JSON' }, { value: 'tailwind', label: 'Tailwind' }]} />
          <pre className="m-0 max-h-56 overflow-auto rounded-lg border border-line bg-surface2 p-2.5 font-mono text-xs leading-relaxed" data-code>{text}</pre>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" disabled={!swatches.length} onClick={() => flash('code', text)}>{copied === 'code' ? 'Copied' : 'Copy code'}</button>
            <button
              type="button"
              className="btn btn-ghost flex-1"
              disabled={!swatches.length}
              onClick={() => runner.run(async () => ({ name: `${baseName(item.file.name)} palette.${EXT[kind]}`, blob: new Blob([text + '\n'], { type: 'text/plain' }) }), { title: () => 'Code saved' })}
            >
              Save code
            </button>
          </div>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} multiple={false} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
        {bmp ? <CanvasView canvas={null} original={bmp} label={item.file.name} /> : <div className="flex min-h-[220px] flex-1 items-center justify-center rounded-xl border border-line"><p className="m-0 text-sm text-muted">{item.state === 'error' ? item.error : 'Opening…'}</p></div>}
        <div className="flex flex-col gap-2 md:w-[260px]">
          <div className="flex h-10 overflow-hidden rounded-lg border border-line" aria-hidden="true">
            {swatches.map((s) => <span key={hex(s.c)} style={{ background: hex(s.c), flex: s.share }} />)}
          </div>
          {swatches.length > 0 && swatches.length < count && <p className="m-0 text-xs text-muted" data-few>Only {swatches.length} colour{swatches.length === 1 ? '' : 's'} in this image.</p>}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-swatches>
            {swatches.map((s, i) => (
              <li key={hex(s.c)} className="flex items-center gap-2.5 rounded-lg border border-line p-1.5" data-swatch={hex(s.c)} data-share={s.share.toFixed(4)}>
                <span className="h-9 w-9 flex-none rounded-md" style={{ background: hex(s.c) }} />
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[13px] font-semibold">{hex(s.c)}</span>
                  <span className="block text-xs text-muted">{rgbText(s.c)}</span>
                </span>
                <span className="text-xs tabular-nums text-ink2">{(s.share * 100).toFixed(1)}%</span>
                <button type="button" className="icon-quiet h-7 w-7" aria-label={`Copy ${hex(s.c)}`} onClick={() => flash(`s${i}`, hex(s.c))}>
                  <Icon d={copied === `s${i}` ? icons.check : icons.copy} size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ToolLayout>
  );
}
