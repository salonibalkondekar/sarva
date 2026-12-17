import { useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { noiseSvg, noiseUrl, paintNoise, type Noise } from '../../lib/design/noise.ts';
import { canvasBlob, ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, DOWNLOAD } from './common.tsx';

type Blend = 'normal' | 'overlay' | 'multiply' | 'soft-light';
const START = { base: '#6d5dfc', freq: 0.75, octaves: 3, opacity: 0.7, mono: true, tile: 200, type: 'fractalNoise' as NonNullable<Noise['type']>, seed: 0, blend: 'overlay' as Blend };

export default function NoiseGenerator() {
  const [s, set, reset] = useSaved('design-css-noise', START);
  const n: Noise = s;
  const url = noiseUrl(n);
  const lines = [`background-color: ${s.base};`, `background-image: ${url};`, s.blend !== 'normal' ? `background-blend-mode: ${s.blend};` : ''].filter(Boolean);
  const code = lines.join('\n');
  const savePng = async () => {
    const c = document.createElement('canvas');
    c.width = c.height = s.tile;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = s.base;
    ctx.fillRect(0, 0, s.tile, s.tile);
    ctx.globalCompositeOperation = s.blend === 'normal' ? 'source-over' : s.blend;
    await paintNoise(ctx, n, s.tile, s.tile);
    downloadBlob(await canvasBlob(c), `noise-${s.tile}.png`);
  };
  const saveSvg = () => downloadBlob(new Blob([noiseSvg(n)], { type: 'image/svg+xml' }), `noise-${s.tile}.svg`);
  return (
    <CssTool
      label="Noise"
      code={() => code}
      onReset={reset}
      actions={
        <>
          <button type="button" className="btn" onClick={() => set({ seed: 1 + Math.floor(Math.random() * 9999) })}>
            New grain
          </button>
          <button type="button" className="btn" onClick={saveSvg}>
            <Icon d={DOWNLOAD} />
            Save SVG
          </button>
          <button type="button" className="btn" onClick={savePng}>
            <Icon d={DOWNLOAD} />
            Save PNG
          </button>
        </>
      }
      panel={
        <>
          <ColorIn compact label="Base colour" value={s.base} onChange={(base) => set({ base })} />
          <Segmented label="Grain" name="nz-type" value={s.type} options={[{ value: 'fractalNoise', label: 'Soft' }, { value: 'turbulence', label: 'Sharp' }]} onChange={(type) => set({ type })} />
          <Slider label="Fineness" value={s.freq} min={0.05} max={1.5} step={0.05} onChange={(freq) => set({ freq })} format={(v) => v.toFixed(2)} />
          <Slider label="Detail" value={s.octaves} min={1} max={6} onChange={(octaves) => set({ octaves })} />
          <Slider label="Strength" value={Math.round(s.opacity * 100)} min={0} max={100} onChange={(v) => set({ opacity: v / 100 })} format={(v) => `${v}%`} />
          <Segmented label="Mix with base" name="nz-blend" columns={2} value={s.blend} options={[{ value: 'overlay', label: 'Overlay' }, { value: 'soft-light', label: 'Soft light' }, { value: 'multiply', label: 'Multiply' }, { value: 'normal', label: 'On top' }]} onChange={(blend: Blend) => set({ blend })} />
          <Check label="Coloured grain" checked={!s.mono} onChange={(v) => set({ mono: !v })} />
          <Segmented label="Tile size" name="nz-tile" value={s.tile} options={[100, 200, 300, 500].map((v) => ({ value: v, label: `${v}px` }))} onChange={(tile) => set({ tile })} />
        </>
      }
    >
      <section className="min-h-[380px] overflow-hidden rounded-xl border border-line" style={{ backgroundColor: s.base, backgroundImage: url, backgroundBlendMode: s.blend }} data-stage data-preview />
      <CodeBox code={code} />
    </CssTool>
  );
}
