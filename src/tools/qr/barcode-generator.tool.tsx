import { useMemo, useState } from 'react';
import { CalcLayout, Inputs, NumInput, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Check, ColorField, Icon } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { barsSvg, encode, gs1Prefix, KINDS, type Kind } from '../../lib/barcode.ts';
import { contrast, svgToPng } from '../../lib/qrdraw.ts';

interface S {
  kind: Kind;
  module: number;
  height: number;
  text: boolean;
  fg: string;
  bg: string;
  values: Partial<Record<Kind, string>>;
}

const FIXED: Record<string, Kind> = { 'ean-13-barcode': 'ean13', 'upc-a-barcode': 'upca' };
const SAMPLE: Record<Kind, string> = { code128: 'SARVA-2026', code39: 'SARVA 2026', ean13: '890123456789', upca: '03600029145', ean8: '9638507', itf14: '1540014128876' };

export default function BarcodeGenerator({ slug = 'barcode-generator' }: { slug?: string }) {
  const fixed = FIXED[slug];
  const [s, set, reset] = useSaved<S>(`barcode:${slug}`, { kind: fixed ?? 'code128', module: 2, height: 80, text: true, fg: '#000000', bg: '#ffffff', values: {} });
  const kind = fixed ?? s.kind;
  const value = s.values[kind] ?? SAMPLE[kind];
  const r = useMemo(() => encode(kind, value), [kind, value]);
  const mod = Number.isFinite(s.module) && s.module >= 1 ? s.module : 2;
  const h = Number.isFinite(s.height) && s.height >= 10 ? s.height : 80;
  const draw = useMemo(() => (r.bars ? barsSvg(r.bars, { module: mod, height: h, text: s.text, fg: s.fg, bg: s.bg }) : undefined), [r, mod, h, s.text, s.fg, s.bg]);
  const [copied, setCopied] = useState(false);
  const info = KINDS.find((k) => k.id === kind)!;
  const prefix = r.bars && kind === 'ean13' ? gs1Prefix(r.bars.value) : r.bars && kind === 'upca' ? 'USA and Canada (UPC)' : undefined;
  const name = `${info.name.replace(/\W+/g, '').toLowerCase()}-${(r.bars?.value ?? 'barcode').replace(/[^\w-]+/g, '-').slice(0, 40)}`;
  const low = contrast(s.fg, s.bg) < 3;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => r.bars?.value ?? ''}
      copyLabel="Copy value"
      panel={
        <>
          {!fixed && <PickGrid label="Type" value={s.kind} onChange={(k) => set({ kind: k })} options={KINDS.map((k) => ({ value: k.id, label: k.name }))} />}
          <div className="grid grid-cols-2 gap-2">
            <NumInput label="Bar width" value={s.module} onChange={(module) => set({ module })} unit="px" min={1} max={8} integer />
            <NumInput label="Height" value={s.height} onChange={(height) => set({ height })} unit="px" min={10} max={600} />
          </div>
          <Check label="Show the numbers under it" checked={s.text} onChange={(text) => set({ text })} />
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Bars" value={s.fg} onChange={(fg) => set({ fg })} />
            <ColorField label="Background" value={s.bg} onChange={(bg) => set({ bg })} />
          </div>
        </>
      }
    >
      <Inputs cols={1}>
        <TextIn label={kind === 'code128' || kind === 'code39' ? 'Text' : 'Number'} value={value} onChange={(v) => set({ values: { ...s.values, [kind]: v } })} big mono error={r.error} hint={r.note ?? info.hint} />
      </Inputs>
      {draw && r.bars && (
        <section className="card flex flex-col items-center gap-3 p-4" data-barcode={kind}>
          <div className="max-w-full overflow-x-auto rounded-lg border border-line [&>svg]:block" dangerouslySetInnerHTML={{ __html: draw.svg }} data-barcode-svg />
          <div className="text-[13px] text-ink2" data-barcode-info>
            {info.name} · {r.bars.value}
            {prefix ? ` · prefix: ${prefix}` : ''} · {draw.width}×{draw.height} px
          </div>
          {low && <p className="m-0 text-[13px] text-danger" role="alert">The colours are too close for scanners.</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={async () => downloadBlob(await svgToPng(draw.svg, draw.width * 2), `${name}.png`)}>
              <Icon d="M12 4v11M7 10l5 5 5-5M5 20h14" />
              PNG
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => downloadBlob(new Blob([draw.svg], { type: 'image/svg+xml' }), `${name}.svg`)}>
              SVG
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(draw.svg, draw.width * 2) })]);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                } catch {
                  /* not allowed here */
                }
              }}
            >
              {copied ? 'Copied' : 'Copy image'}
            </button>
          </div>
        </section>
      )}
    </CalcLayout>
  );
}
