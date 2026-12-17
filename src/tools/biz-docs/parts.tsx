import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { readNumber } from '../../lib/calc/expr.ts';
import { plainNum } from '../../lib/calc/format.ts';
import { openPdfJs, renderPage } from '../../lib/pdfjs.ts';
import { Icon } from '../../ui/fields.tsx';

export const lab = 'flex min-w-0 flex-col gap-1 text-[12.5px] font-medium text-ink2';
const boxCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-2.5 text-[14px] text-ink outline-none focus:border-accent-strong';

/** Remembered on this device. */
export function useStore<T>(key: string, initial: T | (() => T)): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const k = `sarva:biz:${key}`;
  const [v, setV] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    try {
      const raw = localStorage.getItem(k);
      if (raw) setV(JSON.parse(raw));
      else setV(typeof initial === 'function' ? (initial as () => T)() : initial);
    } catch {
      /* defaults */
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  const set = useCallback(
    (n: T | ((p: T) => T)) =>
      setV((prev) => {
        const next = typeof n === 'function' ? (n as (p: T) => T)(prev) : n;
        try {
          localStorage.setItem(k, JSON.stringify(next, (_k, x) => (typeof x === 'number' && !Number.isFinite(x) ? null : x)));
        } catch {
          /* full or blocked: still works for this visit */
        }
        return next;
      }),
    [k],
  );
  return [v, set, ready];
}

export function Section({ title, right, children, id }: { title: string; right?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="card flex flex-col gap-3 p-3.5" aria-label={title} data-section={id}>
      <div className="flex min-h-6 items-center gap-2">
        <h2 className="m-0 text-[13px] font-semibold text-ink">{title}</h2>
        {right && <div className="ml-auto flex items-center gap-1.5">{right}</div>}
      </div>
      {children}
    </section>
  );
}

export function Grid({ children, min = 160 }: { children: ReactNode; min?: number }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
      {children}
    </div>
  );
}

export function Txt({ label, value, onChange, placeholder, area, rows = 3, list, error, type = 'text', className = '', hideLabel }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; area?: boolean; rows?: number; list?: string; error?: string; type?: string; className?: string; hideLabel?: boolean }) {
  const id = useId();
  return (
    <div className={`${lab} ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : ''}>
        {label}
      </label>
      {area ? (
        <textarea id={id} className={`${boxCls} h-auto resize-y py-1.5 leading-snug`} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type={type} className={`${boxCls} ${error ? 'border-danger' : ''}`} value={value} placeholder={placeholder} list={list} autoComplete="off" onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} />
      )}
      {error && (
        <span className="text-xs font-normal text-danger" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** A number box that keeps what you type (so "1." stays) and accepts sums like 1200*3. */
export function Num({ label, value, onChange, unit, placeholder, hideLabel, className = '' }: { label: string; value: number; onChange: (v: number) => void; unit?: string; placeholder?: string; hideLabel?: boolean; className?: string }) {
  const id = useId();
  const [text, setText] = useState(Number.isFinite(value) ? plainNum(value) : '');
  const last = useRef(value);
  useEffect(() => {
    if (Object.is(value, last.current)) return;
    last.current = value;
    setText(Number.isFinite(value) ? plainNum(value) : '');
  }, [value]);
  const bad = text.trim() !== '' && !Number.isFinite(readNumber(text) ?? NaN);
  return (
    <div className={`${lab} ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : ''}>
        {label}
      </label>
      <span className={`flex h-9 items-center rounded-lg border bg-surface focus-within:border-accent-strong ${bad ? 'border-danger' : 'border-line-strong'}`}>
        <input
          id={id}
          className="h-full w-full min-w-0 border-0 bg-transparent px-2.5 text-[14px] text-ink tabular-nums outline-none"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            const n = e.target.value.trim() === '' ? NaN : (readNumber(e.target.value) ?? NaN);
            if (e.target.value.trim() === '' || Number.isFinite(n)) {
              last.current = n;
              onChange(n);
            }
          }}
        />
        {unit && <span className="flex-none pr-2.5 text-[12.5px] text-muted">{unit}</span>}
      </span>
    </div>
  );
}

