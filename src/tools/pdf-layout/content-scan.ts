// A small reader for PDF page content streams: enough to follow the
// graphics state (q, Q, cm) and find where each image is drawn (Do).

export type Operand = number | { name: string } | null;

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);

export function scanContent(bytes: Uint8Array, onOp: (op: string, args: Operand[]) => void) {
  const n = bytes.length;
  let i = 0;
  let args: Operand[] = [];
  const dec = new TextDecoder('latin1');
  while (i < n) {
    const c = bytes[i];
    if (WS.has(c)) {
      i += 1;
    } else if (c === 37) {
      // % comment
      while (i < n && bytes[i] !== 10 && bytes[i] !== 13) i += 1;
    } else if (c === 40) {
      // (string) with nesting and escapes
      let depth = 1;
      i += 1;
      while (i < n && depth) {
        if (bytes[i] === 92) i += 2;
        else {
          if (bytes[i] === 40) depth += 1;
          else if (bytes[i] === 41) depth -= 1;
          i += 1;
        }
      }
      args.push(null);
    } else if (c === 60 && bytes[i + 1] === 60) {
      // << dict >> (only in inline image / marked content args)
      let depth = 1;
      i += 2;
      while (i < n && depth) {
        if (bytes[i] === 60 && bytes[i + 1] === 60) {
          depth += 1;
          i += 2;
        } else if (bytes[i] === 62 && bytes[i + 1] === 62) {
          depth -= 1;
          i += 2;
        } else if (bytes[i] === 40) {
          let d = 1;
          i += 1;
          while (i < n && d) {
            if (bytes[i] === 92) i += 2;
            else {
              if (bytes[i] === 40) d += 1;
              else if (bytes[i] === 41) d -= 1;
              i += 1;
            }
          }
        } else i += 1;
      }
      args.push(null);
    } else if (c === 60) {
      while (i < n && bytes[i] !== 62) i += 1;
      i += 1;
      args.push(null);
    } else if (c === 91 || c === 93 || c === 123 || c === 125 || c === 62) {
      i += 1; // arrays are treated as loose operands; TJ arrays only hold strings and numbers
    } else if (c === 47) {
      let j = i + 1;
      while (j < n && !WS.has(bytes[j]) && !DELIM.has(bytes[j])) j += 1;
      args.push({ name: dec.decode(bytes.subarray(i + 1, j)) });
      i = j;
    } else {
      let j = i;
      while (j < n && !WS.has(bytes[j]) && !DELIM.has(bytes[j])) j += 1;
      if (j === i) j += 1;
      const tok = dec.decode(bytes.subarray(i, j));
      i = j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) {
        args.push(parseFloat(tok));
        continue;
      }
      if (tok === 'ID') {
        // Inline image data: skip to "EI" standing alone.
        i += 1;
        while (i < n - 2 && !(WS.has(bytes[i - 1]) && bytes[i] === 69 && bytes[i + 1] === 73 && (i + 2 >= n || WS.has(bytes[i + 2])))) i += 1;
        i += 2;
        args = [];
        continue;
      }
      onOp(tok, args);
      args = [];
    }
  }
}

export type Matrix = [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** m1 × m2 in PDF order (apply m1, then m2). */
export function mul(m1: Matrix, m2: Matrix): Matrix {
  const [a, b, c, d, e, f] = m1;
  const [A, B, C, D, E, F] = m2;
  return [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F];
}
