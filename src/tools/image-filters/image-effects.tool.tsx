import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import { EFFECTS, runPreset } from './presets.ts';
import { ComparePreview, PresetGallery } from './ui.tsx';

export default function ImageEffects() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to add an effect"
      dropHint="Sketch, halftone, pixel, emboss, glitch and more."
      initial={{ effect: 'sketch', intensity: 100 }}
      panel={({ s, set }) => (
        <>
          <p className="m-0 text-[13px] font-semibold">{EFFECTS.find((p) => p.id === s.effect)?.label}</p>
          <Slider label="Intensity" value={s.intensity} min={0} max={100} format={(v) => `${v}%`} onChange={(intensity) => set({ intensity })} />
        </>
      )}
      main={({ preview, bitmap, s, set }) => (
        <>
          <ComparePreview preview={preview} original={bitmap} />
          <PresetGallery label="Effects" bitmap={bitmap} presets={EFFECTS} value={s.effect} onPick={(effect) => set({ effect })} />
        </>
      )}
      outName={(b, s) => `${b} (${s.effect})`}
      render={(src, s, { scale }) => runPreset(EFFECTS.find((x) => x.id === s.effect) ?? EFFECTS[0], src, scale, s.intensity)}
    />
  );
}
