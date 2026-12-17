import { useState } from 'react';
import { PRESETS } from '../../lib/social/presets.ts';

/** Platform sizes, one per line: name on the left, pixels on the right. */
export function PresetList({ value, onChange, first }: { value: string; onChange: (id: string) => void; first?: string }) {
  const [all, setAll] = useState(!first);
  const list = first && !all ? PRESETS.filter((p) => p.platform === first) : first ? [...PRESETS.filter((p) => p.platform === first), ...PRESETS.filter((p) => p.platform !== first)] : PRESETS;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Size</legend>
      <div className="flex max-h-[300px] flex-col gap-1 overflow-auto" data-presets>
        {list.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === value} data-preset={p.id} className={`flex h-9 flex-none items-center gap-2 rounded-lg border px-2.5 text-left text-[13px] ${p.id === value ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line bg-surface text-ink2 hover:text-ink'}`} onClick={() => onChange(p.id)}>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium text-ink">{p.platform}</span> {p.name.toLowerCase()}
            </span>
            <span className="flex-none text-[12px] text-muted tabular-nums">
              {p.w}×{p.h}
            </span>
          </button>
        ))}
      </div>
      {first && (
        <button type="button" className="self-start text-[12.5px] font-medium text-accent-strong hover:underline" onClick={() => setAll(!all)}>
          {all ? `Only ${first} sizes` : 'Other platforms'}
        </button>
      )}
    </fieldset>
  );
}

