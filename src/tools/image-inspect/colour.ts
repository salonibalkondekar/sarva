export type RGB = [number, number, number];

const h2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');
export const hex = ([r, g, b]: RGB) => `#${h2(r)}${h2(g)}${h2(b)}`;
export const rgbText = ([r, g, b]: RGB) => `rgb(${r}, ${g}, ${b})`;

export function hsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
export const hslText = (c: RGB) => { const [h, s, l] = hsl(c); return `hsl(${h}, ${s}%, ${l}%)`; };

/** Black or white, whichever reads better on this colour. */
export const inkOn = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b > 150 ? '#111' : '#fff');

export { copyText } from '../../lib/clipboard.ts';
