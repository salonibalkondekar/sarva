import { NumInput, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fontById, live, stack } from '../../lib/design/fonts.ts';
import { RATIOS, SCALE_FORMATS, scaleCode, typeScale, type ScaleFormat } from '../../lib/design/type.ts';
import { CodeBox, CssTool } from '../design-css/common.tsx';
import { FontPick, useFontFileInput, useLoaded, useYourFonts } from './common.tsx';

type RatioKey = (typeof RATIOS)[number]['value'] | 'custom';
const START = {
  base: 16,
  ratio: '1.25' as RatioKey,
  custom: 1.3,
  up: 5,
  down: 2,
  unit: 'rem' as 'rem' | 'px',
  root: 16,
  font: 'inter',
  weight: 600,
  sample: 'The quick brown fox jumps over the lazy dog',
  fluid: false,
  minBase: 15,
  minRatio: '1.2' as RatioKey,
  minVw: 375,
  maxVw: 1280,
  out: 'css' as ScaleFormat,
};
const ratioOf = (k: RatioKey, custom: number) => (k === 'custom' ? custom : Number(k));

export default function TypeScale() {
  const [s, set, reset] = useSaved('design-type-scale', START);
  const fonts = useYourFonts();
  const file = useFontFileInput(async (f) => {
    const added = await fonts.addFiles(f);
    if (added[0]) set({ font: added[0].id });
  });
  const font = fontById(s.font, fonts.yours) ?? fontById('inter')!;
  const loaded = useLoaded([font]);
  const ratio = ratioOf(s.ratio, s.custom);
  const ok = [s.base, ratio, s.root].every((v) => Number.isFinite(v) && v > 0) && (!s.fluid || (s.minBase > 0 && s.maxVw > s.minVw));
  const steps = ok ? typeScale({ base: s.base, ratio, up: s.up, down: s.down, unit: s.unit, root: s.root, fluid: s.fluid ? { minBase: s.minBase, minRatio: ratioOf(s.minRatio, s.custom), minVw: s.minVw, maxVw: s.maxVw } : undefined }) : [];
  const code = ok ? scaleCode(steps, s.out, font.kind === 'yours' ? undefined : stack(font)) : '';
  const ratioOpts = [...RATIOS.map((r) => ({ value: r.value as RatioKey, label: `${r.label} · ${r.ratio}` })), { value: 'custom' as RatioKey, label: 'Your own' }];
  return (
    <CssTool
      label="Type scale"
      code={() => code}
      copyLabel="Copy code"
      onReset={reset}
      onFiles={async (f) => {
        const added = await fonts.addFiles(f);
        if (added[0]) set({ font: added[0].id });
      }}
      overlayText="Drop a font file to try it"
      panel={
        <>
          <NumInput label={s.fluid ? 'Base size, big screens' : 'Base size'} value={s.base} onChange={(base) => set({ base })} unit="px" min={1} />
          <PickGrid label={s.fluid ? 'Ratio, big screens' : 'Ratio'} value={s.ratio} options={ratioOpts} columns={1} onChange={(ratio) => set({ ratio })} />
          {s.ratio === 'custom' && <NumInput label="Your ratio" value={s.custom} onChange={(custom) => set({ custom })} min={1.01} max={3} />}
          <Slider label="Steps up" value={s.up} min={1} max={9} onChange={(up) => set({ up })} />
          <Slider label="Steps down" value={s.down} min={0} max={4} onChange={(down) => set({ down })} />
          <Segmented label="Write sizes in" name="ts-unit" value={s.unit} options={[{ value: 'rem', label: 'rem' }, { value: 'px', label: 'px' }]} onChange={(unit) => set({ unit })} />
          {s.unit === 'rem' && <NumInput label="1rem is" value={s.root} onChange={(root) => set({ root })} unit="px" min={1} />}
          <FontPick label="Font" name="ts-font" value={font.id} onChange={(id) => set({ font: id })} yours={fonts.yours} onAdd={file.open} />
          {fonts.note && <p className="m-0 text-xs text-danger" role="alert">{fonts.note}</p>}
          <Slider label="Heading weight" value={Math.min(Math.max(s.weight, font.min), font.max)} min={font.min} max={font.max} step={font.weights ? 100 : 10} onChange={(weight) => set({ weight })} />
        </>
      }
    >
      {file.input}
      <section className="card flex flex-col gap-3 p-3.5">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Sample text
            <input className="field" value={s.sample} onChange={(e) => set({ sample: e.target.value })} />
          </label>
          <div className="pb-2">
            <Check label="Grow with the screen" checked={s.fluid} onChange={(fluid) => set({ fluid })} />
          </div>
        </div>
        {s.fluid && (
          <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-4" data-fluid>
            <NumInput label="Base size, small screens" value={s.minBase} onChange={(minBase) => set({ minBase })} unit="px" min={1} />
            <div className="flex flex-col gap-1.5">
              <Segmented label="Ratio, small screens" name="ts-minratio" columns={3} value={['1.125', '1.2', '1.25'].includes(s.minRatio) ? s.minRatio : '1.2'} options={[{ value: '1.125' as RatioKey, label: '1.125' }, { value: '1.2' as RatioKey, label: '1.2' }, { value: '1.25' as RatioKey, label: '1.25' }]} onChange={(minRatio) => set({ minRatio })} />
            </div>
            <NumInput label="Small screen width" value={s.minVw} onChange={(minVw) => set({ minVw })} unit="px" min={0} />
            <NumInput label="Big screen width" value={s.maxVw} onChange={(maxVw) => set({ maxVw })} unit="px" min={1} check={(v) => (v <= s.minVw ? 'Must be wider than the small screen' : undefined)} />
          </div>
        )}
      </section>
      <section className="card overflow-hidden" data-steps aria-busy={!loaded}>
        {steps.map((st) => (
          <div key={st.i} className="grid grid-cols-[88px_1fr] items-baseline gap-3 border-b border-line px-3.5 py-2.5 last:border-0" data-step={st.name}>
            <div className="flex flex-col text-[12px] text-muted tabular-nums">
              <span className="font-medium text-ink">{st.name}</span>
              <span data-px>{s.fluid ? `${st.minPx}–${st.px}px` : `${st.px}px`}</span>
            </div>
            <p className="m-0 overflow-hidden text-ellipsis whitespace-nowrap text-ink" style={{ fontFamily: live(font), fontSize: st.px, lineHeight: st.lh, fontWeight: st.i > 0 ? s.weight : 400 }} data-sample>
              {s.sample || 'The quick brown fox'}
            </p>
          </div>
        ))}
        {!ok && <p className="m-0 p-3.5 text-[13px] text-muted">Fill in the sizes to see the scale.</p>}
      </section>
      <CodeBox code={code} tabs={SCALE_FORMATS} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
