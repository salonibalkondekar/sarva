import SqueezeTool from './SqueezeTool.tsx';

export default function ImageOptimizer() {
  return <SqueezeTool mode="optimize" title="Drop images to optimise" hint="Sarva tries the formats and qualities for each image and keeps the smallest one that looks the same." />;
}
