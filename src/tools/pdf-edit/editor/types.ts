// Objects placed on pages by the PDF editors. All positions are in PDF points,
// measured from the top-left corner of the page as the reader sees it
// (after the page's own rotation), y going down.

export type Tool =
  | 'select'
  | 'text'
  | 'image'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'pen'
  | 'highlight'
  | 'underline'
  | 'strike'
  | 'whiteout'
  | 'note'
  | 'redact';

export type BoxType = 'rect' | 'ellipse' | 'whiteout' | 'highlight' | 'underline' | 'strike' | 'redact';

interface Base {
  id: string;
  /** Key of the page the object sits on. */
  page: string;
}

export interface TextObj extends Base {
  type: 'text';
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
}
export interface ImageObj extends Base {
  type: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  /** PNG or JPEG data URL. */
  src: string;
  opacity: number;
}
export interface BoxObj extends Base {
  type: BoxType;
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string;
  fill: string | null;
  width: number;
  opacity: number;
}
export interface LineObj extends Base {
  type: 'line' | 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  width: number;
  opacity: number;
}
export interface PenObj extends Base {
  type: 'pen';
  points: [number, number][];
  stroke: string;
  width: number;
  opacity: number;
}
export interface NoteObj extends Base {
  type: 'note';
  x: number;
  y: number;
  text: string;
  color: string;
}

export type Obj = TextObj | ImageObj | BoxObj | LineObj | PenObj | NoteObj;

export interface PageEntry {
  key: string;
  /** Index into the editor's sources; -1 is a blank page. */
  src: number;
  /** 0-based page in that source. */
  index: number;
  /** Extra clockwise turn added in the editor. */
  rotate: number;
  /** Visible size in points (after rotation). */
  w: number;
  h: number;
}

export interface Style {
  color: string;
  fill: string | null;
  width: number;
  opacity: number;
  size: number;
  bold: boolean;
  italic: boolean;
  highlight: string;
}

export const NOTE_SIZE = 22;
export const LINE_HEIGHT = 1.25;
/** Distance from the top of a text line box to the baseline, in em, for Noto Sans at 1.25 line height. */
export const BASELINE = 1.013;

export function bbox(o: Obj, measure: (o: TextObj) => { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  switch (o.type) {
    case 'text': {
      const m = measure(o);
      return { x: o.x, y: o.y, w: m.w, h: m.h };
    }
    case 'line':
    case 'arrow':
      return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
    case 'pen': {
      const xs = o.points.map((p) => p[0]);
      const ys = o.points.map((p) => p[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case 'note':
      return { x: o.x, y: o.y, w: NOTE_SIZE, h: NOTE_SIZE };
    default:
      return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
}

export function moveObj(o: Obj, dx: number, dy: number): Obj {
  switch (o.type) {
    case 'line':
    case 'arrow':
      return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
    case 'pen':
      return { ...o, points: o.points.map(([x, y]) => [x + dx, y + dy] as [number, number]) };
    default:
      return { ...o, x: o.x + dx, y: o.y + dy };
  }
}

let n = 0;
export const newId = () => `o${Date.now().toString(36)}${(n += 1)}`;
