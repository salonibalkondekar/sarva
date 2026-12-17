import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider, TextField } from '../../ui/fields.tsx';
import GenTool, { Chips } from './gen.tsx';
import { countWithEach, log2Big, pickFrom, randBelow, randomString } from '../../lib/security/random.ts';

type Group = 'upper' | 'lower' | 'digits' | 'symbols';
interface S {
  count: number;
  style: 'random' | 'say';
  length: number;
  parts: number;
  groups: Group[];
  symbols: string;
  lookAlikes: boolean;
  each: boolean;
  never: string;
}

const BASE: Record<Group, string> = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  symbols: '',
};
const LOOK_ALIKE = new Set([...'Il1|O0o`\'"']);
const GROUPS: { key: Group; label: string }[] = [
  { key: 'upper', label: 'A–Z' },
  { key: 'lower', label: 'a–z' },
  { key: 'digits', label: '0–9' },
  { key: 'symbols', label: '!#$' },
];

/** The characters each chosen group may use, after look-alikes and "never use" are taken out. No character is in two groups. */
function charSets(s: S): string[] {
  const used = new Set<string>();
  const never = new Set([...s.never]);
  const out: string[] = [];
  for (const g of GROUPS.map((x) => x.key)) {
    if (!s.groups.includes(g)) continue;
    const src = g === 'symbols' ? s.symbols : BASE[g];
    let set = '';
    for (const c of src) {
      if (/\s/.test(c) || used.has(c) || never.has(c) || (s.lookAlikes && LOOK_ALIKE.has(c))) continue;
      used.add(c);
      set += c;
    }
    out.push(set);
  }
  return out;
}

const CONS = 'bcdfghjkmnprstvwxz';
const VOW = 'aeiou';

function sayable(s: S): string {
  const parts: string[] = [];
  for (let i = 0; i < s.parts; i++) {
    let w = pickFrom(CONS) + pickFrom(VOW) + pickFrom(CONS) + pickFrom(VOW);
    if (s.groups.includes('upper')) w = w[0].toUpperCase() + w.slice(1);
    parts.push(w);
  }
  if (s.groups.includes('digits')) {
    const k = randBelow(parts.length);
    parts[k] += String(randBelow(10));
  }
  return parts.join('-');
}

function make(s: S): string {
  if (s.style === 'say') return sayable(s);
  const sets = charSets(s);
  const all = sets.join('');
  for (;;) {
    const pw = randomString(all, s.length);
    if (!s.each || sets.every((set) => [...set].some((c) => pw.includes(c)))) return pw;
  }
}

function bits(s: S): number {
  if (s.style === 'say') {
    const part = Math.log2(CONS.length ** 2 * VOW.length ** 2);
    return s.parts * part + (s.groups.includes('digits') ? Math.log2(10 * s.parts) : 0);
  }
  const sizes = charSets(s).map((x) => [...x].length);
  if (s.each) return log2Big(countWithEach(sizes, s.length));
  return s.length * Math.log2(sizes.reduce((a, b) => a + b, 0));
}

function problem(s: S): string | null {
  if (s.style === 'say') return null;
  if (!s.groups.length) return 'Pick at least one group of characters.';
  const sets = charSets(s);
  if (sets.some((x) => !x.length)) return 'One of the chosen groups has no characters left. Add some symbols, or take characters out of "Never use".';
  if (s.each && s.length < sets.length) return `A password that uses all ${sets.length} groups needs at least ${sets.length} characters.`;
  return null;
}

export default function PasswordGenerator() {
  return (
    <GenTool<S>
      id="password"
      initial={{ count: 1, style: 'random', length: 20, parts: 4, groups: ['upper', 'lower', 'digits', 'symbols'], symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~', lookAlikes: false, each: true, never: '' }}
      make={make}
      bits={bits}
      problem={problem}
      saveName="passwords.txt"
      panel={({ s, set }) => (
        <>
          <Segmented label="Style" name="style" value={s.style} onChange={(style) => set({ style })} options={[{ value: 'random', label: 'Random' }, { value: 'say', label: 'Easy to say' }]} />
          {s.style === 'random' ? (
            <Slider label="Length" value={s.length} min={4} max={128} onChange={(length) => set({ length })} format={(v) => `${v} characters`} />
          ) : (
            <Slider label="Parts" value={s.parts} min={2} max={10} onChange={(parts) => set({ parts })} format={(v) => `${v} parts`} />
          )}
          <Chips
            label="Use"
            items={s.style === 'random' ? GROUPS : GROUPS.filter((g) => g.key === 'upper' || g.key === 'digits').map((g) => ({ ...g, label: g.key === 'upper' ? 'Capitals' : 'A digit' }))}
            on={(k) => s.groups.includes(k)}
            toggle={(k) => set({ groups: s.groups.includes(k) ? s.groups.filter((g) => g !== k) : [...s.groups, k] })}
          />
          {s.style === 'random' && (
            <>
              {s.groups.includes('symbols') && <TextField label="Symbols to use" value={s.symbols} onChange={(symbols) => set({ symbols })} />}
              <Check label="Leave out look-alikes" hint="No I, l, 1, O, 0, o or quote marks" checked={s.lookAlikes} onChange={(lookAlikes) => set({ lookAlikes })} />
              <Check label="Use every chosen group" checked={s.each} onChange={(each) => set({ each })} />
              <TextField label="Never use" value={s.never} placeholder="e.g. <>&" onChange={(never) => set({ never })} />
            </>
          )}
        </>
      )}
    />
  );
}
