// Open-licence fonts that ship with Sarva (no font CDN), plus fonts the user brings.
// Each font's files are fetched only when a page asks for that font.

export type FontKind = 'sans' | 'serif' | 'display' | 'mono';
export const KINDS: { value: FontKind; label: string }[] = [
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'display', label: 'Display' },
  { value: 'mono', label: 'Mono' },
];

export interface Font {
  id: string;
  /** The font's own name, as Google Fonts and most sites call it. */
  name: string;
  /** The family this page uses for the bundled files. */
  family: string;
  kind: FontKind | 'yours';
  min: number;
  max: number;
  /** Real italic letters. */
  italic: boolean;
  /** Fixed weights, for fonts that are not variable. */
  weights?: number[];
  /** npm package for self-hosting; empty for the user's own fonts. */
  pkg: string;
  load: () => Promise<unknown>;
}

const FALLBACK: Record<Font['kind'], string> = {
  sans: 'system-ui, sans-serif',
  serif: 'Georgia, serif',
  display: 'system-ui, sans-serif',
  mono: 'ui-monospace, monospace',
  yours: 'sans-serif',
};

// Font stylesheets are imported as text and added to the page. (Importing .css files directly from
// code works on the dev server, but the production build dropped those files, so fonts failed to load.)
const css = (p: Promise<{ default: string }>) =>
  p.then((m) => {
    const el = document.createElement('style');
    el.textContent = m.default;
    document.head.append(el);
  });
const v = (id: string, name: string, kind: FontKind, min: number, max: number, italic: boolean, load: () => Promise<unknown>): Font => ({ id, name, family: `${name} Variable`, kind, min, max, italic, pkg: `@fontsource-variable/${id}`, load });
const s = (id: string, name: string, kind: FontKind, weights: number[], italic: boolean, load: () => Promise<unknown>): Font => ({ id, name, family: name, kind, min: weights[0], max: weights[weights.length - 1], italic, weights, pkg: `@fontsource/${id}`, load });

