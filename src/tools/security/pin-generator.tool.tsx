import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { randBelow } from '../../lib/security/random.ts';

interface S {
  count: number;
  length: number;
  avoid: boolean;
  noRepeat: boolean;
}

// PINs people pick most often (from published studies of leaked PIN sets).
const COMMON = new Set([
  '1234', '1111', '0000', '1212', '7777', '1004', '2000', '4444', '2222', '6969', '9999', '3333', '5555', '6666', '1122', '1313', '8888', '4321', '2001', '1010',
  '2580', '0852', '1379', '1397', '1793', '7931', '1357', '2468', '1470', '3690', '0987', '9876', '1998',
  '123456', '654321', '111111', '000000', '123123', '112233', '121212', '159753', '696969', '102030', '123321', '147258', '147852', '789456', '520520', '159357', '131313', '252525',
]);

/** True for PINs a guesser would try early: one digit, runs like 3456 or 9876, repeats like 1212 or 123123, common picks, and for 4 digits years and dates. */
export function easyToGuess(p: string): boolean {
  if (COMMON.has(p)) return true;
  const d = [...p].map(Number);
  const n = d.length;
  const step = (d[1] - d[0] + 10) % 10;
  if ((step === 0 || step === 1 || step === 9) && d.every((x, i) => i === 0 || (x - d[i - 1] + 10) % 10 === step)) return true;
  for (let period = 1; period <= n / 2; period++) {
    if (n % period === 0 && p === p.slice(0, period).repeat(n / period)) return true;
  }
  if (n === 4) {
    const v = Number(p);
    if (v >= 1940 && v <= 2039) return true;
    const a = Number(p.slice(0, 2));
    const b = Number(p.slice(2));
    if ((a >= 1 && a <= 12 && b >= 1 && b <= 31) || (b >= 1 && b <= 12 && a >= 1 && a <= 31)) return true;
  }
  if (n === 6) {
    // Two halves that mirror (123321) or a pair repeated (112233 is caught as common).
    if (p.slice(0, 3) === [...p.slice(3)].reverse().join('')) return true;
  }
  return false;
}

const ok = (p: string, s: S) => (!s.avoid || !easyToGuess(p)) && (!s.noRepeat || new Set(p).size === p.length);

function make(s: S): string {
  for (;;) {
    let p = '';
    for (let i = 0; i < s.length; i++) p += String(randBelow(10));
    if (ok(p, s)) return p;
  }
}

const counted = new Map<string, number>();
/** How many PINs the options allow: counted exactly up to 6 digits. */
function possible(s: S): number {
  const key = `${s.length}${s.avoid}${s.noRepeat}`;
  const hit = counted.get(key);
  if (hit !== undefined) return hit;
  let n: number;
  if (s.length <= 6) {
    n = 0;
    const max = 10 ** s.length;
    for (let i = 0; i < max; i++) if (ok(String(i).padStart(s.length, '0'), s)) n++;
  } else if (s.noRepeat) {
    n = 1;
    for (let i = 0; i < s.length; i++) n *= 10 - i;
  } else n = 10 ** s.length;
  counted.set(key, n);
  return n;
}

export default function PinGenerator() {
  return (
    <GenTool<S>
      id="pin"
      initial={{ count: 1, length: 6, avoid: true, noRepeat: false }}
      make={make}
      distinct={possible}
      info={(s) => {
        const n = possible(s);
        const odds = (k: number) => Math.round(n / k).toLocaleString('en');
        return (
          <>
            <p className="m-0"><span className="h-display text-xl font-semibold text-ink" data-possible>{n.toLocaleString('en')}</span> possible PINs with these options.</p>
            <p className="m-0 mt-1 text-[13px] text-muted">
              Someone allowed 3 tries has a 1 in {odds(3)} chance; with 10 tries, 1 in {odds(10)}. A PIN is only safe where wrong tries lock you out, like a phone or bank card. For anything else, use a password.
            </p>
          </>
        );
      }}
      problem={(s) => (s.noRepeat && s.length > 10 ? 'There are only 10 digits, so a PIN with no repeats can have at most 10.' : null)}
      saveName="pins.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Digits" name="length" columns={6} value={s.length} onChange={(length) => set({ length })} options={[4, 5, 6, 8, 10, 12].map((v) => ({ value: v, label: String(v) }))} />
          <Check label="Skip easy-to-guess PINs" hint="Runs like 3456, repeats like 1212, years, dates and well-known picks" checked={s.avoid} onChange={(avoid) => set({ avoid })} />
          <Check label="No digit twice" checked={s.noRepeat} onChange={(noRepeat) => set({ noRepeat })} />
        </>
      )}
    />
  );
}
