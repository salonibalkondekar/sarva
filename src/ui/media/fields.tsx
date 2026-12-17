import { useEffect, useState } from 'react';
import { formatTime, parseTime } from '../../lib/media/audio.ts';

/** A time box: shows 1:23.45, takes 83.45, 1:23.45 or 1:02:03. */
export function TimeField({ label, value, onChange, max }: { label: string; value: number; onChange: (v: number) => void; max?: number }) {
  const [text, setText] = useState(formatTime(value, true));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText(formatTime(value, true));
    setBad(false);
  }, [value]);
  const commit = () => {
    const v = parseTime(text);
    if (v === null || (max !== undefined && v > max + 0.005)) {
      setBad(true);
      return;
    }
    setBad(false);
    onChange(v);
  };
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-medium text-ink2">
      {label}
      <input
        className={`field w-full min-w-0 tabular-nums ${bad ? 'border-danger' : ''}`}
        value={text}
        inputMode="decimal"
        aria-invalid={bad || undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </label>
  );
}
