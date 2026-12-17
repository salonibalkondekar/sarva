import { parseJson, type JNode } from '../../lib/data/jsonparse.ts';
import { where } from '../data-json/shared.tsx';

export { IndentField, indentOf, JSON_KEY, JSON_PLACEHOLDER, type Indent } from '../data-json/shared.tsx';

/** Reads JSON, mending comments, trailing commas and the like; or says plainly what is wrong. */
export function readNode(text: string): { node: JNode; mended: number; lines: boolean } | { error: string } {
  const p = parseJson(text);
  const errors = p.issues.filter((i) => i.severity === 'error');
  const fatal = errors.find((i) => !i.fix);
  if (!p.node || fatal) return { error: fatal ? `${where(fatal)}: ${fatal.text}` : 'This is not JSON.' };
  return { node: p.node, mended: errors.length, lines: p.lines };
}

export const mendedNote = (n: number) => (n ? `${n} mistake${n === 1 ? '' : 's'} mended` : '');
export const kb = (s: string) => `${(new Blob([s]).size / 1024).toFixed(1)} KB`;
