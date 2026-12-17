import SqueezeTool from './SqueezeTool.tsx';
import type { ToolProps } from '../ToolHost.tsx';

export default function ImageCompressor({ slug }: ToolProps) {
  return slug === 'batch-compress-images' ? (
    <SqueezeTool mode="compress" title="Drop images to compress them all" hint="Add as many as you like. Pick a quality or a file size; they are saved in one ZIP." />
  ) : (
    <SqueezeTool mode="compress" title="Drop images to compress" hint="JPG, PNG, WebP, AVIF and more. Pick a quality, or a file size to stay under." />
  );
}
