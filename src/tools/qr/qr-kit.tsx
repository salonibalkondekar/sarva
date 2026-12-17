import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Icon } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { contrast, qrBytes, qrMatrix, qrSvg, svgToPng, type Ecc, type QrStyle } from '../../lib/qrdraw.ts';

export interface QrLook extends QrStyle {
  ecc: Ecc;
  png: number;
}

const DEFAULT: QrLook = { ecc: 'M', fg: '#111111', bg: '#ffffff', margin: 4, round: false, png: 1024, logoSize: 0.22 };

/** One look for every QR tool, remembered on this device. The logo isn't saved. */
export function useQrLook() {
  const [look, set, reset] = useSaved<QrLook>('qrlook', DEFAULT);
  const [logo, setLogo] = useState<string | undefined>();
  return { look: { ...look, logo }, set, reset: () => (reset(), setLogo(undefined)), logo, setLogo };
}

export function QrOptions({ q }: { q: ReturnType<typeof useQrLook> }) {
  const file = useRef<HTMLInputElement>(null);
  const { look, set } = q;
  return (
    <>
      <Segmented label="Error correction" name="qr-ecc" value={look.ecc} onChange={(ecc) => set({ ecc })} options={[{ value: 'L', label: 'L 7%' }, { value: 'M', label: 'M 15%' }, { value: 'Q', label: 'Q 25%' }, { value: 'H', label: 'H 30%' }]} />
      <Segmented label="Dots" name="qr-dots" value={look.round ? 'round' : 'square'} onChange={(v) => set({ round: v === 'round' })} options={[{ value: 'square', label: 'Square' }, { value: 'round', label: 'Round' }]} />
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Code" value={look.fg} onChange={(fg) => set({ fg })} />
        <ColorField label="Background" value={look.bg} onChange={(bg) => set({ bg })} />
      </div>
      <Segmented label="Margin" name="qr-margin" value={look.margin} onChange={(margin) => set({ margin })} options={[{ value: 0, label: 'None' }, { value: 2, label: 'Small' }, { value: 4, label: 'Standard' }]} />
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-ink2">Logo in the middle</span>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost h-9 flex-1" onClick={() => file.current?.click()}>
            {q.logo ? 'Change picture' : 'Add a picture'}
          </button>
          {q.logo && (
            <button type="button" className="btn btn-ghost h-9" onClick={() => q.setLogo(undefined)}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Logo picture"
          data-logo-input
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const url = await new Promise<string>((ok) => {
              const r = new FileReader();
              r.onload = () => ok(String(r.result));
              r.readAsDataURL(f);
            });
            q.setLogo(url);
            if (look.ecc !== 'H') set({ ecc: 'H' });
          }}
        />
      </div>
      <Segmented label="PNG size" name="qr-png" value={look.png} onChange={(png) => set({ png })} options={[{ value: 512, label: '512' }, { value: 1024, label: '1024' }, { value: 2048, label: '2048' }]} />
    </>
  );
}

/** The code, what it holds, and buttons to save it. */
export function QrOut({ text, look, name, caption, children }: { text: string; look: QrLook; name: string; caption?: ReactNode; children?: ReactNode }) {
  const r = useMemo(() => (text ? qrMatrix(text, look.ecc) : {}), [text, look.ecc]);
  const svg = useMemo(() => (r.m ? qrSvg(r.m, look) : ''), [r, look]);
  const [copied, setCopied] = useState(false);
  const low = contrast(look.fg, look.bg) < 3;
  const lightOnDark = contrast(look.fg, '#000000') > contrast(look.bg, '#000000');
  if (!text) return null;
  if (r.error) return <p className="m-0 rounded-xl bg-danger-soft p-3 text-[14px] text-danger" role="alert">{r.error}</p>;
  return (
    <section className="card flex flex-col items-center gap-3 p-4 sm:flex-row sm:items-start" data-qr>
      <div className="w-[min(100%,280px)] flex-none overflow-hidden rounded-lg border border-line [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} data-qr-svg />
      <div className="flex min-w-0 flex-1 flex-col gap-2 self-stretch">
        {caption && <div className="text-[14px] text-ink [overflow-wrap:anywhere]">{caption}</div>}
        <div className="text-[13px] text-ink2" data-qr-info>
          Version {r.m!.version} · {r.m!.size}×{r.m!.size} squares · {qrBytes(text).toLocaleString()} bytes · error correction {look.ecc}
        </div>
        {low && <p className="m-0 text-[13px] text-danger" role="alert">The colours are too close: many phones won’t read this.</p>}
        {!low && lightOnDark && <p className="m-0 text-[13px] text-[var(--warn)]">Light code on a dark background: some older scanners can’t read it.</p>}
        {look.logo && look.ecc !== 'H' && <p className="m-0 text-[13px] text-[var(--warn)]">With a logo, use error correction H so the covered part can be recovered.</p>}
        {children}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <button type="button" className="btn btn-primary" onClick={async () => downloadBlob(await svgToPng(svg, look.png), `${name}.png`)}>
            <Icon d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            PNG
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`)}>
            SVG
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(svg, look.png) })]);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              } catch {
                /* clipboard images not allowed here */
              }
            }}
          >
            <Icon d={copied ? 'M5 12l5 5L20 7' : 'M9 9h11v11H9zM5 15H4V4h11v1'} />
            {copied ? 'Copied' : 'Copy image'}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Escape text for the WIFI: and MECARD-style formats (\ ; , : " get a backslash). */
export const wifiEsc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

/** vCard text escaping. */
export const vEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Print a small card (Wi-Fi details, a payment code) without the rest of the page. */
export function printCard(title: string, svg: string, lines: [string, string][]) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font-family:system-ui,sans-serif;margin:0;display:flex;justify-content:center;padding:32px}
    .c{border:1.5px solid #222;border-radius:16px;padding:28px 32px;text-align:center;max-width:360px}
    h1{font-size:22px;margin:0 0 16px} svg{width:240px;height:240px} dl{margin:16px 0 0;text-align:left;font-size:15px}
    dt{color:#555;font-size:12px;margin-top:8px} dd{margin:0;font-weight:600;word-break:break-all}
  </style></head><body><div class="c"><h1>${esc(title)}</h1>${svg}<dl>${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div></body></html>`;
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  f.setAttribute('aria-hidden', 'true');
  document.body.appendChild(f);
  const d = f.contentDocument!;
  d.open();
  d.write(html);
  d.close();
  setTimeout(() => {
    f.contentWindow?.print();
    setTimeout(() => f.remove(), 1000);
  }, 150);
}
