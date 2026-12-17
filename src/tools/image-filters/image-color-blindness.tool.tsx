import { useEffect, useRef } from 'react';
import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import * as fx from './fx.ts';
import { useSmall } from './ui.tsx';

const TYPES: { value: fx.Vision; label: string; note: string }[] = [
  { value: 'normal', label: 'Normal', note: 'Typical colour vision' },
  { value: 'protanopia', label: 'Protanopia', note: 'No red cones · about 1% of men' },
  { value: 'deuteranopia', label: 'Deuteranopia', note: 'No green cones · about 1% of men' },
  { value: 'tritanopia', label: 'Tritanopia', note: 'No blue cones · rare' },
  { value: 'achromatopsia', label: 'Achromatopsia', note: 'No colour at all · very rare' },
];

function View({ src, type, label, note, active, onPick }: { src: ImageBitmap | null; type: fx.Vision; label: string; note: string; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!src) return;
    const c = fx.apply(src, (i) => fx.simulateVision(i, type));
    const el = ref.current!;
    el.width = c.width;
    el.height = c.height;
    el.getContext('2d')!.drawImage(c, 0, 0);
  }, [src, type]);
  return (
    <button type="button" aria-pressed={active} onClick={onPick} className={`card flex flex-col gap-1.5 p-2 text-left ${active ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'hover:border-accent-strong'}`}>
      <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded bg-surface2">
        <canvas ref={ref} data-vision={type} className="max-h-full max-w-full" aria-label={`${label} view`} />
      </span>
      <span className="text-[13px] font-semibold">{label}</span>
      <span className="text-[11px] text-muted">{note}</span>
    </button>
  );
}

export default function ColorBlindness() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to see it as colour-blind people do"
      dropHint="Check charts, maps and designs for colours that look the same."
      initial={{ type: 'deuteranopia' as fx.Vision }}
      panel={({ s, set }) => (
        <Segmented label="Save the view" name="type" columns={2} value={s.type} onChange={(type) => set({ type })} options={TYPES.filter((t) => t.value !== 'normal').map((t) => ({ value: t.value, label: t.label }))} />
      )}
      main={({ bitmap, s, set }) => <Grid bitmap={bitmap} type={s.type} onPick={(type) => type !== 'normal' && set({ type })} />}
      outName={(b, s) => `${b} (${s.type})`}
      render={(src, s) => fx.apply(src, (i) => fx.simulateVision(i, s.type))}
    />
  );
}

function Grid({ bitmap, type, onPick }: { bitmap: ImageBitmap; type: fx.Vision; onPick: (t: fx.Vision) => void }) {
  const small = useSmall(bitmap, 520);
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
      {TYPES.map((t) => (
        <View key={t.value} src={small} type={t.value} label={t.label} note={t.note} active={t.value === type} onPick={() => onPick(t.value)} />
      ))}
    </div>
  );
}
