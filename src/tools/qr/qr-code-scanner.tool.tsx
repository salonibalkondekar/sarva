import { useEffect, useRef, useState } from 'react';
import { CalcLayout } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { readQr } from '../../lib/qr.ts';
import { gs1Check, gs1Prefix } from '../../lib/barcode.ts';

interface Hit {
  id: number;
  format: string;
  text: string;
  from: string;
}

const FORMAT: Record<string, string> = {
  qr_code: 'QR code', ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', upc_e: 'UPC-E', code_128: 'Code 128', code_39: 'Code 39', code_93: 'Code 93',
  itf: 'ITF', codabar: 'Codabar', data_matrix: 'Data Matrix', pdf417: 'PDF417', aztec: 'Aztec',
};

type Detector = { detect: (s: ImageBitmapSource) => Promise<{ format: string; rawValue: string }[]> };
let detector: Promise<Detector | null> | undefined;
function getDetector(): Promise<Detector | null> {
  detector ??= (async () => {
    const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
    if (!BD) return null;
    try {
      const formats = await BD.getSupportedFormats();
      return formats.length ? new BD({ formats }) : null;
    } catch {
      return null;
    }
  })();
  return detector;
}

/** Every code in a picture: the browser's own reader when there is one, and jsQR for QR codes. */
async function readPicture(file: Blob): Promise<{ format: string; text: string }[]> {
  const out: { format: string; text: string }[] = [];
  const det = await getDetector();
  if (det) {
    try {
      const bmp = await createImageBitmap(file);
      for (const r of await det.detect(bmp)) out.push({ format: r.format, text: r.rawValue });
      bmp.close();
    } catch {
      /* fall through to jsQR */
    }
  }
  if (!out.some((o) => o.format === 'qr_code')) {
    const t = await readQr(file).catch(() => null);
    if (t && !out.some((o) => o.text === t)) out.push({ format: 'qr_code', text: t });
  }
  return out;
}

/** Plain-language reading of what a code holds. */
function meaning(h: Hit): { title: string; rows: [string, string][]; link?: string } {
  const t = h.text;
  if (/^https?:\/\//i.test(t)) {
    let host = '';
    try {
      host = new URL(t).hostname;
    } catch {
      /* odd link */
    }
    return { title: `Link to ${host || 'a website'}`, rows: [], link: t };
  }
  if (/^WIFI:/i.test(t)) {
    const get = (k: string) => {
      const m = new RegExp(`[:;]${k}:((?:\\\\.|[^;])*)`, 'i').exec(t);
      return m ? m[1].replace(/\\(.)/g, '$1') : '';
    };
    return { title: 'Wi-Fi network', rows: [['Network', get('S')], ['Password', get('P') || '(none)'], ['Security', get('T') || 'None'], ...(get('H') === 'true' ? ([['Hidden', 'Yes']] as [string, string][]) : [])] };
  }
  if (/^upi:\/\/pay/i.test(t)) {
    const p = new URLSearchParams(t.slice(t.indexOf('?') + 1));
    return {
      title: 'UPI payment',
      rows: [['Pay to', p.get('pa') ?? ''], ['Name', p.get('pn') ?? ''], ['Amount', p.get('am') ? `₹${p.get('am')}` : 'Payer chooses'], ...(p.get('tn') ? ([['Note', p.get('tn')!]] as [string, string][]) : [])].filter(([, v]) => v) as [string, string][],
    };
  }
  if (/^BEGIN:VCARD/i.test(t)) {
    const get = (k: string) => (new RegExp(`^${k}[^:\\n]*:(.*)$`, 'im').exec(t)?.[1] ?? '').replace(/\\([,;\\])/g, '$1').replace(/\\n/g, ' ').trim();
    return { title: 'Contact card', rows: ([['Name', get('FN')], ['Company', get('ORG')], ['Phone', get('TEL')], ['Email', get('EMAIL')], ['Website', get('URL')]] as [string, string][]).filter(([, v]) => v) };
  }
  if (/^mailto:/i.test(t)) return { title: 'Email', rows: [['To', decodeURIComponent(t.slice(7).split('?')[0])]], link: t };
  if (/^tel:/i.test(t)) return { title: 'Phone number', rows: [['Call', t.slice(4)]], link: t };
  if (/^SMSTO:/i.test(t)) {
    const [, num, ...msg] = t.split(':');
    return { title: 'Text message', rows: [['To', num], ['Message', msg.join(':')]] };
  }
  if (/^(ean_13|upc_a|ean_8|itf)$/.test(h.format) && /^\d+$/.test(t)) {
    const ok = gs1Check(t.slice(0, -1)) === Number(t.at(-1));
    const pre = h.format === 'ean_13' ? gs1Prefix(t) : undefined;
    return { title: 'Product number', rows: [['Check digit', ok ? 'Correct' : 'Wrong'], ...(pre ? ([['Registered in', pre]] as [string, string][]) : [])] };
  }
  return { title: 'Text', rows: [] };
}

