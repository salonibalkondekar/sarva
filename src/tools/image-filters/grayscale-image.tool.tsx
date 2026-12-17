import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { mapPixels } from '../../lib/image/canvas.ts';

type Method = 'luminance' | 'average' | 'lightness';

export default function Grayscale() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to make it black and white"
      action="Save image"
      initial={{ method: 'luminance' as Method, amount: 100 }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Method" name="method" value={s.method} onChange={(method) => set({ method })} options={[{ value: 'luminance', label: 'Natural' }, { value: 'average', label: 'Average' }, { value: 'lightness', label: 'Lightness' }]} />
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
        </>
      )}
      outName={(b) => `${b} (grayscale)`}
      render={(src, s) =>
        mapPixels(src, (d, i) => {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const y = s.method === 'average' ? (r + g + b) / 3 : s.method === 'lightness' ? (Math.max(r, g, b) + Math.min(r, g, b)) / 2 : 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const k = s.amount / 100;
          d[i] = r + (y - r) * k;
          d[i + 1] = g + (y - g) * k;
          d[i + 2] = b + (y - b) * k;
        })
      }
    />
  );
}
