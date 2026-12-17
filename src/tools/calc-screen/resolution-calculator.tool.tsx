import { Answer, CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

type Mode = 'fit' | 'scale' | 'mp';
interface S {
  mode: Mode;
  w: number;
  h: number;
  bw: number;
  bh: number;
  how: 'inside' | 'cover';
  pct: number;
  mp: number;
  rw: number;
  rh: number;
}

export const SIZES: [string, number, number][] = [
  ['SD (480p)', 854, 480], ['HD (720p)', 1280, 720], ['Full HD (1080p)', 1920, 1080], ['QHD (1440p)', 2560, 1440], ['4K UHD', 3840, 2160], ['DCI 4K', 4096, 2160], ['5K', 5120, 2880], ['8K UHD', 7680, 4320],
];

export default function ResolutionCalculator() {
  const [s, set, reset] = useSaved<S>('resolution', { mode: 'fit', w: 4032, h: 3024, bw: 1920, bh: 1080, how: 'inside', pct: 50, mp: 12, rw: 4, rh: 3 });
  const ok = s.w > 0 && s.h > 0;
  let body;
  let copy = '';
  if (s.mode === 'fit') {
    const good = ok && s.bw > 0 && s.bh > 0;
    const k = good ? (s.how === 'inside' ? Math.min(s.bw / s.w, s.bh / s.h) : Math.max(s.bw / s.w, s.bh / s.h)) : 1;
    const ow = Math.round(s.w * k);
    const oh = Math.round(s.h * k);
    copy = good ? `${ow} × ${oh}` : '';
    body = (
      <>
        <Inputs cols={2}>
          <NumInput label="Box width" value={s.bw} onChange={(bw) => set({ bw })} unit="px" min={0} />
          <NumInput label="Box height" value={s.bh} onChange={(bh) => set({ bh })} unit="px" min={0} />
        </Inputs>
        <Segmented label="Fit" name="res-how" value={s.how} onChange={(how) => set({ how })} options={[{ value: 'inside', label: 'Fit inside (nothing cut)' }, { value: 'cover', label: 'Fill the box (edges cut)' }]} />
        {good && (
          <>
            <Answer label={s.how === 'inside' ? 'Fits inside as' : 'Fills the box at'} value={`${fmtNum(ow)} × ${fmtNum(oh)}`} sub={`${fmtNum(k * 100, { sig: 4 })}% of the original${s.how === 'cover' ? ` · ${fmtNum(Math.max(0, ow - s.bw))} × ${fmtNum(Math.max(0, oh - s.bh))} px cut off` : ` · ${fmtNum(s.bw - ow)} × ${fmtNum(s.bh - oh)} px of empty bars`}`} copy={copy} />
          </>
        )}
      </>
    );
  } else if (s.mode === 'scale') {
    const good = ok && s.pct > 0;
    const ow = Math.round((s.w * s.pct) / 100);
    const oh = Math.round((s.h * s.pct) / 100);
    copy = good ? `${ow} × ${oh}` : '';
    body = (
      <>
        <Inputs cols={1}>
          <NumInput label="Scale" value={s.pct} onChange={(pct) => set({ pct })} unit="%" min={0} max={10000} />
        </Inputs>
        {good && <Answer label={`At ${fmtNum(s.pct)}%`} value={`${fmtNum(ow)} × ${fmtNum(oh)}`} sub={`${fmtNum((ow * oh) / 1e6, { sig: 3 })} megapixels`} copy={copy} />}
      </>
    );
  } else {
    const good = s.mp > 0 && s.rw > 0 && s.rh > 0;
    const px = s.mp * 1e6;
    const ow = Math.round(Math.sqrt((px * s.rw) / s.rh));
    const oh = Math.round(Math.sqrt((px * s.rh) / s.rw));
    copy = good ? `${ow} × ${oh}` : '';
    body = (
      <Inputs cols={3}>
        <NumInput label="Megapixels" value={s.mp} onChange={(mp) => set({ mp })} unit="MP" min={0} />
        <NumInput label="Ratio width" value={s.rw} onChange={(rw) => set({ rw })} min={0} />
        <NumInput label="Ratio height" value={s.rh} onChange={(rh) => set({ rh })} min={0} />
      </Inputs>
    );
    if (good) body = (
      <>
        {body}
        <Answer label={`${fmtNum(s.mp)} MP at ${fmtNum(s.rw)}:${fmtNum(s.rh)} is about`} value={`${fmtNum(ow)} × ${fmtNum(oh)}`} copy={copy} />
      </>
    );
  }
  return (
    <CalcLayout onReset={reset} copy={() => copy}>
      <Segmented label="Work out" hideLabel name="res-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'fit', label: 'Fit in a box' }, { value: 'scale', label: 'Scale by %' }, { value: 'mp', label: 'Megapixels' }]} />
      {s.mode !== 'mp' && (
        <Inputs cols={2}>
          <NumInput label="Width" value={s.w} onChange={(w) => set({ w })} unit="px" min={0} />
          <NumInput label="Height" value={s.h} onChange={(h) => set({ h })} unit="px" min={0} />
        </Inputs>
      )}
      {body}
      {ok && s.mode !== 'mp' && (
        <Stats
          items={[
            { label: 'Pixels', value: fmtNum(s.w * s.h), key: 'pixels' },
            { label: 'Megapixels', value: fmtNum((s.w * s.h) / 1e6, { sig: 3 }), key: 'mp' },
            { label: 'Raw size (24-bit)', value: `${fmtNum((s.w * s.h * 3) / 1048576, { sig: 3 })} MB`, key: 'raw' },
          ]}
        />
      )}
      <Rows title="Common screen sizes" rows={SIZES.map(([n, w, h]) => [n, `${fmtNum(w)} × ${fmtNum(h)} · ${fmtNum((w * h) / 1e6, { sig: 3 })} MP`, `size-${w}`])} />
    </CalcLayout>
  );
}
