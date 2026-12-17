import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';
import { RegionPreview, type Region } from './ui.tsx';

type Where = 'all' | 'area';

export default function Pixelate() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to pixelate it"
      dropHint="All of it for a retro look, or one area to hide a face or a number plate."
      initial={{ block: 16, where: 'all' as Where, region: null as Region | null }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Pixelate" name="where" value={s.where} onChange={(where) => set({ where })} options={[{ value: 'all', label: 'Whole image' }, { value: 'area', label: 'An area' }]} />
          <Slider label="Block size" value={s.block} min={2} max={100} format={(v) => `${v} px`} onChange={(block) => set({ block })} />
          {s.where === 'area' && (
            <p className="m-0 text-[13px] text-ink2">{s.region ? 'Drag again to change the area.' : 'Drag over the picture to mark the area.'}</p>
          )}
        </>
      )}
      main={({ preview, s, set }) => (s.where === 'area' ? <RegionPreview preview={preview} region={s.region} onRegion={(region) => set({ region })} /> : <RegionPreview preview={preview} region={null} onRegion={(region) => set({ where: 'area', region })} />)}
      outName={(b) => `${b} (pixelated)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => {
        if (s.where === 'area' && !s.region) return i;
        // Blocks line up with the full-size image so the preview matches the saved file.
        return fx.pixelate(i, Math.max(1, s.block * scale), s.where === 'area' ? s.region! : undefined);
      })}
    />
  );
}