export function SmallBtn({ label, onClick, icon, pressed, danger }: { label: string; onClick: () => void; icon?: string; pressed?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[12.5px] font-medium ${pressed ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'} ${danger ? 'hover:text-danger' : ''}`} onClick={onClick} aria-pressed={pressed}>
      {icon && <Icon d={icon} size={14} />}
      {label}
    </button>
  );
}

export function IconBtn({ label, d, onClick, disabled }: { label: string; d: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-quiet h-8 w-8 flex-none disabled:opacity-30" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon d={d} size={15} />
    </button>
  );
}

/** Any picture → a PNG (or JPEG for photos) data URL no wider than max px. */
export async function imageToDataUrl(file: Blob, max = 600): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * s));
  cv.height = Math.max(1, Math.round(bmp.height * s));
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  const jpeg = file.type === 'image/jpeg';
  return cv.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.88);
}

export function ImagePick({ label, value, onChange, max = 600, hideLabel }: { label: string; value: string; onChange: (v: string) => void; max?: number; hideLabel?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  return (
    <div className={lab}>
      <span className={hideLabel ? 'sr-only' : ''}>{label}</span>
      <div className="flex items-center gap-2">
        {value ? <img src={value} alt="" className="h-9 max-w-[120px] rounded border border-line object-contain" /> : null}
        <SmallBtn label={value ? 'Change' : hideLabel ? `Add ${label.toLowerCase()}` : 'Add picture'} icon="M12 5v14M5 12h14" onClick={() => input.current?.click()} />
        {value && <SmallBtn label="Remove" onClick={() => onChange('')} danger />}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={label}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              setErr('');
              onChange(await imageToDataUrl(f, max));
            } catch {
              setErr('That picture couldn’t be read. Try a PNG or JPEG.');
            }
          }}
        />
      </div>
      {err && <span className="text-xs font-normal text-danger">{err}</span>}
    </div>
  );
}

/** Sign with a finger or mouse. Gives a transparent PNG. */
export function SignPad({ onDone, onCancel }: { onDone: (png: string) => void; onCancel: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = cv.current!;
    const r = window.devicePixelRatio || 1;
    c.width = c.clientWidth * r;
    c.height = c.clientHeight * r;
    const g = c.getContext('2d')!;
    g.scale(r, r);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 2.2;
    g.strokeStyle = '#1a2230';
  }, []);
  const pos = (e: React.PointerEvent) => {
    const b = cv.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={cv}
        className="h-32 w-full touch-none rounded-lg border border-dashed border-line-strong bg-white"
        aria-label="Signature pad"
        data-signpad
        onPointerDown={(e) => {
          drawing.current = true;
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
          const g = cv.current!.getContext('2d')!;
          const [x, y] = pos(e);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 0.1, y + 0.1);
          g.stroke();
          setEmpty(false);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const g = cv.current!.getContext('2d')!;
          const [x, y] = pos(e);
          g.lineTo(x, y);
          g.stroke();
        }}
        onPointerUp={() => (drawing.current = false)}
      />
      <div className="flex gap-2">
        <SmallBtn label="Use this signature" onClick={() => !empty && onDone(trimCanvas(cv.current!))} />
        <SmallBtn
          label="Clear"
          onClick={() => {
            const c = cv.current!;
            c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
            setEmpty(true);
          }}
        />
        <SmallBtn label="Cancel" onClick={onCancel} />
      </div>
    </div>
  );
}

function trimCanvas(c: HTMLCanvasElement): string {
  const g = c.getContext('2d')!;
  const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return '';
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 9;
  out.height = y1 - y0 + 9;
  out.getContext('2d')!.drawImage(c, x0 - 4, y0 - 4, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

// ── Currency search ──

let allCodes: string[] | undefined;
const names = new Map<string, string>();
function currencyList(): string[] {
  if (!allCodes) {
    try {
      allCodes = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('currency');
    } catch {
      allCodes = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY', 'CNY'];
    }
  }
  return allCodes;
}
export function currencyName(code: string): string {
  let n = names.get(code);
  if (!n) {
    try {
      n = new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) ?? code;
    } catch {
      n = code;
    }
    names.set(code, n);
  }
  return n;
}
export function currencySymbol(code: string): string {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? code;
  } catch {
    return code;
  }
}
const COMMON = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'];

