import type { ReadyInfo } from '../ready.ts';
import { images } from './images-filters.ts';

const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: images, icon });

const tools: Record<string, ReadyInfo> = {
  'screenshot-studio': t('screenshot-studio', 'Make a screenshot look polished: background, padding, rounded corners, shadow, window frame and social post sizes.', 'M4 5h16v11H4zM8 20h8M12 16v4'),
  'browser-mockup': t('browser-mockup', 'Put a screenshot inside a clean browser window with your own address, in light or dark.', 'M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01'),
  'macos-window-frame': t('macos-window-frame', 'Put a screenshot inside a macOS-style window with a title bar, shadow and background.', 'M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01M11 7h.01'),
  'windows-window-frame': t('windows-window-frame', 'Put a screenshot inside a Windows-style window with a title bar, shadow and background.', 'M3 5h18v14H3zM3 9h18M15 7h1M18 7h1'),
  'phone-mockup': t('phone-mockup', 'Show a screenshot on a phone, upright or sideways, with your choice of colour and camera style.', 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 5h2'),
  'laptop-mockup': t('laptop-mockup', 'Show a screenshot on a laptop screen, on a transparent or coloured background.', 'M5 5h14v10H5zM2 19h20'),
};

export default tools;