// Vite needs each import written out in full.
export const FONTS: Font[] = [
  v('inter', 'Inter', 'sans', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/inter/wght.css?inline')), css(import('@fontsource-variable/inter/wght-italic.css?inline'))])),
  v('roboto', 'Roboto', 'sans', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/roboto/wght.css?inline')), css(import('@fontsource-variable/roboto/wght-italic.css?inline'))])),
  v('open-sans', 'Open Sans', 'sans', 300, 800, true, () => Promise.all([css(import('@fontsource-variable/open-sans/wght.css?inline')), css(import('@fontsource-variable/open-sans/wght-italic.css?inline'))])),
  v('montserrat', 'Montserrat', 'sans', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/montserrat/wght.css?inline')), css(import('@fontsource-variable/montserrat/wght-italic.css?inline'))])),
  v('work-sans', 'Work Sans', 'sans', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/work-sans/wght.css?inline')), css(import('@fontsource-variable/work-sans/wght-italic.css?inline'))])),
  v('dm-sans', 'DM Sans', 'sans', 100, 1000, true, () => Promise.all([css(import('@fontsource-variable/dm-sans/wght.css?inline')), css(import('@fontsource-variable/dm-sans/wght-italic.css?inline'))])),
  v('plus-jakarta-sans', 'Plus Jakarta Sans', 'sans', 200, 800, true, () => Promise.all([css(import('@fontsource-variable/plus-jakarta-sans/wght.css?inline')), css(import('@fontsource-variable/plus-jakarta-sans/wght-italic.css?inline'))])),
  v('manrope', 'Manrope', 'sans', 200, 800, false, () => css(import('@fontsource-variable/manrope/wght.css?inline'))),
  v('raleway', 'Raleway', 'sans', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/raleway/wght.css?inline')), css(import('@fontsource-variable/raleway/wght-italic.css?inline'))])),
  v('nunito', 'Nunito', 'sans', 200, 1000, true, () => Promise.all([css(import('@fontsource-variable/nunito/wght.css?inline')), css(import('@fontsource-variable/nunito/wght-italic.css?inline'))])),
  v('outfit', 'Outfit', 'sans', 100, 900, false, () => css(import('@fontsource-variable/outfit/wght.css?inline'))),
  v('space-grotesk', 'Space Grotesk', 'sans', 300, 700, false, () => css(import('@fontsource-variable/space-grotesk/wght.css?inline'))),
  v('playfair-display', 'Playfair Display', 'serif', 400, 900, true, () => Promise.all([css(import('@fontsource-variable/playfair-display/wght.css?inline')), css(import('@fontsource-variable/playfair-display/wght-italic.css?inline'))])),
  v('lora', 'Lora', 'serif', 400, 700, true, () => Promise.all([css(import('@fontsource-variable/lora/wght.css?inline')), css(import('@fontsource-variable/lora/wght-italic.css?inline'))])),
  v('merriweather', 'Merriweather', 'serif', 300, 900, true, () => Promise.all([css(import('@fontsource-variable/merriweather/wght.css?inline')), css(import('@fontsource-variable/merriweather/wght-italic.css?inline'))])),
  v('source-serif-4', 'Source Serif 4', 'serif', 200, 900, true, () => Promise.all([css(import('@fontsource-variable/source-serif-4/wght.css?inline')), css(import('@fontsource-variable/source-serif-4/wght-italic.css?inline'))])),
  v('fraunces', 'Fraunces', 'serif', 100, 900, true, () => Promise.all([css(import('@fontsource-variable/fraunces/wght.css?inline')), css(import('@fontsource-variable/fraunces/wght-italic.css?inline'))])),
  v('eb-garamond', 'EB Garamond', 'serif', 400, 800, true, () => Promise.all([css(import('@fontsource-variable/eb-garamond/wght.css?inline')), css(import('@fontsource-variable/eb-garamond/wght-italic.css?inline'))])),
  v('crimson-pro', 'Crimson Pro', 'serif', 200, 900, true, () => Promise.all([css(import('@fontsource-variable/crimson-pro/wght.css?inline')), css(import('@fontsource-variable/crimson-pro/wght-italic.css?inline'))])),
  s('libre-baskerville', 'Libre Baskerville', 'serif', [400, 500, 600, 700], true, () => Promise.all([css(import('@fontsource/libre-baskerville/400.css?inline')), css(import('@fontsource/libre-baskerville/500.css?inline')), css(import('@fontsource/libre-baskerville/600.css?inline')), css(import('@fontsource/libre-baskerville/700.css?inline')), css(import('@fontsource/libre-baskerville/400-italic.css?inline'))])),
  v('oswald', 'Oswald', 'display', 200, 700, false, () => css(import('@fontsource-variable/oswald/wght.css?inline'))),
  s('bebas-neue', 'Bebas Neue', 'display', [400], false, () => css(import('@fontsource/bebas-neue/400.css?inline'))),
  s('dm-serif-display', 'DM Serif Display', 'display', [400], true, () => Promise.all([css(import('@fontsource/dm-serif-display/400.css?inline')), css(import('@fontsource/dm-serif-display/400-italic.css?inline'))])),
  v('jetbrains-mono', 'JetBrains Mono', 'mono', 100, 800, true, () => Promise.all([css(import('@fontsource-variable/jetbrains-mono/wght.css?inline')), css(import('@fontsource-variable/jetbrains-mono/wght-italic.css?inline'))])),
  v('fira-code', 'Fira Code', 'mono', 300, 700, false, () => css(import('@fontsource-variable/fira-code/wght.css?inline'))),
  s('ibm-plex-mono', 'IBM Plex Mono', 'mono', [400, 500, 600, 700], true, () => Promise.all([css(import('@fontsource/ibm-plex-mono/400.css?inline')), css(import('@fontsource/ibm-plex-mono/500.css?inline')), css(import('@fontsource/ibm-plex-mono/600.css?inline')), css(import('@fontsource/ibm-plex-mono/700.css?inline')), css(import('@fontsource/ibm-plex-mono/400-italic.css?inline'))])),
];

export const fontById = (id: string, extra: Font[] = []) => FONTS.find((f) => f.id === id) ?? extra.find((f) => f.id === id);

const q = (name: string) => (/^[\w-]+$/.test(name) && !/^\d/.test(name) ? name : `'${name.replace(/'/g, "\\'")}'`);

/** The font-family value to put in a site's CSS. bundled = the names the npm packages register. */
export const stack = (f: Font, bundled = false) => `${q(bundled ? f.family : f.name)}, ${FALLBACK[f.kind]}`;
/** The family this page draws with. */
export const live = (f: Font) => `${q(f.family)}, ${FALLBACK[f.kind]}`;

const ready = new Map<string, Promise<void>>();
/** Fetch a bundled font's files and wait until the browser can draw it. */
export function ensure(f: Font): Promise<void> {
  if (f.kind === 'yours') return Promise.resolve();
  let p = ready.get(f.id);
  if (!p) {
    p = f
      .load()
      .then(() => document.fonts.load(`${f.weights?.[0] ?? 400} 16px ${q(f.family)}`))
      .then(() => undefined)
      .catch(() => undefined);
    ready.set(f.id, p);
  }
  return p;
}

/** A Google Fonts link that serves the same font (for sites that don't self-host). */
export function googleUrl(fonts: Font[]): string {
  const fams = fonts
    .filter((f) => f.kind !== 'yours')
    .filter((f, i, a) => a.findIndex((g) => g.id === f.id) === i)
    .map((f) => {
      const name = f.name.replace(/ /g, '+');
      const w = f.weights ? (f.weights.length > 1 ? f.weights.join(';') : '') : `${f.min}..${f.max}`;
      if (!w) return `family=${name}${f.italic ? ':ital@0;1' : ''}`;
      if (!f.italic) return `family=${name}:wght@${w}`;
      const ws = f.weights ? f.weights : [w];
      return `family=${name}:ital,wght@${[...ws.map((x) => `0,${x}`), ...ws.map((x) => `1,${x}`)].join(';')}`;
    });
  return `https://fonts.googleapis.com/css2?${fams.join('&')}&display=swap`;
}

const FONT_EXT = /\.(ttf|otf|woff2?)$/i;
export const isFontFile = (f: File) => FONT_EXT.test(f.name) || /^font\//.test(f.type);

let n = 0;
/** Load a font file from the user's device. It stays on the device. */
export async function addFontFile(file: File): Promise<Font> {
  const name = file.name.replace(FONT_EXT, '').replace(/[-_]+/g, ' ').trim() || 'Your font';
  const family = `Sarva User ${++n}`;
  const face = new FontFace(family, await file.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  return { id: `file-${n}`, name, family, kind: 'yours', min: 400, max: 400, italic: false, weights: [400], pkg: '', load: async () => {} };
}

interface LocalFontData {
  family: string;
  style: string;
}
/** Fonts installed on this computer (Chrome and Edge, after the user agrees). */
export async function installedFonts(): Promise<Font[] | null> {
  const w = window as unknown as { queryLocalFonts?: () => Promise<LocalFontData[]> };
  if (!w.queryLocalFonts) return null;
  const list = await w.queryLocalFonts();
  const fams = [...new Set(list.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  return fams.map((fam) => ({ id: `local-${fam}`, name: fam, family: fam, kind: 'yours', min: 100, max: 900, italic: true, pkg: '', load: async () => {} }));
}
export const canListInstalled = () => typeof window !== 'undefined' && 'queryLocalFonts' in window;
