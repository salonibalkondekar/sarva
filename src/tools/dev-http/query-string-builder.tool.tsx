import { useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { useSaved } from '../../ui/calc/kit.tsx';
import { buildQuery, splitQuery, withQuery, type ArrayStyle, type SpaceAs } from '../../lib/dev/urls.ts';
import { RowsEditor, type Row } from './common.tsx';

interface S {
  base: string;
  rows: Row[];
  space: SpaceAs;
  arrays: ArrayStyle;
  keep: boolean;
}

export default function QueryStringBuilder() {
  const [s, set, reset] = useSaved<S>('dev-qs-build', {
    base: 'https://example.com/search',
    rows: [
      { key: 'q', value: 'red shoes', on: true },
      { key: 'size', value: '42', on: true },
      { key: 'tag', value: 'sale', on: true },
      { key: 'tag', value: 'new', on: true },
    ],
    space: '+',
    arrays: 'repeat',
    keep: true,
  });
  const [paste, setPaste] = useState('');
  const qs = buildQuery(s.rows, s.space, s.arrays);
  const full = s.base.trim() ? withQuery(s.base.trim(), qs, s.keep) : qs ? `?${qs}` : '';
  const importIt = (text: string) => {
    const q = text.includes('?') ? text.slice(text.indexOf('?') + 1).split('#')[0] : text;
    const rows = splitQuery(q).map((p) => ({ key: p.key, value: p.value, on: true }));
    if (!rows.length) return;
    const base = text.includes('?') ? text.slice(0, text.indexOf('?')) : s.base;
    set({ rows, base: /^https?:/i.test(base) ? base : s.base, keep: false });
    setPaste('');
  };
  return (
    <ToolLayout
      mainLabel="Query"
      actions={<CopyBtn primary label="Copy address" disabled={!full} text={() => full} />}
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Spaces become" name="qs-space" value={s.space} onChange={(space) => set({ space })} options={[{ value: '+', label: '+' }, { value: '%20', label: '%20' }]} />
          <Segmented label="Same name twice" name="qs-arr" columns={3} value={s.arrays} onChange={(arrays) => set({ arrays })} options={[{ value: 'repeat', label: 'a=1&a=2' }, { value: 'brackets', label: 'a[]=1' }, { value: 'comma', label: 'a=1,2' }]} />
          <Check label="Keep the address’s own query" checked={s.keep} onChange={(keep) => set({ keep })} />
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={reset}>
            Start over
          </button>
        </>
      }
    >
      <div className="card flex flex-col gap-3 p-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Address
          <input className="field font-mono text-[13px]" value={s.base} spellCheck={false} placeholder="https://example.com/page (optional)" onChange={(e) => set({ base: e.target.value })} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink2">Parameters</span>
          <RowsEditor label="Parameters" rows={s.rows} onChange={(rows) => set({ rows })} keyHint="name" valueHint="value (typed as is, encoded for you)" />
        </div>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Or start from a link
          <span className="flex gap-2">
            <input className="field min-w-0 flex-1 font-mono text-[13px]" value={paste} spellCheck={false} placeholder="Paste a link or ?a=1&b=2 to edit it" onChange={(e) => setPaste(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && importIt(paste)} />
            <button type="button" className="btn btn-ghost" disabled={!paste.trim()} onClick={() => importIt(paste)}>
              Load
            </button>
          </span>
        </label>
      </div>
      <section className="card flex flex-col overflow-hidden" data-built>
        <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
          <span className="text-[13px] font-semibold">Address</span>
          <span className="text-xs text-muted">{full.length} characters</span>
          <span className="ml-auto flex gap-1">
            <CopyBtn small label="Copy query only" text={() => qs} disabled={!qs} />
          </span>
        </div>
        <p className="m-0 p-3.5 font-mono text-[13.5px] leading-relaxed break-all" data-full>
          {full || <span className="text-muted">Add a parameter.</span>}
        </p>
      </section>
    </ToolLayout>
  );
}
