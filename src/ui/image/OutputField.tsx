import Segmented from '../Segmented.tsx';
import { Slider } from '../fields.tsx';
import { formatInfo, type InFormat, type OutFormat } from '../../lib/image/formats.ts';
import { sameFormat } from '../../lib/image/convert.ts';

export type OutChoice = 'same' | OutFormat;

export interface OutputState {
  out: OutChoice;
  quality: number;
}

export const defaultOutput: OutputState = { out: 'same', quality: 88 };

export function resolveFormat(choice: OutChoice, input: InFormat): OutFormat {
  return choice === 'same' ? sameFormat(input) : choice;
}

/** "Save as" picker with a quality slider for lossy formats. */
export function OutputField({ value, onChange, choices = ['same', 'jpg', 'png', 'webp', 'avif'], input }: { value: OutputState; onChange: (v: OutputState) => void; choices?: OutChoice[]; input?: InFormat }) {
  const fmt = resolveFormat(value.out, input ?? 'png');
  return (
    <>
      <Segmented
        label="Save as"
        name="out"
        value={value.out}
        columns={Math.min(choices.length, 5)}
        onChange={(out) => onChange({ ...value, out })}
        options={choices.map((c) => ({ value: c, label: c === 'same' ? 'Same' : formatInfo(c).label }))}
      />
      {formatInfo(fmt).lossy && <Slider label="Quality" value={value.quality} min={10} max={100} onChange={(quality) => onChange({ ...value, quality })} />}
    </>
  );
}
