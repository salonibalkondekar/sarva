import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { mapPixels } from '../../lib/image/canvas.ts';

export default function InvertImage() {
  return (
    <ImageBatchTool
      dropTitle="Drop images to invert their colours"
      dropHint="Like a photo negative. Works on many images at once."
      action="Invert images"
      initial={{ keepAlpha: true }}
      panel={({ s, set }) => <Check label="Keep see-through parts see-through" checked={s.keepAlpha} onChange={(keepAlpha) => set({ keepAlpha })} />}
      outName={(b) => `${b} (inverted)`}
      zipName="inverted images.zip"
      render={(src, s) =>
        mapPixels(src, (d, i) => {
          d[i] = 255 - d[i];
          d[i + 1] = 255 - d[i + 1];
          d[i + 2] = 255 - d[i + 2];
          if (!s.keepAlpha) d[i + 3] = 255;
        })
      }
    />
  );
}
