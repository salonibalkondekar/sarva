import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField, Slider } from '../../ui/fields.tsx';
import { MultiImageTool } from './common.tsx';
import { drawLayout, layout, type Align, type Arrange, type LayoutOpts, type Match } from './layout.ts';
import type { ToolProps } from '../ToolHost.tsx';

interface S extends LayoutOpts {
  transparent: boolean;
  background: string;
}

const PRESETS: Record<string, { title: string; hint: string; action: string; s: Partial<S>; name: string; lock?: boolean }> = {
  'image-combiner': { title: 'Drop images to combine', hint: 'Put them in a row, a column or a grid, with the spacing you like.', action: 'Combine images', s: {}, name: 'combined' },
  'stitch-images-vertical': { title: 'Drop screenshots to stitch top to bottom', hint: 'They are joined into one tall image, in the order shown.', action: 'Stitch images', s: { arrange: 'column', gap: 0, padding: 0 }, name: 'stitched', lock: true },
  'stitch-images-horizontal': { title: 'Drop images to put side by side', hint: 'They are joined into one wide image, in the order shown.', action: 'Stitch images', s: { arrange: 'row', gap: 0, padding: 0 }, name: 'side by side', lock: true },
};

export default function Combiner({ slug }: ToolProps) {
  const preset = PRESETS[slug] ?? PRESETS['image-combiner'];
  const initial: S = { arrange: 'grid', columns: 2, gap: 16, padding: 16, match: 'largest', align: 'center', fit: 'contain', transparent: false, background: '#ffffff', ...preset.s };
  const bg = (s: S) => (s.transparent ? null : s.background);
  return (
    <MultiImageTool<S>
      dropTitle={preset.title}
      dropHint={preset.hint}
      action={preset.action}
      minImages={2}
      initial={initial}
      outName={preset.name}
      size={(b, s) => layout(b, s)}
      compose={(b, s, scale) => drawLayout(b, s, bg(s), scale)}
      background={bg}
      panel={({ s, set }) => (
        <>
          {!preset.lock && (
            <Segmented<Arrange> label="Layout" name="arrange" value={s.arrange} onChange={(arrange) => set({ arrange })} options={[{ value: 'grid', label: 'Grid' }, { value: 'row', label: 'Row' }, { value: 'column', label: 'Column' }]} />
          )}
          {s.arrange === 'grid' && <NumberField label="Columns" value={s.columns} min={1} max={20} onChange={(columns) => set({ columns })} />}
          <Segmented<Match>
            label={s.arrange === 'column' ? 'Widths' : s.arrange === 'row' ? 'Heights' : 'Cell size'}
            name="match"
            value={s.match}
            onChange={(match) => set({ match })}
            options={[{ value: 'largest', label: 'Match largest' }, { value: 'smallest', label: 'Match smallest' }, { value: 'none', label: 'Keep sizes' }]}
          />
          {s.arrange === 'grid' && <Segmented label="In each cell" name="fit" value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'contain', label: 'Whole image' }, { value: 'cover', label: 'Fill cell' }]} />}
          <Segmented<Align> label="Align" name="align" value={s.align} onChange={(align) => set({ align })} options={[{ value: 'start', label: s.arrange === 'row' ? 'Top' : 'Left' }, { value: 'center', label: 'Centre' }, { value: 'end', label: s.arrange === 'row' ? 'Bottom' : 'Right' }]} />
          <Slider label="Gap" value={s.gap} min={0} max={200} format={(v) => `${v} px`} onChange={(gap) => set({ gap })} />
          <Slider label="Outer margin" value={s.padding} min={0} max={200} format={(v) => `${v} px`} onChange={(padding) => set({ padding })} />
          <Check label="See-through background" checked={s.transparent} onChange={(transparent) => set({ transparent })} />
          {!s.transparent && <ColorField label="Background" value={s.background} onChange={(background) => set({ background })} />}
        </>
      )}
    />
  );
}
