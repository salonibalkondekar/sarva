// Blowfish starts from the fractional hex digits of pi: 18 words for P and 4 × 256 words for the S-boxes.
// This computes them exactly (Machin's formula with BigInt) rather than copying a table by hand.
import { writeFileSync } from 'node:fs';
const WORDS = 18 + 4 * 256;
const HEX = WORDS * 8;
const GUARD = 64n;
const BITS = BigInt(HEX * 4) + GUARD;
const ONE = 1n << BITS;
function arctanInv(x) {
  // atan(1/x) = sum (-1)^k / ((2k+1) x^(2k+1)), scaled by 2^BITS
  const x2 = x * x;
  let term = ONE / x;
  let sum = term;
  let k = 1n;
  for (let sign = -1n; term !== 0n; sign = -sign, k += 2n) {
    term /= x2;
    sum += (sign * term) / (k + 2n);
    if (k > 1n << 40n) break;
  }
  return sum;
}
const pi = 16n * arctanInv(5n) - 4n * arctanInv(239n);
const frac = (pi - 3n * ONE) >> GUARD;
const hex = frac.toString(16).padStart(HEX, '0').slice(0, HEX);
if (!hex.startsWith('243f6a8885a308d313198a2e03707344') || hex.slice(18 * 8, 18 * 8 + 8) !== 'd1310ba6' || hex.slice(-8) !== '3ac372e6') throw new Error('pi digits do not match the published Blowfish constants');
writeFileSync(new URL('../src/lib/security/blowfish-pi.ts', import.meta.url), `// Fractional hex digits of pi: Blowfish's starting P-array (18 words) and S-boxes (4 × 256 words).\n// Made by scripts/make-blowfish-pi.mjs and checked against the published first and last words.\nexport const PI_HEX = '${hex}';\n`);
console.log('ok', hex.slice(0, 16), '…', hex.slice(-8));
