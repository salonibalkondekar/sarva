import { useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { FONTS, fontById, KINDS, live, stack, type Font, type FontKind } from '../../lib/design/fonts.ts';
import { rd } from '../../lib/design/color.ts';
import { CodeBox, CssTool } from '../design-css/common.tsx';
import { canListInstalled, useFontFileInput, useLoaded, useYourFonts } from './common.tsx';

type View = 'all' | 'one';
type Filter = 'all' | FontKind | 'yours';
const START = { text: 'Sphinx of black quartz, judge my vow', size: 36, weight: 400, italic: false, tracking: 0, leading: 1.3, dark: false, view: 'all' as View, filter: 'all' as Filter, font: 'inter' };
const GLYPHS = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789', '.,:;!?¿¡\'"‘’“”«»()[]{}/\\|@#&*%‰+−×÷=<>~^_–—…', '$€£¥₹¢', 'ÀÁÂÄÃÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÖÕØŒÙÚÛÜÝßàáâäãåæçèéêëìíîïñòóôöõøœùúûüýÿ'];
const WATERFALL = [12, 16, 20, 28, 40, 56, 80];

export default function FontPreview() {
  const [s, set, reset] = useSaved('design-font-preview', START);
  const fonts = useYourFonts();
  const take = async (f: File[]) => {
    const added = await fonts.addFiles(f);
    if (added.length) set({ filter: 'yours', ...(added.length === 1 ? { font: added[0].id, view: 'one' as View } : { view: 'all' as View }) });
  };
  const file = useFontFileInput(take);
  const font = fontById(s.font, fonts.yours) ?? fontById('inter')!;
  const list: Font[] = s.filter === 'all' ? FONTS : s.filter === 'yours' ? fonts.yours : FONTS.filter((f) => f.kind === s.filter);
  useLoaded(s.view === 'all' ? list.filter((f) => f.kind !== 'yours') : [font]);
  const w = (f: Font) => Math.min(Math.max(s.weight, f.min), f.max);
  const style = (f: Font, size = s.size) => ({ fontFamily: live(f), fontSize: size, fontWeight: w(f), fontStyle: s.italic ? 'italic' : 'normal', letterSpacing: s.tracking ? `${s.tracking / 100}em` : undefined, lineHeight: s.leading });
  const code = [`font-family: ${stack(font)};`, `font-size: ${s.size}px;`, `font-weight: ${w(font)};`, s.italic ? 'font-style: italic;' : '', s.tracking ? `letter-spacing: ${rd(s.tracking / 100, 3)}em;` : '', `line-height: ${s.leading};`].filter(Boolean).join('\n');
  const ink = s.dark ? 'text-zinc-100' : 'text-ink';
  const filters = [{ value: 'all' as Filter, label: 'All' }, ...KINDS, ...(fonts.yours.length ? [{ value: 'yours' as Filter, label: 'Yours' }] : [])];

  return (
    <CssTool
      label="Font preview"
      code={() => code}
      onReset={reset}
      onFiles={take}
      overlayText="Drop font files to preview them"
      actions={
        <>
          <button type="button" className="btn" onClick={file.open}>
            <Icon d="M12 16V4M7 9l5-5 5 5M4 20h16" />
            Your fonts
          </button>
          {canListInstalled() && (
            <button type="button" className="btn" onClick={async () => (await fonts.addInstalled()).length && set({ filter: 'yours', view: 'all' })}>
              Installed fonts
            </button>
          )}
        </>
      }
      panel={
        <>
          <Slider label="Size" value={s.size} min={10} max={120} onChange={(size) => set({ size })} format={(v) => `${v}px`} />
          <Slider label="Weight" value={s.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight })} />
          <Check label="Italic" checked={s.italic} onChange={(italic) => set({ italic })} />
          <Slider label="Letter spacing" value={s.tracking} min={-10} max={30} onChange={(tracking) => set({ tracking })} format={(v) => `${rd(v / 100, 2)}em`} />
          <Slider label="Line height" value={s.leading} min={0.8} max={2.2} step={0.05} onChange={(leading) => set({ leading })} format={(v) => v.toFixed(2)} />
          <Check label="Light text on dark" checked={s.dark} onChange={(dark) => set({ dark })} />
          {fonts.note && <p className="m-0 text-xs text-danger" role="alert">{fonts.note}</p>}
        </>
      }
    >
      {file.input}
      <section className="card flex flex-col gap-3 p-3.5">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Your text
          <input className="field text-[15px]" value={s.text} onChange={(e) => set({ text: e.target.value })} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-[220px]">
            <Segmented label="Show" hideLabel name="fv-view" value={s.view} options={[{ value: 'all', label: 'Many fonts' }, { value: 'one', label: 'One font' }]} onChange={(view: View) => set({ view })} />
          </div>
          {s.view === 'all' ? (
            <div style={{ width: filters.length * 78 }} className="max-w-full">
              <Segmented label="Fonts" hideLabel name="fv-filter" value={s.filter} options={filters} onChange={(filter) => set({ filter })} />
            </div>
          ) : (
            <p className="m-0 text-[14px] font-medium text-ink" data-current>
              {font.name}
              <span className="ml-2 font-normal text-muted">{font.kind === 'yours' ? 'your font' : font.weights ? `weights ${font.weights.join(', ')}` : `weights ${font.min}–${font.max}`}</span>
            </p>
          )}
        </div>
      </section>

      <section className="card overflow-hidden" style={s.dark ? { background: '#18181b', borderColor: '#27272a' } : undefined} data-sheet>
        {s.view === 'all' ? (
          list.length ? (
            list.map((f) => (
              <button key={f.id} type="button" className={`flex w-full flex-col items-start gap-1 border-b px-3.5 py-3 text-left last:border-0 ${s.dark ? 'border-zinc-800 hover:bg-zinc-800' : 'border-line hover:bg-surface2'} ${f.id === font.id ? (s.dark ? 'bg-zinc-800' : 'bg-accent-soft/60') : ''}`} onClick={() => set({ font: f.id, view: 'one' })} data-row={f.id}>
                <span className={`text-[12px] whitespace-nowrap ${s.dark ? 'text-zinc-400' : 'text-muted'}`}>{f.name}</span>
                <span className={`block max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${ink}`} style={style(f)} data-sample>
                  {s.text || 'Your text'}
                </span>
              </button>
            ))
          ) : (
            <p className="m-0 p-3.5 text-[13px] text-muted">Drop font files here, or use the Your fonts button.</p>
          )
        ) : (
          <div className="flex flex-col gap-5 p-4" data-one>
            <p className={`m-0 [overflow-wrap:anywhere] ${ink}`} style={style(font)} data-sample>
              {s.text || 'Your text'}
            </p>
            <div className="flex flex-col gap-1" data-waterfall>
              {WATERFALL.map((px) => (
                <div key={px} className="flex items-baseline gap-3">
                  <span className="w-10 flex-none text-right text-[11px] text-muted tabular-nums">{px}</span>
                  <span className={`overflow-hidden text-ellipsis whitespace-nowrap ${ink}`} style={{ ...style(font, px), lineHeight: 1.25 }}>
                    {s.text || 'Your text'}
                  </span>
                </div>
              ))}
            </div>
            {font.kind !== 'yours' || font.weights ? (
              <div className="flex flex-col gap-1" data-weights>
                {(font.weights ?? [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((x) => x >= font.min && x <= font.max)).map((wt) => (
                  <div key={wt} className="flex items-baseline gap-3">
                    <span className="w-10 flex-none text-right text-[11px] text-muted tabular-nums">{wt}</span>
                    <span className={`overflow-hidden text-ellipsis whitespace-nowrap text-[22px] ${ink}`} style={{ fontFamily: live(font), fontWeight: wt, fontStyle: s.italic ? 'italic' : 'normal' }}>
                      {s.text || 'Your text'}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className={`flex flex-col gap-2 text-[26px] leading-snug tracking-wide break-all ${ink}`} style={{ fontFamily: live(font), fontWeight: w(font), fontStyle: s.italic ? 'italic' : 'normal' }} data-glyphs>
              {GLYPHS.map((g) => (
                <p key={g} className="m-0">
                  {g}
                </p>
              ))}
            </div>
          </div>
        )}
      </section>
      <CodeBox code={code} />
    </CssTool>
  );
}
