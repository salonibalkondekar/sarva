import type { ReactNode } from 'react';
import { TextIn } from '../../ui/calc/kit.tsx';

export { useKeys } from '../calc-timers/timer-kit.tsx';

/** The big "do it again" button. */
export function GoBtn({ onClick, children, hint = 'Space' }: { onClick: () => void; children: ReactNode; hint?: string }) {
  return (
    <button type="button" className="btn btn-primary h-12 self-center px-8 text-[16px]" onClick={onClick} title={hint ? `Shortcut: ${hint}` : undefined} data-go>
      {children}
    </button>
  );
}

/** Optional seed: the same seed gives the same results every time. */
export function SeedIn({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <TextIn label="Seed (optional)" value={value} onChange={onChange} placeholder="Leave empty for true randomness" hint={value.trim() ? 'Same seed, same results: good for checking a draw later' : undefined} />;
}
