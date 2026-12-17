import { useMemo } from 'react';
import { Answer, CalcLayout, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { apca, contrast, css, fixContrast, over, rd, splitColors, toHex, tryParse, type Rgb } from '../../lib/design/color.ts';
import { ColorIn } from './common.tsx';

type Mode = 'pair' | 'palette';
type Level = 'aa' | 'aaa' | 'large';
const LEVEL: Record<Level, number> = { aa: 4.5, aaa: 7, large: 3 };

const CHECKS: [string, number, string][] = [
  ['Normal text, AA', 4.5, 'aa'],
  ['Normal text, AAA', 7, 'aaa'],
  ['Large text, AA', 3, 'large-aa'],
  ['Large text, AAA', 4.5, 'large-aaa'],
  ['Icons and borders', 3, 'ui'],
];

function apcaUse(lc: number): string {
  const v = Math.abs(lc);
  if (v >= 90) return 'Good for body text of any size';
  if (v >= 75) return 'Good for body text at 18px and up';
  if (v >= 60) return 'Fine for larger text, not long reading';
  if (v >= 45) return 'Only for big or bold headings';
  if (v >= 30) return 'Only for placeholders and disabled text';
  if (v >= 15) return 'Only for non-text shapes';
  return 'Too faint to read';
}

const W: Rgb = { r: 1, g: 1, b: 1, a: 1 };

function Pass({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${ok ? 'text-accent-strong' : 'text-danger'}`}>
      <Icon d={ok ? 'M5 12l5 5 9-10' : 'M6 6l12 12M18 6L6 18'} size={14} />
      {ok ? 'Pass' : 'Fail'}
    </span>
  );
}

function Pair({ fg, bg, set, sample }: { fg: Rgb; bg: Rgb; set: (p: { fg?: string; bg?: string }) => void; sample: string }) {
  const ratio = contrast(fg, bg);
  const lc = apca(fg, bg);
  const shown = fg.a < 1 ? over(fg, bg.a < 1 ? over(bg, W) : bg) : fg;
  const fixes = [
    ['Text for AA', fixContrast(fg, bg, 4.5), 'fg', 4.5],
    ['Text for AAA', fixContrast(fg, bg, 7), 'fg', 7],
    ['Background for AA', fixContrast(bg, fg, 4.5), 'bg', 4.5],
  ].filter(([, c, , t]) => c && ratio < (t as number)) as [string, Rgb, 'fg' | 'bg', number][];
  return (
    <>
      <section className="checker overflow-hidden rounded-xl border border-line" data-preview>
        <div className="flex flex-col gap-2 p-5" style={{ background: css(bg), color: css(fg) }}>
          <p className="m-0 text-[26px] leading-tight font-bold">{sample || 'Large heading'}</p>
          <p className="m-0 text-[16px] leading-relaxed">{sample || 'Body text'} — normal text at 16px.</p>
          <p className="m-0 text-[13px]">Small print at 13px, the hardest to read.</p>
          <span className="mt-1 inline-flex items-center gap-2 self-start rounded-lg border-2 px-3 py-1.5 text-[14px] font-semibold" style={{ borderColor: css(fg) }}>
            <Icon d="M5 12l5 5 9-10" size={16} />
            Button
          </span>
        </div>
      </section>
      <Answer
        label="Contrast ratio"
        value={<span data-ratio>{`${rd(ratio, 2)}:1`}</span>}
        tone={ratio >= 4.5 ? 'good' : ratio >= 3 ? 'warn' : 'bad'}
        sub={<span data-grade>{ratio >= 7 ? 'Passes AAA for all text' : ratio >= 4.5 ? 'Passes AA for all text' : ratio >= 3 ? 'Passes only for large text and icons' : 'Fails for text and icons'}</span>}
      />
      <section className="card overflow-hidden" data-checks>
        <table className="w-full border-collapse text-[14px]">
          <tbody>
            {CHECKS.map(([k, t, id]) => (
              <tr key={id} className="border-b border-line last:border-b-0" data-check={id}>
                <th scope="row" className="px-3.5 py-2 text-left font-normal text-ink2">{k}</th>
                <td className="px-3 py-2 text-right tabular-nums text-muted">{`${t}:1`}</td>
                <td className="w-24 px-3.5 py-2 text-right">
                  <Pass ok={ratio >= t} />
                </td>
              </tr>
            ))}
            <tr className="border-t border-line" data-check="apca">
              <th scope="row" className="px-3.5 py-2 text-left font-normal text-ink2">
                APCA (draft WCAG 3)
                <span className="block text-[12.5px] text-muted" data-apca-use>
                  {apcaUse(lc)}
                </span>
              </th>
              <td colSpan={2} className="px-3.5 py-2 text-right font-semibold tabular-nums" data-lc>{`Lc ${rd(lc, 1)}`}</td>
            </tr>
          </tbody>
        </table>
      </section>
      {fg.a < 1 && (
        <p className="m-0 px-1 text-[13px] text-ink2" data-blend>
          {`See-through text is worked out as it looks on this background: ${toHex(shown)}.`}
        </p>
      )}
      {fixes.length > 0 && (
        <section className="card flex flex-col gap-2 p-3.5" data-fixes>
          <h2 className="m-0 text-[13px] font-semibold">Closest colours that pass</h2>
          <div className="flex flex-wrap gap-2">
            {fixes.map(([k, c, which]) => (
              <button key={k} type="button" className="flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-[13px] hover:border-accent-strong" onClick={() => set({ [which]: toHex(c) })} data-fix={k}>
                <span className="h-5 w-5 rounded border border-line" style={{ background: css(c) }} />
                <span className="text-ink2">{k}</span>
                <span className="font-mono">{toHex(c)}</span>
                <span className="text-muted tabular-nums">{`${rd(which === 'fg' ? contrast(c, bg) : contrast(fg, c), 2)}:1`}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Palette({ list, level, passOnly }: { list: { text: string; c: Rgb }[]; level: Level; passOnly: boolean }) {
  const need = LEVEL[level];
  const pairs = list.flatMap((a) => list.filter((b) => b !== a).map((b) => ({ fg: a, bg: b, r: contrast(a.c, b.c) })));
  const good = pairs.filter((p) => p.r >= need).length;
  return (
    <>
      <p className="m-0 px-1 text-[13px] text-ink2" data-summary>
        {`${good} of ${pairs.length} text and background pairs pass ${level === 'aa' ? 'AA' : level === 'aaa' ? 'AAA' : 'AA for large text'}.`}
      </p>
      <section className="card overflow-auto p-2" data-grid>
        <table className="border-separate border-spacing-1 text-[13px]">
          <thead>
            <tr>
              <th className="px-1 text-left text-[11px] font-medium text-muted">Text ↓ on →</th>
              {list.map((b, i) => (
                <th key={i} className="px-1 font-mono text-[11px] font-medium text-ink2">
                  <span className="mx-auto mb-1 block h-3 w-10 rounded border border-line" style={{ background: css(b.c) }} />
                  {toHex(b.c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((a, i) => (
              <tr key={i}>
                <th className="pr-2 text-left font-mono text-[11px] font-medium whitespace-nowrap text-ink2">{toHex(a.c)}</th>
                {list.map((b, j) => {
                  if (i === j) return <td key={j} />;
                  const r = contrast(a.c, b.c);
                  const ok = r >= need;
                  return (
                    <td key={j} className="p-0" data-cell={`${i}-${j}`} data-pass={ok ? '1' : '0'}>
                      <div className={`flex h-14 w-20 flex-col items-center justify-center rounded-md border ${ok ? 'border-line' : 'border-dashed border-line'} ${!ok && passOnly ? 'invisible' : ''}`} style={{ background: css(b.c), color: css(a.c) }}>
                        <span className="text-[17px] leading-none font-bold">Aa</span>
                        <span className="mt-1 rounded bg-surface/85 px-1 text-[11px] font-medium text-ink tabular-nums">{`${rd(r, 1)}${ok ? '' : ' ✕'}`}</span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export default function ContrastChecker() {
  const [s, set, reset] = useSaved('design-contrast', {
    mode: 'pair' as Mode,
    fg: '#475569',
    bg: '#ffffff',
    sample: '',
    palette: '#0f172a, #ffffff, #2563eb, #f59e0b, #10b981, #e2e8f0',
    level: 'aa' as Level,
    passOnly: false,
  });
  const fg = tryParse(s.fg) ?? { r: 0, g: 0, b: 0, a: 1 };
  const bg = tryParse(s.bg) ?? W;
  const { colors, bad } = useMemo(() => splitColors(s.palette), [s.palette]);
  const list = colors.slice(0, 12);
  const ratio = contrast(fg, bg);

  return (
    <CalcLayout
      onReset={reset}
      copy={s.mode === 'pair' ? () => `${toHex(fg)} on ${toHex(bg)}: ${rd(ratio, 2)}:1 (WCAG 2), Lc ${rd(apca(fg, bg), 1)} (APCA)` : undefined}
      copyLabel="Copy result"
      panel={
        <>
          <Segmented label="Check" name="cc-mode" value={s.mode} options={[{ value: 'pair', label: 'Two colours' }, { value: 'palette', label: 'A palette' }]} onChange={(mode) => set({ mode })} />
          {s.mode === 'pair' ? (
            <TextIn label="Sample text" value={s.sample} onChange={(sample) => set({ sample })} placeholder="Your own words to preview" />
          ) : (
            <>
              <Segmented label="Must pass" name="cc-level" value={s.level} options={[{ value: 'aa', label: 'AA' }, { value: 'aaa', label: 'AAA' }, { value: 'large', label: 'Large' }]} onChange={(level) => set({ level })} />
              <Check label="Hide pairs that fail" checked={s.passOnly} onChange={(passOnly) => set({ passOnly })} />
            </>
          )}
        </>
      }
    >
      {s.mode === 'pair' ? (
        <>
          <section className="card grid items-end gap-2 p-3.5 sm:grid-cols-[1fr_auto_1fr]">
            <ColorIn label="Text" value={s.fg} onChange={(v) => set({ fg: v })} />
            <button type="button" className="icon-btn mb-0.5 h-10 w-10 self-end justify-self-center" aria-label="Swap text and background" title="Swap" onClick={() => set({ fg: s.bg, bg: s.fg })}>
              <Icon d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
            </button>
            <ColorIn label="Background" value={s.bg} onChange={(v) => set({ bg: v })} />
          </section>
          <Pair fg={fg} bg={bg} set={set} sample={s.sample} />
        </>
      ) : (
        <>
          <TextIn label="Colours" value={s.palette} onChange={(palette) => set({ palette })} area rows={2} mono error={bad.length ? `Not colours: ${bad.slice(0, 3).join(', ')}` : undefined} />
          {list.length >= 2 ? <Palette list={list} level={s.level} passOnly={s.passOnly} /> : <p className="m-0 px-1 text-[13px] text-muted">Add at least two colours.</p>}
        </>
      )}
    </CalcLayout>
  );
}
