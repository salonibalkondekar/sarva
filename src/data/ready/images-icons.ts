import type { ReadyInfo } from '../ready.ts';
import { images } from './images-filters.ts';

const tools: Record<string, ReadyInfo> = {
  'favicon-generator': { impl: 'favicon-generator', accepts: images, icon: 'M4 4h16v16H4zM9 9h6v6H9z', description: 'Make a full favicon set from an image: favicon.ico, PNG sizes, the Apple icon, a web manifest and the HTML to paste.' },
  'text-favicon': { impl: 'text-favicon', icon: 'M4 4h16v16H4zM9 16l3-8 3 8M10 13h4', description: 'Make a favicon from letters or an emoji on a coloured shape, with every size and file a site needs.' },
  'app-icon-generator': { impl: 'app-icon-generator', accepts: images, icon: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM9 12h6M12 9v6', description: 'Turn one picture into icons for iPhone, iPad, Android and web apps, ready to drop into your project.' },
  'placeholder-image-generator': { impl: 'placeholder-image-generator', icon: 'M4 5h16v14H4zM4 5l16 14M20 5L4 19', description: 'Make placeholder images of any size and colour, as PNG, JPG, WebP or SVG, one or many at once.' },
};

export default tools;
