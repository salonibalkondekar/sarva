import { useState } from 'react';
import { Answer, CalcLayout, Inputs, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { applySymbolic, BITS, describe, flip, has, ModeError, octal, PRESETS, readMode, SPECIAL, symbolic, symbolicCommand, umaskResult, WHO } from '../../lib/dev/chmod.ts';
import { CopyRows } from './common.tsx';

interface S {
  mode: number;
  file: string;
  recursive: boolean;
  view: 'mode' | 'umask';
  umask: string;
}

export default function ChmodCalculator() {
  const [s, set, reset] = useSaved<S>('dev-chmod', { mode: 0o755, file: 'deploy.sh', recursive: false, view: 'mode', umask: '022' });
  // what's typed in the box, kept apart so half-typed values don't jump around
  const [typed, setTyped] = useState<string | null>(null);
  const [change, setChange] = useState('');
  let typedError: string | undefined;
  const onType = (t: string) => {
    setTyped(t);
    try {
      set({ mode: readMode(t).mode });
    } catch {
      /* shown below */
    }
  };
  if (typed !== null && typed.trim()) {
    try {
      readMode(typed);
    } catch (e) {
      typedError = e instanceof ModeError ? e.message : 'Can’t read that.';
    }
  }
  let changeError: string | undefined;
  let changed: number | undefined;
  if (change.trim()) {
    try {
      changed = applySymbolic(s.mode, change);
    } catch (e) {
      changeError = (e as Error).message;
    }
  }
  const d = describe(s.mode);
  const target = (s.file.trim() || 'file').replace(/'/g, "'\\''");
  const quoted = /[^\w./-]/.test(target) ? `'${target}'` : target;
  const R = s.recursive ? '-R ' : '';
  const um = (() => {
    try {
      return { r: umaskResult(readMode(s.umask).mode & 0o777) };
    } catch {
      return { error: 'A umask is three octal digits, like 022 or 077.' };
    }
  })();

  return (
    <CalcLayout
      onReset={() => (reset(), setTyped(null), setChange(''))}
      copy={() => `chmod ${R}${octal(s.mode)} ${quoted}`}
      copyLabel="Copy command"
      panel={
        <>
          <Segmented label="Work out" name="ch-view" value={s.view} onChange={(view) => set({ view })} options={[{ value: 'mode', label: 'Permissions' }, { value: 'umask', label: 'umask' }]} />
          {s.view === 'mode' && (
            <>
              <PickGrid label="Common" value={octal(s.mode)} onChange={(o) => (set({ mode: parseInt(o, 8) }), setTyped(null))} options={PRESETS.map((p) => ({ value: octal(p.mode), label: octal(p.mode) }))} columns={4} />
              <p className="-mt-2 m-0 text-[12.5px] text-muted" data-preset-use>
                {PRESETS.find((p) => p.mode === s.mode)?.use ?? ''}
              </p>
              <Check label="Whole folder (-R)" checked={s.recursive} onChange={(recursive) => set({ recursive })} />
            </>
          )}
        </>
      }
    >
      {s.view === 'mode' ? (
        <>
          <Inputs cols={2}>
            <TextIn label="Mode" value={typed ?? octal(s.mode)} onChange={onType} big mono error={typedError} placeholder="755 or rwxr-xr-x" />
            <TextIn label="File or folder" value={s.file} onChange={(file) => set({ file })} mono placeholder="deploy.sh" />
          </Inputs>
          <section className="card overflow-hidden" data-grid>
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-line bg-surface2 text-[12.5px] text-ink2">
                  <th className="px-3.5 py-2 text-left font-medium" />
                  {BITS.map((b) => (
                    <th key={b.id} className="px-2 py-2 font-medium">
                      {b.name} <span className="text-muted">({b.value})</span>
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium">Digit</th>
                </tr>
              </thead>
              <tbody>
                {WHO.map((w) => (
                  <tr key={w.id} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-3.5 py-2 text-left font-medium">{w.name}</th>
                    {BITS.map((b) => (
                      <td key={b.id} className="px-2 py-2 text-center">
                        <input type="checkbox" className="h-4 w-4 accent-[var(--accent-strong)]" aria-label={`${w.name} ${b.name.toLowerCase()}`} checked={has(s.mode, w.id, b.id)} onChange={() => (set({ mode: flip(s.mode, w.id, b.id) }), setTyped(null))} />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono font-semibold text-accent-strong">{(s.mode >> (w.id === 'u' ? 6 : w.id === 'g' ? 3 : 0)) & 7}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-3.5 py-2">
              {SPECIAL.map((sp) => (
                <Check key={sp.id} label={sp.name} checked={(s.mode & sp.value) !== 0} onChange={() => (set({ mode: s.mode ^ sp.value }), setTyped(null))} />
              ))}
            </div>
          </section>
          <Answer label={<span data-symbolic>{symbolic(s.mode)}</span>} value={<span className="font-mono" data-octal>{octal(s.mode)}</span>} tone={d.warn ? 'warn' : undefined} sub={<span data-words>{[...d.lines, d.warn].filter(Boolean).join(' · ')}</span>} />
          <CopyRows
            rows={[
              ['Number form', `chmod ${R}${octal(s.mode)} ${quoted}`, 'octal-cmd'],
              ['Letter form', `chmod ${R}${symbolicCommand(s.mode)} ${quoted}`, 'symbolic-cmd'],
              ['ls -l shows', `-${symbolic(s.mode)}`, 'ls'],
            ]}
          />
          <section className="card flex flex-col gap-2 p-3.5">
            <TextIn label="Try a change" value={change} onChange={setChange} mono error={changeError} placeholder="u+x, go-w, a=r" />
            {changed !== undefined && (
              <p className="m-0 flex flex-wrap items-center gap-2 text-[13.5px]" data-changed>
                <code className="font-mono">{octal(s.mode)}</code> → <code className="font-mono font-semibold">{octal(changed)}</code>
                <span className="font-mono text-muted">{symbolic(changed)}</span>
                <button type="button" className="ml-auto text-[13px] text-accent-strong underline" onClick={() => (set({ mode: changed! }), setChange(''), setTyped(null))}>
                  Use this
                </button>
              </p>
            )}
          </section>
        </>
      ) : (
        <>
          <Inputs cols={1}>
            <TextIn label="umask" value={s.umask} onChange={(u) => set({ umask: u })} big mono error={'error' in um ? um.error : undefined} placeholder="022" />
          </Inputs>
          {'r' in um && um.r && (
            <CopyRows
              rows={[
                ['New files', `${octal(um.r.file)}  ${symbolic(um.r.file)}`, 'file'],
                ['New folders', `${octal(um.r.dir)}  ${symbolic(um.r.dir)}`, 'dir'],
              ]}
            />
          )}
        </>
      )}
    </CalcLayout>
  );
}
