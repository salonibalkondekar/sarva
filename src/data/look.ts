import { blurbs } from './blurbs.ts';
// How categories look: each has its own hue (used for its icon tiles, banners and drop boxes),
// and a few tools shown first in the sidebar.
import { categories, readyTools, type Tool } from './registry.ts';

/** OKLCH hue per category. */
export const categoryHue: Record<string, number> = {
  pdf: 22,
  images: 268,
  text: 88,
  media: 205,
  data: 150,
  files: 175,
  security: 240,
  utilities: 55,
  business: 35,
  social: 350,
  developer: 295,
  design: 325,
};
export const hueStyle = (category: string) => `--h:${categoryHue[category] ?? 175}`;

const FEATURED: Record<string, string[]> = {
  pdf: ['pdf-editor', 'merge-pdf', 'compress-pdf'],
  images: ['image-converter', 'image-compressor', 'photo-editor'],
  text: ['word-counter', 'markdown-editor', 'text-diff'],
  media: ['video-converter', 'compress-video', 'mp4-to-mp3'],
  data: ['csv-studio', 'excel-to-csv', 'json-formatter'],
  files: ['zip-extractor', 'zip-creator', 'file-inspector'],
  security: ['password-generator', 'encrypt-file', 'exif-remover'],
  utilities: ['unit-converter', 'emi-calculator', 'percentage-calculator'],
  business: ['invoice-generator', 'gst-invoice-generator', 'receipt-generator'],
  social: ['social-image-maker', 'caption-formatter', 'youtube-thumbnail-image'],
  developer: ['json-formatter', 'base64-encoder', 'regex-tester'],
  design: ['color-picker', 'gradient-generator', 'svg-viewer'],
};

/** The first few built tools of a category, featured ones first. */
export function featured(categoryId: string, n = 3): Tool[] {
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return [];
  const built = cat.tools.filter((t) => t.ready);
  const picks = (FEATURED[categoryId] ?? []).map((s) => built.find((t) => t.slug === s)).filter((t): t is Tool => !!t);
  return [...picks, ...built.filter((t) => !picks.includes(t))].slice(0, n);
}

/** Home page "Start here" list. */
const START = ['pdf-editor', 'merge-pdf', 'compress-pdf', 'pdf-to-word', 'image-converter', 'image-compressor', 'video-converter', 'mp4-to-mp3', 'invoice-generator', 'password-generator'];
export const startHere: Tool[] = START.map((s) => readyTools.find((t) => t.slug === s)).filter((t): t is Tool => !!t);

/** Short names for the sidebar, so no name is cut off. */
const SHORT_NAME: Record<string, string> = { data: 'Data', files: 'Files', security: 'Security', utilities: 'Utilities', social: 'Social' };
export const shortName = (id: string, name: string) => SHORT_NAME[id] ?? name;

/** First sentence of a tool's description. */
/** The one-line text cards show under a tool's name (the full description stays for search engines). */
export const short = (t: Tool) => blurbs[t.slug] ?? (t.ready ? t.ready.description.split('. ')[0].replace(/\.$/, '') + '.' : '');

// ---------- home page sections

export type SectionLayout = 'row' | 'panel' | 'pair' | 'side' | 'tiles' | 'privacy';
export interface SectionPlan {
  id: string;
  title: string;
  layout: SectionLayout;
  /** Tools with a picture, in order. */
  featured: string[];
}
/** One section per category, each laid out a little differently. */
export const SECTIONS: SectionPlan[] = [
  { id: 'pdf', title: 'PDF tools', layout: 'panel', featured: ['pdf-editor', 'merge-pdf', 'compress-pdf'] },
  { id: 'images', title: 'Image tools', layout: 'row', featured: ['image-converter', 'image-compressor', 'photo-editor'] },
  { id: 'data', title: 'Data tools', layout: 'pair', featured: ['csv-studio', 'json-formatter'] },
  { id: 'developer', title: 'Developer tools', layout: 'side', featured: ['base64-encoder'] },
  { id: 'text', title: 'Text tools', layout: 'row', featured: ['word-counter', 'markdown-editor', 'text-diff'] },
  { id: 'design', title: 'Design tools', layout: 'pair', featured: ['palette-generator', 'gradient-generator'] },
  { id: 'media', title: 'Audio & video', layout: 'pair', featured: ['video-converter', 'mp4-to-mp3'] },
  { id: 'files', title: 'File tools', layout: 'tiles', featured: [] },
  { id: 'utilities', title: 'Calculators', layout: 'side', featured: ['unit-converter'] },
  { id: 'business', title: 'Business tools', layout: 'pair', featured: ['invoice-generator', 'gst-invoice-generator'] },
  { id: 'social', title: 'Social media', layout: 'row', featured: ['social-image-maker', 'caption-formatter', 'youtube-thumbnail-image'] },
  { id: 'security', title: 'Your files stay yours.', layout: 'privacy', featured: ['exif-remover', 'encrypt-file', 'text-redactor', 'password-generator', 'file-hash', 'decrypt-file'] },
];

/** One-click jobs people come for. */
export const COMMON_TASKS = ['heic-to-jpg', 'jpg-to-png', 'png-to-jpg', 'webp-to-jpg', 'pdf-to-jpg', 'word-to-pdf', 'sign-pdf', 'protect-pdf', 'excel-to-csv', 'compress-video-for-whatsapp', 'mp4-to-mp3', 'exif-remover'];

/** Home page "Popular tools": our own pick of everyday tools, in this order (Sarva does not count visits). */
const POPULAR = [
  'merge-pdf', 'compress-pdf', 'image-compressor', 'photo-editor', 'pdf-to-word', 'word-to-pdf', 'pdf-to-jpg', 'remove-background',
  'pdf-editor', 'sign-pdf', 'image-resizer', 'split-pdf', 'video-converter', 'mp4-to-mp3', 'qr-code-generator', 'password-generator',
  'json-formatter', 'word-counter', 'invoice-generator', 'csv-studio',
];
export const popular: Tool[] = POPULAR.map((s) => readyTools.find((t) => t.slug === s)).filter((t): t is Tool => !!t);
