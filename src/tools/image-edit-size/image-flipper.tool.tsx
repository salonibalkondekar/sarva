import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { flip } from './ops.ts';

type Dir = 'h' | 'v' | 'both';

export default function ImageFlipper() {
  return (
    <ImageBatchTool
      dropTitle="Drop images to flip"
      dropHint="Mirror left to right, or upside down. One image or many."
      action="Flip"
      initial={{ dir: 'h' as Dir }}
      panel={({ s, set }) => (
        <Segmented label="Flip" name="dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'h', label: 'Left ↔ right' }, { value: 'v', label: 'Upside down' }, { value: 'both', label: 'Both' }]} />
      )}
      outName={(b) => `${b} (flipped)`}
      zipName="flipped images.zip"
      render={(src, s) => flip(src, s.dir !== 'v', s.dir !== 'h')}
    />
  );
}
