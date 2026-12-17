import { useEffect, useMemo, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner } from '../../ui/run.tsx';
import { Check, Slider, TextField } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { baseName } from '../../lib/format.ts';

type Set = 'standard' | 'detailed' | 'blocks' | 'binary' | 'custom';
const SETS: Record<Exclude<Set, 'custom'>, string> = {
  standard: '@%#*+=-:. ',
  detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ',
  blocks: '█▓▒░ ',
  binary: '10 ',
};

interface Art {
  rows: string[];
  colors: string[][];
}

function makeArt(img: ImageData, chars: string, invert: boolean, contrast: number): Art {
  const rows: string[] = [];
  const colors: string[][] = [];
  const k = (259 * (contrast + 255)) / (255 * (259 - contrast));
  for (let y = 0; y < img.height; y += 1) {
    let line = '';
    const cl: string[] = [];
    for (let x = 0; x < img.width; x += 1) {
      const i = (y * img.width + x) * 4;
      const a = img.data[i + 3] / 255;
      const r = img.data[i] * a + 255 * (1 - a);
      const g = img.data[i + 1] * a + 255 * (1 - a);
      const b = img.data[i + 2] * a + 255 * (1 - a);
      let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lum = Math.max(0, Math.min(255, k * (lum - 128) + 128));
      let t = lum / 255;
      if (invert) t = 1 - t;
      line += chars[Math.min(chars.length - 1, Math.floor(t * chars.length))];
      cl.push(`rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`);
    }
    rows.push(line);
    colors.push(cl);
  }
  return { rows, colors };
}

const esc = (c: string) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c);

export default function ImageToAscii() {
  const imgs = useImages({ single: true });
  const runner = useRunner();
  const [width, setWidth] = useState(100);
  const [set, setSet] = useState<Set>('standard');
  const [custom, setCustom] = useState('#+-. ');
  const [invert, setInvert] = useState(false);
  const [contrast, setContrast] = useState(0);
  const [colour, setColour] = useState(false);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [copied, setCopied] = useState(false);
  const item = imgs.items[0];

  useEffect(() => {
    if (!item || item.state !== 'ready') return;
    let live = true;
    decodeImage(item.file).then((d) => {
      if (live) setBitmap(d.frames[0].bitmap);
      else closeDecoded(d);
    });
    return () => {
      live = false;
    };
  }, [item]);

  const chars = set === 'custom' ? custom || '# ' : SETS[set];
  const art = useMemo(() => {
    if (!bitmap) return null;
    // Characters are about twice as tall as wide, so sample half as many rows.
    const h = Math.max(1, Math.round((bitmap.height / bitmap.width) * width * 0.5));
    const c = new OffscreenCanvas(width, h);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, width, h);
    return makeArt(g.getImageData(0, 0, width, h), chars, invert, contrast);
  }, [bitmap, width, chars, invert, contrast]);

  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop an image to turn into ASCII art" hint="Pictures drawn with letters and symbols. Copy it as text, or save it as a picture or web page." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }

  const text = art ? art.rows.join('\n') : '';
  const name = baseName(item.file.name);
  const html = () =>
    `<!doctype html><meta charset="utf-8"><title>${name}</title><pre style="font:10px/1 monospace;letter-spacing:0;background:#fff">` +
    (art ? art.rows.map((r, y) => (colour ? [...r].map((ch, x) => `<span style="color:${art.colors[y][x]}">${esc(ch)}</span>`).join('') : [...r].map(esc).join(''))).join('\n') : '') +
    '</pre>';
  const png = async () => {
    const fs = 14;
    const c = new OffscreenCanvas(1, 1);
    const g0 = c.getContext('2d')!;
    g0.font = `${fs}px monospace`;
    const cw = g0.measureText('M').width;
    c.width = Math.ceil(cw * width) + 20;
    c.height = Math.ceil(fs * (art?.rows.length ?? 1)) + 20;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.font = `${fs}px monospace`;
    g.textBaseline = 'top';
    art?.rows.forEach((r, y) => [...r].forEach((ch, x) => {
      g.fillStyle = colour ? art.colors[y][x] : '#111';
      g.fillText(ch, 10 + x * cw, 10 + y * fs);
    }));
    return encodeCanvas(c, 'png');
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to use this image instead"
      mainLabel="ASCII art"
      actions={
        <PrimaryButton
          label={copied ? 'Copied' : 'Copy text'}
          icon="M8 4h10v14H8zM5 8v12h10"
          disabled={!art}
          onClick={async () => {
            if (!(await copyText(text))) return;
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        />
      }
      panelTitle="Options"
      panel={
        <>
          <Slider label="Width in characters" value={width} min={20} max={300} step={5} onChange={setWidth} />
          <Segmented label="Characters" name="set" columns={3} value={set} onChange={setSet} options={[{ value: 'standard', label: 'Standard' }, { value: 'detailed', label: 'Detailed' }, { value: 'blocks', label: 'Blocks' }, { value: 'binary', label: '1 and 0' }, { value: 'custom', label: 'My own' }]} />
          {set === 'custom' && <TextField label="Dark to light" value={custom} onChange={setCustom} hint="The last character is used for the lightest parts." />}
          <Slider label="Contrast" value={contrast} min={-100} max={100} step={5} onChange={setContrast} />
          <Check label="Invert (for dark backgrounds)" checked={invert} onChange={setInvert} />
          <Check label="Colour (in picture and web page)" checked={colour} onChange={setColour} />
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-ghost px-2" onClick={() => runner.run(async () => ({ name: `${name} (ascii).txt`, blob: new Blob([text], { type: 'text/plain' }) }), { title: () => 'Text saved' })}>.txt</button>
            <button type="button" className="btn btn-ghost px-2" onClick={() => runner.run(async () => ({ name: `${name} (ascii).html`, blob: new Blob([html()], { type: 'text/html' }) }), { title: () => 'Web page saved' })}>.html</button>
            <button type="button" className="btn btn-ghost px-2" onClick={() => runner.run(async () => ({ name: `${name} (ascii).png`, blob: await png() }), { title: () => 'Picture saved' })}>.png</button>
          </div>
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 truncate text-sm font-semibold" data-name>{item.file.name}</p>
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
      </div>
      <div className="min-h-[320px] flex-1 overflow-auto rounded-xl border border-line bg-white p-3">
        <pre data-ascii className="m-0 font-mono text-[#111]" style={{ fontSize: `${Math.max(4, Math.min(12, 900 / width))}px`, lineHeight: 1, letterSpacing: 0 }}>
          {art && colour ? art.rows.map((r, y) => <div key={y}>{[...r].map((ch, x) => <span key={x} style={{ color: art.colors[y][x] }}>{ch}</span>)}</div>) : text}
        </pre>
      </div>
    </ToolLayout>
  );
}
