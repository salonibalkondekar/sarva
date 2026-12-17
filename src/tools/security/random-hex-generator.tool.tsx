import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { randomBytes, toHex } from '../../lib/security/random.ts';

interface S {
  count: number;
  digits: number;
  style: 'plain' | '0x' | 'colon' | 'space' | 'colour';
  upper: boolean;
  unique: boolean;
}

const digitsOf = (s: S) => (s.style === 'colour' ? 6 : s.style === 'colon' || s.style === 'space' ? s.digits + (s.digits % 2) : s.digits);

function make(s: S): string {
  const n = digitsOf(s);
  let h = toHex(randomBytes(Math.ceil(n / 2))).slice(0, n);
  if (s.upper) h = h.toUpperCase();
  if (s.style === '0x') return `0x${h}`;
  if (s.style === 'colour') return `#${h}`;
  if (s.style === 'colon' || s.style === 'space') return h.match(/../g)!.join(s.style === 'colon' ? ':' : ' ');
  return h;
}

export default function RandomHexGenerator() {
  return (
    <GenTool<S>
      id="random-hex"
      initial={{ count: 10, digits: 32, style: 'plain', upper: false, unique: true }}
      make={make}
      bits={(s) => digitsOf(s) * 4}
      distinct={(s) => (s.unique ? Math.min(Number.MAX_SAFE_INTEGER, 16 ** digitsOf(s)) : Infinity)}
      saveName="random-hex.txt"
      maxCount={10000}
      long
      panel={({ s, set }) => (
        <>
          <Segmented
            label="Style"
            name="style"
            columns={3}
            value={s.style}
            onChange={(style) => set({ style })}
            options={[
              { value: 'plain', label: 'Plain' },
              { value: '0x', label: '0x…' },
              { value: 'colour', label: '#Colour' },
              { value: 'colon', label: 'aa:bb' },
              { value: 'space', label: 'aa bb' },
            ]}
          />
          {s.style !== 'colour' && <Slider label="Length" value={s.digits} min={1} max={256} onChange={(digits) => set({ digits })} format={(v) => `${v} digits · ${Math.ceil(v / 2)} bytes`} />}
          <Check label="Capital letters" checked={s.upper} onChange={(upper) => set({ upper })} />
          <Check label="No value twice" checked={s.unique} onChange={(unique) => set({ unique })} />
        </>
      )}
    />
  );
}
