import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, SelectField, Slider, TextArea } from '../../ui/fields.tsx';
import { ctx2d, toCanvas } from '../../lib/image/canvas.ts';
import { ensureFonts, FONT_CHOICES, Stage } from './shared.tsx';
import { BoxOverlay, drawBox, newId, type TBox } from './textboxes.tsx';

interface S {
  boxes: TBox[];
  sel: string | null;
}

const fresh = (n: number): TBox => ({
  id: newId(),
  text: n ? 'More text' : 'Your text here',
  x: 0.5,
  y: n ? Math.min(0.85, 0.5 + n * 0.12) : 0.5,
  size: 8,
  width: 85,
  font: 'noto',
  bold: true,
  italic: false,
  color: '#ffffff',
  outline: 6,
  outlineColor: '#000000',
  shadow: true,
  bg: false,
  bgColor: '#000000',
  bgOpacity: 60,
  rotation: 0,
  align: 'center',
});

async function render(src: ImageBitmap, s: S) {
  await ensureFonts();
  const c = toCanvas(src);
  const g = ctx2d(c);
  for (const b of s.boxes) drawBox(g, b, c.width, c.height);
  return c;
}

export default function AddTextToImage() {
  const first = fresh(0);
  return (
    <SingleImageTool<S>
      dropTitle="Drop a picture to add text"
      action="Save image"
      initial={{ boxes: [first], sel: first.id }}
      outName={(b) => `${b} (text)`}
      render={render}
      main={({ s, set, preview, bitmap }) => (
        <Stage canvas={preview} label="Preview: drag text to move it" onPointerDown={() => set({ sel: null })}>
          <BoxOverlay
            boxes={s.boxes}
            W={bitmap.width}
            H={bitmap.height}
            selected={s.sel}
            version={preview}
            onSelect={(sel) => set({ sel })}
            onChange={(id, patch) => set({ boxes: s.boxes.map((b) => (b.id === id ? { ...b, ...patch } : b)) })}
          />
        </Stage>
      )}
      panel={({ s, set }) => {
        const b = s.boxes.find((x) => x.id === s.sel);
        const up = (patch: Partial<TBox>) => b && set({ boxes: s.boxes.map((x) => (x.id === b.id ? { ...x, ...patch } : x)) });
        const add = () => {
          const nb = fresh(s.boxes.length);
          set({ boxes: [...s.boxes, nb], sel: nb.id });
        };
        return (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Text boxes">
              {s.boxes.map((x, i) => (
                <button key={x.id} type="button" aria-pressed={x.id === s.sel} className={`max-w-[9rem] truncate rounded-lg border px-2.5 py-1 text-[13px] ${x.id === s.sel ? 'border-accent bg-accent-soft font-semibold text-ink' : 'border-line bg-surface text-ink2'}`} onClick={() => set({ sel: x.id })}>
                  {x.text.trim() || `Box ${i + 1}`}
                </button>
              ))}
              <button type="button" className="rounded-lg border border-dashed border-line-strong bg-transparent px-2.5 py-1 text-[13px] font-medium text-accent-strong" onClick={add}>+ Add text</button>
            </div>
            {b ? (
              <>
                <TextArea label="Text" value={b.text} rows={2} onChange={(text) => up({ text })} />
                <SelectField label="Font" value={b.font} onChange={(font) => up({ font })} options={FONT_CHOICES.map((f) => ({ value: f.value, label: f.label }))} />
                <Slider label="Size" value={b.size} min={1} max={30} step={0.5} onChange={(size) => up({ size })} />
                <div className="flex gap-4">
                  <Check label="Bold" checked={b.bold} onChange={(bold) => up({ bold })} />
                  <Check label="Italic" checked={b.italic} onChange={(italic) => up({ italic })} />
                  <Check label="Shadow" checked={b.shadow} onChange={(shadow) => up({ shadow })} />
                </div>
                <ColorField label="Colour" value={b.color} onChange={(color) => up({ color })} />
                <Slider label="Outline" value={b.outline} min={0} max={20} onChange={(outline) => up({ outline })} />
                {b.outline > 0 && <ColorField label="Outline colour" value={b.outlineColor} onChange={(outlineColor) => up({ outlineColor })} />}
                <Check label="Box behind text" checked={b.bg} onChange={(bg) => up({ bg })} />
                {b.bg && (
                  <>
                    <ColorField label="Box colour" value={b.bgColor} onChange={(bgColor) => up({ bgColor })} />
                    <Slider label="Box opacity" value={b.bgOpacity ?? 100} min={10} max={100} format={(v) => `${v}%`} onChange={(bgOpacity) => up({ bgOpacity })} />
                  </>
                )}
                <Slider label="Rotation" value={b.rotation} min={-180} max={180} format={(v) => `${v}°`} onChange={(rotation) => up({ rotation })} />
                <Slider label="Line width" value={b.width} min={10} max={100} format={(v) => `${v}%`} onChange={(width) => up({ width })} />
                <Segmented label="Align" name="align" value={b.align} onChange={(align) => up({ align })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />
                <button type="button" className="btn btn-ghost text-danger" onClick={() => set({ boxes: s.boxes.filter((x) => x.id !== b.id), sel: null })}>Delete this text</button>
              </>
            ) : (
              <p className="m-0 text-[13px] text-muted">Pick a text box, or add one.</p>
            )}
          </>
        );
      }}
    />
  );
}