export function CurrencySearch({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => {
    if (!open) return [];
    const t = q.trim().toLowerCase();
    const list = currencyList();
    const all = t ? list.filter((c) => c.toLowerCase().includes(t) || currencyName(c).toLowerCase().includes(t) || currencySymbol(c).toLowerCase() === t) : [...COMMON, ...list.filter((c) => !COMMON.includes(c))];
    return all.slice(0, 40);
  }, [q, open]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const pick = (c: string) => {
    onChange(c);
    setOpen(false);
    setQ('');
  };
  return (
    <div className={`${lab} relative`} ref={boxRef}>
      <label htmlFor={id}>Currency</label>
      <input
        id={id}
        className={boxCls}
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${id}-list`}
        autoComplete="off"
        value={open ? q : `${value} · ${currencyName(value)}`}
        placeholder="Code or name"
        onFocus={(e) => {
          setOpen(true);
          setQ('');
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setOpen(true);
          setQ(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, hits.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && hits[active]) {
            e.preventDefault();
            pick(hits[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute top-full right-0 left-0 z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-line-strong bg-surface p-1 shadow-lg">
          {hits.map((c, i) => (
            <li
              key={c}
              role="option"
              aria-selected={i === active}
              data-currency={c}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] ${i === active ? 'bg-accent-soft' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                pick(c);
              }}
              onPointerEnter={() => setActive(i)}
            >
              <span className="w-10 font-mono text-[12px] text-ink2">{c}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{currencyName(c)}</span>
              <span className="text-muted">{currencySymbol(c)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Live preview: the real PDF, drawn by PDF.js ──

export function Preview({ make, deps, onOpen }: { make: () => Promise<Uint8Array>; deps: unknown[]; onOpen?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let dead = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const bytes = await make();
        if (dead) return;
        const pdf = await openPdfJs(bytes);
        const w = host.current?.clientWidth || 300;
        const canvases: HTMLCanvasElement[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const cv = await renderPage(pdf, i, { scale: ((w * (window.devicePixelRatio || 1)) / (await pdf.getPage(i)).getViewport({ scale: 1 }).width) });
          cv.style.width = '100%';
          cv.style.height = 'auto';
          cv.className = 'block rounded-md border border-line bg-white shadow-sm';
          cv.dataset.page = String(i);
          canvases.push(cv);
        }
        await pdf.loadingTask.destroy();
        if (dead || !host.current) return;
        host.current.replaceChildren(...canvases);
        setPages(canvases.length);
        setErr('');
      } catch (e) {
        if (!dead) setErr(e instanceof Error ? e.message : 'The preview couldn’t be drawn.');
      } finally {
        if (!dead) setBusy(false);
      }
    }, 220);
    return () => {
      dead = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return (
    <div className="flex flex-col gap-2" data-preview data-busy={busy ? '1' : '0'} data-pages={pages}>
      <div className="flex items-center gap-2 text-[12.5px] text-ink2">
        <span className="font-medium">Preview</span>
        <span className="text-muted">{pages > 1 ? `${pages} pages` : ''}</span>
        {onOpen && (
          <button type="button" className="ml-auto inline-flex items-center gap-1 text-[12.5px] font-medium text-accent-strong hover:underline" onClick={onOpen}>
            <Icon d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" size={13} />
            Full size
          </button>
        )}
      </div>
      <div ref={host} className="flex max-h-[62vh] flex-col gap-2 overflow-auto lg:max-h-none" onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? -1 : undefined} />
      {err && <p className="m-0 text-[12.5px] text-danger">{err}</p>}
    </div>
  );
}

/** A plain modal over the page. */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const close = () => onClose();
    d.addEventListener('close', close);
    return () => d.removeEventListener('close', close);
  }, [onClose]);
  return (
    <dialog ref={ref} className={`m-auto max-h-[92vh] w-[calc(100vw-24px)] ${wide ? 'max-w-[900px]' : 'max-w-[640px]'} overflow-hidden rounded-xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40`} aria-label={title} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="m-0 text-[15px] font-semibold">{title}</h2>
        <button type="button" className="icon-quiet ml-auto h-8 w-8" aria-label="Close" onClick={() => ref.current?.close()}>
          <Icon d="M6 6l12 12M18 6L6 18" />
        </button>
      </div>
      <div className="max-h-[calc(92vh-56px)] overflow-auto p-4">{children}</div>
    </dialog>
  );
}
