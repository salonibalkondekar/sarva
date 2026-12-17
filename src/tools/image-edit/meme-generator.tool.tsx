import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Check, ColorField, SelectField, Slider, TextArea, TextField } from '../../ui/fields.tsx';
import { ctx2d, toCanvas } from '../../lib/image/canvas.ts';
import { ensureFonts, FONT_CHOICES, Stage } from './shared.tsx';
import { BoxOverlay, drawBox, newId, type TBox } from './textboxes.tsx';

interface Pos {
  id: string;
  text: string;
  x: number;
  y: number;
}

interface S {
  top: Pos;
  bottom: Pos;
  extra: Pos[];
  size: number;
  font: string;
  color: string;
  outlineColor: string;
  upper: boolean;
  sel: string | null;
}

/** Turns the meme settings into styled text boxes. */
function boxes(s: S): TBox[] {
  const base = {
    font: s.font,
    bold: true,
    italic: false,
    color: s.color,
    outline: 9,
    outlineColor: s.outlineColor,
    shadow: false,
    bg: false,
    bgColor: '#000000',
    rotation: 0,
    align: 'center' as const,
    upper: s.upper,
    lineHeight: 1.08,
  };
  return [
    { ...base, ...s.top, anchor: 'top', size: s.size, width: 94, fit: 2 },
    { ...base, ...s.bottom, anchor: 'bottom', size: s.size, width: 94, fit: 2 },
    ...s.extra.map((e) => ({ ...base, ...e, anchor: 'center' as const, size: s.size * 0.75, width: 70 })),
  ];
}

async function render(src: ImageBitmap, s: S) {
  await ensureFonts();
  const c = toCanvas(src);
  const g = ctx2d(c);
  for (const b of boxes(s)) drawBox(g, b, c.width, c.height);
  return c;
}

export default function MemeGenerator() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a picture to make a meme"
      dropHint="Use your own photo or screenshot."
      action="Save meme"
      formats={['jpg', 'png', 'webp']}
      defaultFormat="jpg"
      initial={{
        top: { id: 'top', text: 'Top text', x: 0.5, y: 0.03 },
        bottom: { id: 'bottom', text: 'Bottom text', x: 0.5, y: 0.97 },
        extra: [],
        size: 11,
        font: 'impact',
        color: '#ffffff',
        outlineColor: '#000000',
        upper: true,
        sel: null,
      }}
      outName={(b) => `${b} (meme)`}
      render={render}
      main={({ s, set, preview, bitmap }) => (
        <Stage canvas={preview} label="Meme preview: drag text to move it" onPointerDown={() => set({ sel: null })}>
          <BoxOverlay
            boxes={boxes(s)}
            W={bitmap.width}
            H={bitmap.height}
            selected={s.sel}
            version={preview}
            onSelect={(sel) => set({ sel })}
            onChange={(id, patch) => {
              const p = { x: patch.x!, y: patch.y! };
              if (id === 'top') set({ top: { ...s.top, ...p } });
              else if (id === 'bottom') set({ bottom: { ...s.bottom, ...p } });
              else set({ extra: s.extra.map((e) => (e.id === id ? { ...e, ...p } : e)) });
            }}
          />
        </Stage>
      )}
      panel={({ s, set }) => (
        <>
          <TextArea label="Top text" value={s.top.text} rows={2} onChange={(text) => set({ top: { ...s.top, text } })} />
          <TextArea label="Bottom text" value={s.bottom.text} rows={2} onChange={(text) => set({ bottom: { ...s.bottom, text } })} />
          {s.extra.map((e, i) => (
            <div key={e.id} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField label={`Extra text ${i + 1}`} value={e.text} onChange={(text) => set({ extra: s.extra.map((x) => (x.id === e.id ? { ...x, text } : x)) })} />
              </div>
              <button type="button" className="btn btn-ghost" aria-label={`Remove extra text ${i + 1}`} onClick={() => set({ extra: s.extra.filter((x) => x.id !== e.id) })}>✕</button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const id = newId();
              set({ extra: [...s.extra, { id, text: 'More text', x: 0.5, y: 0.5 }], sel: id });
            }}
          >
            + Add text box
          </button>
          <Slider label="Text size" value={s.size} min={4} max={20} step={0.5} onChange={(size) => set({ size })} />
          <SelectField label="Font" value={s.font} onChange={(font) => set({ font })} options={FONT_CHOICES.map((f) => ({ value: f.value, label: f.label }))} />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Text" value={s.color} onChange={(color) => set({ color })} />
            <ColorField label="Outline" value={s.outlineColor} onChange={(outlineColor) => set({ outlineColor })} />
          </div>
          <Check label="All capitals" checked={s.upper} onChange={(upper) => set({ upper })} />
        </>
      )}
    />
  );
}
