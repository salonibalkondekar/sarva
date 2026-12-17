import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';
import { FILTERS, runPreset } from './presets.ts';
import { ComparePreview, PresetGallery } from './ui.tsx';

export default function ImageFilters() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to try filters on it"
      initial={{ preset: 'warm', intensity: 100, brightness: 0, contrast: 0, saturation: 0 }}
      panel={({ s, set }) => (
        <>
          <p className="m-0 text-[13px] font-semibold">{FILTERS.find((p) => p.id === s.preset)?.label}</p>
          <Slider label="Intensity" value={s.intensity} min={0} max={100} format={(v) => `${v}%`} onChange={(intensity) => set({ intensity })} />
          <Slider label="Brightness" value={s.brightness} min={-100} max={100} onChange={(brightness) => set({ brightness })} />
          <Slider label="Contrast" value={s.contrast} min={-100} max={100} onChange={(contrast) => set({ contrast })} />
          <Slider label="Saturation" value={s.saturation} min={-100} max={100} onChange={(saturation) => set({ saturation })} />
        </>
      )}
      main={({ preview, bitmap, s, set }) => (
        <>
          <ComparePreview preview={preview} original={bitmap} />
          <PresetGallery label="Filters" bitmap={bitmap} presets={FILTERS} value={s.preset} onPick={(preset) => set({ preset })} />
        </>
      )}
      outName={(b, s) => `${b} (${s.preset})`}
      render={(src, s, { scale }) => {
        const p = FILTERS.find((x) => x.id === s.preset) ?? FILTERS[0];
        const c = runPreset(p, src, scale, s.intensity);
        if (!s.brightness && !s.contrast && !s.saturation) return c;
        return fx.apply(c, (i) => fx.adjust(i, { brightness: s.brightness, contrast: s.contrast, saturation: s.saturation }));
      }}
    />
  );
}
