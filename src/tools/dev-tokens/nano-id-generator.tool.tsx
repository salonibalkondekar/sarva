import Segmented from '../../ui/Segmented.tsx';
import { NumberField, Slider } from '../../ui/fields.tsx';
import GenTool from '../security/gen.tsx';
import { collisionHours, NANO_ALPHABETS, nanoId } from '../../lib/dev/ids.ts';

type Set_ = keyof typeof NANO_ALPHABETS | 'custom';
interface S {
  count: number;
  size: number;
  set: Set_;
  custom: string;
  prefix: string;
  perHour: number;
}

const charsOf = (s: S) => [...new Set(s.set === 'custom' ? [...s.custom] : [...NANO_ALPHABETS[s.set].chars])].join('');

function span(hours: number): string {
  if (!Number.isFinite(hours) || hours > 1e19) return 'longer than the universe has existed, many times over';
  const units: [number, string][] = [
    [24 * 365.25 * 1e9, 'billion years'],
    [24 * 365.25 * 1e6, 'million years'],
    [24 * 365.25 * 1000, 'thousand years'],
    [24 * 365.25, 'years'],
    [24, 'days'],
    [1, 'hours'],
    [1 / 60, 'minutes'],
  ];
  for (const [u, name] of units) if (hours >= u) return `about ${Math.round(hours / u).toLocaleString('en')} ${name}`;
  return 'under a minute';
}

export default function NanoIdGenerator() {
  return (
    <GenTool<S>
      id="dev-nanoid"
      initial={{ count: 10, size: 21, set: 'url', custom: '', prefix: '', perHour: 1000 }}
      make={(s) => s.prefix + nanoId(charsOf(s), s.size)}
      bits={(s) => (charsOf(s).length > 1 ? s.size * Math.log2(charsOf(s).length) : null)}
      problem={(s) => (charsOf(s).length < 2 ? 'The alphabet needs at least two different characters.' : null)}
      saveName="nano-ids.txt"
      maxCount={10000}
      note={(s) => {
        const c = collisionHours(charsOf(s).length, s.size, Math.max(1, s.perHour));
        return (
          <span data-collision>
            Making {Math.max(1, s.perHour).toLocaleString('en')} an hour, a 1% chance of any repeat takes {span(c.hours)}.
          </span>
        );
      }}
      panel={({ s, set }) => (
        <>
          <Slider label="Length" value={s.size} min={4} max={64} onChange={(size) => set({ size })} format={(v) => `${v} characters`} />
          <Segmented
            label="Characters"
            name="nano-set"
            columns={2}
            value={s.set}
            onChange={(v) => set({ set: v })}
            options={[...Object.entries(NANO_ALPHABETS).map(([k, v]) => ({ value: k as Set_, label: v.name })), { value: 'custom', label: 'My own' }]}
          />
          {s.set === 'custom' && (
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Alphabet
              <input className="field font-mono" value={s.custom} spellCheck={false} placeholder="abcdef123456" onChange={(e) => set({ custom: e.target.value })} />
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Prefix
            <input className="field font-mono" value={s.prefix} spellCheck={false} placeholder="usr_" onChange={(e) => set({ prefix: e.target.value })} />
          </label>
          <NumberField label="IDs made an hour" value={s.perHour} min={1} max={1e12} onChange={(perHour) => set({ perHour })} />
        </>
      )}
    />
  );
}
