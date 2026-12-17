import Segmented from '../../ui/Segmented.tsx';
import { CONTAINERS, type Container, type VQuality } from '../../lib/media/video.ts';
import type { VideoFile } from '../../ui/media/SingleVideoTool.tsx';

export function containerOf(name: string): Container {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return ext === 'webm' ? 'webm' : ext === 'mov' ? 'mov' : ext === 'mkv' ? 'mkv' : 'mp4';
}

export const startContainer = (v: VideoFile) => containerOf(v.file.name);

export function ContainerField({ value, onChange, label = 'Save as' }: { value: Container; onChange: (c: Container) => void; label?: string }) {
  return <Segmented label={label} name="container" value={value} onChange={onChange} options={CONTAINERS} />;
}

export function QualityField({ value, onChange }: { value: VQuality; onChange: (q: VQuality) => void }) {
  return <Segmented label="Quality" name="vquality" value={value} onChange={onChange} options={[{ value: 'small', label: 'Smaller' }, { value: 'good', label: 'Good' }, { value: 'best', label: 'Best' }]} />;
}
