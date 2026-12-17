import SqueezeTool from './SqueezeTool.tsx';

export default function ResizeToKb() {
  return <SqueezeTool mode="target" title="Drop images to fit a file size" hint="For upload limits like “under 50 KB”. The size is kept where possible." />;
}
