import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const play = 'M4 4h16v16H4zM9 9l-2 3 2 3M15 9l2 3-2 3';

const tools: Record<string, ReadyInfo> = {
  'html-playground': t('web-playground', 'Write HTML, CSS and JavaScript side by side and see the page update as you type, with its console underneath. Sealed off from this site.', play),
  'css-playground': t('web-playground', 'Try out CSS on a live page: layouts, colours, animations. Edit the markup too, and check phone and tablet widths.', play),
  'javascript-playground': t('javascript-playground', 'Run JavaScript in your browser and see console.log, tables and errors with line numbers. Top-level await works; endless loops are stopped.', play),
  'code-to-image': t('code-to-image', 'Turn code into a sharp image for slides and posts: 22 languages coloured like VS Code, 9 themes, window frames, marked lines. PNG or straight to the clipboard.', 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5'),
};

export default tools;