export default function QrCodeScanner() {
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [cam, setCam] = useState<'off' | 'starting' | 'on'>('off');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const seen = useRef(new Set<string>());
  const nextId = useRef(1);

  const add = (list: { format: string; text: string }[], from: string) => {
    const fresh = list.filter((r) => !seen.current.has(`${r.format}|${r.text}`) || from !== 'Camera');
    for (const r of fresh) seen.current.add(`${r.format}|${r.text}`);
    if (fresh.length) setHits((h) => [...fresh.map((r) => ({ id: nextId.current++, format: r.format, text: r.text, from })), ...h].slice(0, 50));
    return fresh.length;
  };

  const intake = useFileIntake(async (files) => {
    const pics = files.filter((f) => f.type.startsWith('image/'));
    if (!pics.length) return setNote('That isn’t a picture. Use a photo or screenshot of the code.');
    setBusy(true);
    setNote(null);
    let found = 0;
    for (const f of pics) found += add(await readPicture(f), f.name || 'Pasted picture');
    setBusy(false);
    if (!found) setNote('No code found. Try a sharper, closer picture with the whole code in it.');
  });

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCam('off');
  };
  useEffect(() => stop, []);

  const start = async (face = facing) => {
    setNote(null);
    setCam('starting');
    try {
      stream.current?.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 1280 } }, audio: false });
      stream.current = s;
      setCam('on');
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch (e) {
      setCam('off');
      setNote((e as Error).name === 'NotAllowedError' ? 'The camera was blocked. Allow it in the browser’s address bar, or use a picture instead.' : 'No camera could be opened here. Use a picture instead.');
    }
  };

  // Look at a frame every 300 ms while the camera is on.
  useEffect(() => {
    if (cam !== 'on') return;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const loop = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const det = await getDetector();
        let found: { format: string; text: string }[] = [];
        if (det) found = (await det.detect(v).catch(() => [])).map((r) => ({ format: r.format, text: r.rawValue }));
        else {
          canvas.width = v.videoWidth;
          canvas.height = v.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0);
          const { default: jsQR } = await import('jsqr');
          const r = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (r?.data) found = [{ format: 'qr_code', text: r.data }];
        }
        if (found.length && add(found, 'Camera') && navigator.vibrate) navigator.vibrate(60);
      }
      setTimeout(loop, 300);
    };
    void loop();
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam]);

  return (
    <CalcLayout onReset={() => (setHits([]), seen.current.clear(), setNote(null))}>
      <section {...intake.dropProps} className={`card flex flex-col items-center gap-3 border-2 border-dashed p-5 text-center ${intake.over ? 'border-accent-strong bg-accent-soft' : 'border-line'}`} data-scan>
        <FileInput intake={intake} accept="image/*" />
        {cam !== 'off' ? (
          <div className="relative w-full max-w-[520px] overflow-hidden rounded-xl bg-black">
            <video ref={video} className="block aspect-[4/3] w-full object-cover" muted playsInline data-video />
            <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.25)]" />
          </div>
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-on-accent">
            <Icon d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10" size={22} />
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {cam === 'off' ? (
            <button type="button" className="btn btn-primary" onClick={() => start()}>
              Use the camera
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={stop}>
                Stop the camera
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  const f = facing === 'environment' ? 'user' : 'environment';
                  setFacing(f);
                  void start(f);
                }}
              >
                Switch camera
              </button>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={intake.open}>
            Choose a picture
          </button>
        </div>
        <p className="m-0 text-[13px] text-ink2">{busy ? 'Reading…' : cam === 'on' ? 'Hold the code inside the frame.' : 'Or drop or paste a screenshot. QR codes and barcodes both work.'}</p>
      </section>
      {note && (
        <p className="m-0 rounded-xl bg-surface2 p-3 text-[14px] text-ink2" role="status" data-note>
          {note}
        </p>
      )}
      {hits.map((h) => {
        const m = meaning(h);
        return (
          <section key={h.id} className="card flex flex-col gap-2 p-3.5" data-hit={h.format}>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-surface2 px-2 py-0.5 text-[12px] font-medium text-ink2">{FORMAT[h.format] ?? h.format}</span>
              <h2 className="m-0 truncate text-[14px] font-semibold" data-meaning>{m.title}</h2>
              <span className="ml-auto truncate text-[12px] text-muted">{h.from}</span>
            </div>
            <p className="m-0 rounded-lg bg-surface2 px-3 py-2 font-mono text-[13px] whitespace-pre-wrap [overflow-wrap:anywhere]" data-text>
              {h.text}
            </p>
            {m.rows.length > 0 && (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
                {m.rows.map(([k, v]) => (
                  <div key={k} className="contents" data-field={k}>
                    <dt className="text-ink2">{k}</dt>
                    <dd className="m-0 font-medium [overflow-wrap:anywhere]">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap gap-2">
              <CopyBtn small text={() => h.text} />
              {m.link && (
                <a className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" href={m.link} target="_blank" rel="noopener noreferrer nofollow">
                  Open
                </a>
              )}
              {m.title === 'Wi-Fi network' && <CopyBtn small label="Copy password" text={() => m.rows.find(([k]) => k === 'Password')?.[1] ?? ''} />}
            </div>
          </section>
        );
      })}
    </CalcLayout>
  );
}
