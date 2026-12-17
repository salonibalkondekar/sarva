import { Check, ColorField, NumberField, Slider, TextArea } from '../../../ui/fields.tsx';
import type { Obj, Style, Tool } from './types.ts';

interface Props {
  selected: Obj | null;
  tool: Tool;
  style: Style;
  setStyle: (patch: Partial<Style>) => void;
  update: (patch: Partial<Obj>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onFront: () => void;
  onEditText: () => void;
}

const SWATCHES = ['#111111', '#d11a2a', '#1d4ed8', '#0f766e', '#c2410c', '#7c3aed'];
const HIGHLIGHTS = ['#ffe14d', '#7ee787', '#7cc7ff', '#ff9bd2', '#ffb366'];

function Swatches({ value, onChange, list = SWATCHES, label }: { value: string; onChange: (c: string) => void; list?: string[]; label: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-ink2">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {list.map((c) => (
          <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value.toLowerCase() === c} className={`h-7 w-7 rounded-full border-2 ${value.toLowerCase() === c ? 'border-accent-strong' : 'border-line'}`} style={{ background: c }} onClick={() => onChange(c)} />
        ))}
        <input type="color" aria-label={`Other ${label.toLowerCase()}`} className="h-7 w-9 cursor-pointer rounded-md border border-line bg-surface p-0.5" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

export default function Properties({ selected: o, tool, style, setStyle, update, onDelete, onDuplicate, onFront, onEditText }: Props) {
  if (!o) {
    // Defaults for the next object made with the current tool.
    if (tool === 'select' || tool === 'image' || tool === 'note' || tool === 'whiteout' || tool === 'redact') {
      return <p className="m-0 text-[13px] text-ink2">{tool === 'select' ? 'Pick a tool above, or click something on a page to change it.' : tool === 'note' ? 'Click on a page to add a comment there.' : tool === 'whiteout' ? 'Drag over anything to cover it in white.' : tool === 'redact' ? 'Drag over anything to black it out.' : 'Click on a page to place the image.'}</p>;
    }
    if (tool === 'highlight') return <Swatches label="Highlight colour" value={style.highlight} list={HIGHLIGHTS} onChange={(highlight) => setStyle({ highlight })} />;
    return (
      <>
        <Swatches label="Colour" value={style.color} onChange={(color) => setStyle({ color })} />
        {tool === 'text' ? (
          <>
            <NumberField label="Font size" value={style.size} min={4} max={300} unit="pt" onChange={(size) => setStyle({ size })} />
            <div className="flex gap-4">
              <Check label="Bold" checked={style.bold} onChange={(bold) => setStyle({ bold })} />
              <Check label="Italic" checked={style.italic} onChange={(italic) => setStyle({ italic })} />
            </div>
          </>
        ) : (
          <>
            <Slider label="Thickness" value={style.width} min={0.5} max={20} step={0.5} format={(v) => `${v} pt`} onChange={(width) => setStyle({ width })} />
            {(tool === 'rect' || tool === 'ellipse') && (
              <>
                <Check label="Fill the shape" checked={style.fill !== null} onChange={(on) => setStyle({ fill: on ? '#ffe14d' : null })} />
                {style.fill !== null && <ColorField label="Fill colour" value={style.fill} onChange={(fill) => setStyle({ fill })} />}
              </>
            )}
            <Slider label="Opacity" value={Math.round(style.opacity * 100)} min={10} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => setStyle({ opacity: v / 100 })} />
          </>
        )}
      </>
    );
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-ghost px-3 text-[13px]" onClick={onDuplicate}>Duplicate</button>
      <button type="button" className="btn btn-ghost px-3 text-[13px]" onClick={onFront}>To front</button>
      <button type="button" className="btn btn-ghost px-3 text-[13px] text-danger" onClick={onDelete}>Delete</button>
    </div>
  );

  switch (o.type) {
    case 'text':
      return (
        <>
          <TextArea label="Text" value={o.text} rows={3} onChange={(text) => update({ text })} />
          <button type="button" className="self-start border-0 bg-transparent p-0 text-[13px] font-medium text-accent-strong underline" onClick={onEditText}>Edit on the page</button>
          <Swatches label="Colour" value={o.color} onChange={(color) => update({ color })} />
          <NumberField label="Font size" value={o.size} min={4} max={300} unit="pt" onChange={(size) => update({ size })} />
          <div className="flex gap-4">
            <Check label="Bold" checked={o.bold} onChange={(bold) => update({ bold })} />
            <Check label="Italic" checked={o.italic} onChange={(italic) => update({ italic })} />
          </div>
          {actions}
        </>
      );
    case 'note':
      return (
        <>
          <TextArea label="Comment" value={o.text} rows={4} placeholder="Type your comment" onChange={(text) => update({ text })} />
          <p className="m-0 text-xs text-muted">Saved as a real PDF comment. Readers show it as a note icon you can open.</p>
          {actions}
        </>
      );
    case 'image':
      return (
        <>
          <Slider label="Opacity" value={Math.round(o.opacity * 100)} min={10} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => update({ opacity: v / 100 })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Width" value={Math.round(o.w)} min={4} unit="pt" onChange={(w) => update({ w, h: (w * o.h) / o.w })} />
            <NumberField label="Height" value={Math.round(o.h)} min={4} unit="pt" onChange={(h) => update({ h, w: (h * o.w) / o.h })} />
          </div>
          {actions}
        </>
      );
    case 'whiteout':
      return (
        <>
          <ColorField label="Cover colour" value={o.fill ?? '#ffffff'} onChange={(fill) => update({ fill })} />
          {actions}
        </>
      );
    case 'redact':
      return actions;
    case 'highlight':
      return (
        <>
          <Swatches label="Highlight colour" value={o.fill ?? '#ffe14d'} list={HIGHLIGHTS} onChange={(fill) => update({ fill })} />
          {actions}
        </>
      );
    default:
      return (
        <>
          <Swatches label="Colour" value={o.stroke} onChange={(stroke) => update({ stroke })} />
          <Slider label="Thickness" value={o.width} min={0.5} max={20} step={0.5} format={(v) => `${v} pt`} onChange={(width) => update({ width })} />
          {(o.type === 'rect' || o.type === 'ellipse') && (
            <>
              <Check label="Fill the shape" checked={o.fill !== null} onChange={(on) => update({ fill: on ? '#ffe14d' : null })} />
              {o.fill !== null && <ColorField label="Fill colour" value={o.fill} onChange={(fill) => update({ fill })} />}
            </>
          )}
          <Slider label="Opacity" value={Math.round(o.opacity * 100)} min={10} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => update({ opacity: v / 100 })} />
          {actions}
        </>
      );
  }
}
