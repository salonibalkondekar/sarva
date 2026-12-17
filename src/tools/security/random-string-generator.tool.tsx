import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider, TextField } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { randomString } from '../../lib/security/random.ts';

type Set_ = 'Aa0' | 'a0' | 'A0' | 'Aa' | '0' | 'custom';
interface S {
  count: number;
  length: number;
  set: Set_;
  custom: string;
  group: number;
  prefix: string;
  suffix: string;
  unique: boolean;
}

const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LO = 'abcdefghijklmnopqrstuvwxyz';
const DI = '0123456789';
const SETS: Record<Exclude<Set_, 'custom'>, string> = { Aa0: UP + LO + DI, a0: LO + DI, A0: UP + DI, Aa: UP + LO, '0': DI };

const chars = (s: S) => (s.set === 'custom' ? [...new Set([...s.custom.replace(/\s/g, '')])].join('') : SETS[s.set]);

function make(s: S): string {
  let v = randomString(chars(s), s.length);
  if (s.group) v = v.match(new RegExp(`.{1,${s.group}}`, 'gu'))!.join('-');
  return s.prefix + v + s.suffix;
}

const possible = (s: S) => Math.min(Number.MAX_SAFE_INTEGER, [...chars(s)].length ** s.length);

export default function RandomStringGenerator() {
  return (
    <GenTool<S>
      id="random-string"
      initial={{ count: 10, length: 16, set: 'Aa0', custom: '', group: 0, prefix: '', suffix: '', unique: true }}
      make={make}
      bits={(s) => s.length * Math.log2([...chars(s)].length)}
      problem={(s) => (s.set === 'custom' && [...chars(s)].length < 2 ? 'Type at least two different characters to pick from.' : null)}
      distinct={(s) => (s.unique ? possible(s) : Infinity)}
      saveName="random-strings.txt"
      maxCount={10000}
      panel={({ s, set }) => (
        <>
          <Slider label="Length" value={s.length} min={1} max={256} onChange={(length) => set({ length })} format={(v) => `${v} characters`} />
          <Segmented
            label="Characters"
            name="set"
            columns={3}
            value={s.set}
            onChange={(v) => set({ set: v })}
            options={[
              { value: 'Aa0', label: 'Aa 0–9' },
              { value: 'a0', label: 'a 0–9' },
              { value: 'A0', label: 'A 0–9' },
              { value: 'Aa', label: 'Aa' },
              { value: '0', label: '0–9' },
              { value: 'custom', label: 'My own' },
            ]}
          />
          {s.set === 'custom' && <TextField label="Pick from" value={s.custom} placeholder="e.g. ABCDEF0123456789" onChange={(custom) => set({ custom })} />}
          <Segmented label="Split with dashes every" name="group" columns={4} value={s.group} onChange={(group) => set({ group })} options={[{ value: 0, label: 'Never' }, { value: 4, label: '4' }, { value: 5, label: '5' }, { value: 8, label: '8' }]} />
          <div className="grid grid-cols-2 gap-2">
            <TextField label="Start with" value={s.prefix} onChange={(prefix) => set({ prefix })} />
            <TextField label="End with" value={s.suffix} onChange={(suffix) => set({ suffix })} />
          </div>
          <Check label="No value twice" checked={s.unique} onChange={(unique) => set({ unique })} />
        </>
      )}
    />
  );
}
