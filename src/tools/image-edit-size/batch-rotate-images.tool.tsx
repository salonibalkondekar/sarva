import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField } from '../../ui/fields.tsx';
import { rotate } from './ops.ts';

interface S {
  turn: number;
  angle: number;
  fill: boolean;
  bg: string;
}

export default function BatchRotate() {
  return (
    <ImageBatchTool<S>
      dropTitle="Drop images to rotate them all"
      dropHint="Turn every image the same way, saved together in one ZIP."
      action="Rotate"
      initial={{ turn: 90, angle: 15, fill: false, bg: '#ffffff' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Turn" name="turn" columns={4} value={s.turn} onChange={(turn) => set({ turn })} options={[{ value: 90, label: '↻ 90°' }, { value: 180, label: '180°' }, { value: 270, label: '↺ 90°' }, { value: -1, label: 'Angle' }]} />
          {s.turn === -1 && (
            <>
              <NumberField label="Angle (clockwise)" unit="°" value={s.angle} min={-360} max={360} step={0.5} onChange={(angle) => set({ angle })} />
              <Check label="Fill empty corners with a colour" checked={s.fill} onChange={(fill) => set({ fill })} />
              {s.fill && <ColorField label="Corner colour" value={s.bg} onChange={(bg) => set({ bg })} />}
            </>
          )}
        </>
      )}
      describe={(it, s) => (s.turn === 90 || s.turn === 270 ? `→ ${it.height}×${it.width}` : null)}
      outName={(b) => `${b} (rotated)`}
      zipName="rotated images.zip"
      background={(s) => (s.fill ? s.bg : null)}
      render={(src, s) => rotate(src, s.turn === -1 ? s.angle : s.turn, true, s.turn === -1 && s.fill ? s.bg : null)}
    />
  );
}
