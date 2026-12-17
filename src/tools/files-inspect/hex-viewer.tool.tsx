import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { CopyButton } from '../pdf-inspect/common.tsx';
import { ByteSource, findBytes, hex2, parseHex, parseOffset } from '../../lib/files/bytes.ts';
import { detectType, type FileType } from '../../lib/files/magic.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';
import { OneFile } from './shared.tsx';

const ROW = 22;
type Width = 8 | 16 | 32;
type FindMode = 'text' | 'hex';
type Endian = 'little' | 'big';

const printable = (b: number) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.');

function Inspector({ bytes, endian }: { bytes: Uint8Array; endian: Endian }) {
  const le = endian === 'little';
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const have = (n: number) => bytes.length >= n;
  const rows: [string, string][] = [];
  if (have(1)) {
    rows.push(['Binary', bytes[0].toString(2).padStart(8, '0')], ['Int8', String(dv.getInt8(0))], ['UInt8', String(dv.getUint8(0))]);
  }
  if (have(2)) rows.push(['Int16', String(dv.getInt16(0, le))], ['UInt16', String(dv.getUint16(0, le))]);
  if (have(4)) {
    rows.push(['Int32', String(dv.getInt32(0, le))], ['UInt32', String(dv.getUint32(0, le))]);
    const f = dv.getFloat32(0, le);
    rows.push(['Float32', Number.isFinite(f) ? String(Number(f.toPrecision(7))) : String(f)]);
  }
  if (have(8)) {
    rows.push(['Int64', dv.getBigInt64(0, le).toString()], ['UInt64', dv.getBigUint64(0, le).toString()]);
    const d = dv.getFloat64(0, le);
    rows.push(['Float64', Number.isFinite(d) ? String(Number(d.toPrecision(15))) : String(d)]);
  }
  if (have(1)) {
    let ch = '';
    try {
      const len = bytes[0] < 0x80 ? 1 : bytes[0] >= 0xf0 ? 4 : bytes[0] >= 0xe0 ? 3 : bytes[0] >= 0xc0 ? 2 : 0;
      ch = len && have(len) ? new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, len)) : '';
    } catch {
      ch = '';
    }
    rows.push(['UTF-8', ch ? `${JSON.stringify(ch).slice(1, -1)}  U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}` : '—']);
  }
  if (have(4)) {
    const t = dv.getUint32(0, le);
    rows.push(['Unix time', t > 0 && t < 4102444800 ? new Date(t * 1000).toISOString().replace('T', ' ').replace('.000Z', ' UTC') : '—']);
  }
  return (
    <table className="w-full border-collapse text-[12.5px]" aria-label="Value at the cursor" data-inspector>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-line last:border-b-0">
            <td className="whitespace-nowrap py-1 pr-2 text-xs text-muted">{k}</td>
            <td className="break-all py-1 text-right font-mono text-ink" data-value={k}>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Viewer({ file, open, clear }: { file: File; open: (f: File[]) => void; clear: () => void }) {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const src = useMemo(() => new ByteSource(file, () => bump()), [file]);
  const [width, setWidth] = useState<Width>(16);
  const [top, setTop] = useState(0); // first row shown
  const [cursor, setCursor] = useState(0);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [viewRows, setViewRows] = useState(24);
  const [type, setType] = useState<FileType | null>(null);
  const [goTo, setGoTo] = useState('');
  const [goErr, setGoErr] = useState('');
  const [mode, setMode] = useState<FindMode>('text');
  const [needle, setNeedle] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [found, setFound] = useState<{ at: number; len: number } | null>(null);
  const [findMsg, setFindMsg] = useState('');
  const [endian, setEndian] = useState<Endian>('little');
  const [inspect, setInspect] = useState<Uint8Array>(new Uint8Array());
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const rows = Math.max(1, Math.ceil(file.size / width));
  const maxTop = Math.max(0, rows - viewRows);
  const offDigits = Math.max(8, file.size.toString(16).length);
  const selStart = anchor === null ? cursor : Math.min(anchor, cursor);
  const selEnd = anchor === null ? cursor : Math.max(anchor, cursor);
  const selLen = file.size ? selEnd - selStart + 1 : 0;

  useEffect(() => {
    detectType(file).then(setType).catch(() => setType(null));
  }, [file]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewRows(Math.max(4, Math.floor(el.clientHeight / ROW))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    src.read(cursor, cursor + 8).then((b) => live && setInspect(b));
    return () => {
      live = false;
    };
  }, [src, cursor]);

  const clampTop = useCallback((t: number) => Math.max(0, Math.min(maxTop, Math.round(t))), [maxTop]);
  const reveal = useCallback(
    (off: number, centre = false) => {
      const r = Math.floor(off / width);
      setTop((t) => (centre ? clampTop(r - Math.floor(viewRows / 3)) : r < t ? r : r >= t + viewRows ? clampTop(r - viewRows + 1) : t));
    },
    [width, viewRows, clampTop],
  );
  useEffect(() => reveal(cursor, true), [width]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (off: number, extend: boolean) => {
    const o = Math.max(0, Math.min(file.size - 1, off));
    if (extend) setAnchor((a) => (a === null ? cursor : a));
    else setAnchor(null);
    setCursor(o);
    reveal(o);
  };
  const key = (e: React.KeyboardEvent) => {
    const k = e.key;
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: width, ArrowUp: -width, PageDown: width * viewRows, PageUp: -width * viewRows };
    if (k in step) {
      e.preventDefault();
      move(cursor + step[k], e.shiftKey);
    } else if (k === 'Home') {
      e.preventDefault();
      move(e.metaKey || e.ctrlKey ? 0 : cursor - (cursor % width), e.shiftKey);
    } else if (k === 'End') {
      e.preventDefault();
      move(e.metaKey || e.ctrlKey ? file.size - 1 : cursor - (cursor % width) + width - 1, e.shiftKey);
    }
  };
  const offAt = (t: EventTarget | null) => {
    const el = (t as HTMLElement | null)?.closest('[data-off]') as HTMLElement | null;
    return el ? Number(el.dataset.off) : null;
  };

  const doGo = () => {
    const o = parseOffset(goTo, file.size);
    if (o === null) return setGoErr('Type an offset like 0x1F4, 500 or 50%.');
    setGoErr('');
    setAnchor(null);
    setCursor(o);
    reveal(o, true);
    box.current?.focus();
  };
  const needleBytes = mode === 'hex' ? parseHex(needle) : needle ? new TextEncoder().encode(needle) : null;
  const doFind = async (back: boolean) => {
    if (!needleBytes) return setFindMsg(mode === 'hex' ? 'Type bytes as hex, like 50 4B 03 04.' : 'Type something to find.');
    setFindMsg('Searching…');
    const from = found ? (back ? found.at - 1 : found.at + 1) : back ? cursor - 1 : cursor;
    let at = from < 0 && back ? -1 : await findBytes(file, needleBytes, from, back, mode === 'text' && !matchCase);
    let wrapped = false;
    if (at < 0) {
      at = await findBytes(file, needleBytes, back ? file.size - 1 : 0, back, mode === 'text' && !matchCase);
      wrapped = at >= 0;
    }
    if (at < 0) {
      setFound(null);
      return setFindMsg('Not found.');
    }
    setFound({ at, len: needleBytes.length });
    setAnchor(at);
    setCursor(at + needleBytes.length - 1);
    reveal(at, true);
    setFindMsg(`Found at 0x${at.toString(16).toUpperCase()} (${at.toLocaleString()})${wrapped ? ', from the other end' : ''}`);
  };

  const selBlob = () => file.slice(selStart, selEnd + 1);
  const selHex = async () => Array.from(new Uint8Array(await selBlob().slice(0, 1024 * 1024).arrayBuffer()), hex2).join(' ').toUpperCase();
  const selText = async () => new TextDecoder().decode(await selBlob().slice(0, 4 * 1024 * 1024).arrayBuffer());

  // Scrollbar thumb.
  const track = useRef<HTMLDivElement>(null);
  const thumbFrac = Math.min(1, viewRows / rows);
  const posFrac = maxTop ? top / maxTop : 0;
  const dragThumb = (e: React.PointerEvent) => {
    const el = track.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = rect.height * (1 - thumbFrac);
    const set = (y: number) => setTop(clampTop(((y - rect.top - (rect.height * thumbFrac) / 2) / Math.max(1, h)) * maxTop));
    set(e.clientY);
    const mv = (ev: PointerEvent) => set(ev.clientY);
    const up = () => (window.removeEventListener('pointermove', mv), window.removeEventListener('pointerup', up));
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  const lines = [];
  for (let r = top; r < Math.min(rows, top + viewRows + 1); r += 1) {
    const base = r * width;
    const hexCells = [];
    const ascCells = [];
    for (let i = 0; i < width; i += 1) {
      const off = base + i;
      if (off >= file.size) {
        hexCells.push(<span key={i} className={`inline-block w-[2.2ch] ${i % 8 === 7 && i < width - 1 ? 'mr-[1.2ch]' : 'mr-[0.6ch]'}`} />);
        continue;
      }
      const b = src.at(off);
      const inSel = off >= selStart && off <= selEnd && (anchor !== null || off === cursor);
      const isCur = off === cursor;
      const isHit = found && off >= found.at && off < found.at + found.len;
      const cls = `${isCur ? 'outline outline-2 -outline-offset-1 outline-accent-strong' : ''} ${inSel ? 'bg-accent-soft' : isHit ? 'bg-warn-soft' : ''} rounded-[3px]`;
      hexCells.push(
        <span key={i} data-off={off} className={`inline-block w-[2.2ch] text-center ${i % 8 === 7 && i < width - 1 ? 'mr-[1.2ch]' : 'mr-[0.6ch]'} ${b === 0 ? 'text-muted' : 'text-ink'} ${cls}`}>{b === undefined ? '··' : hex2(b).toUpperCase()}</span>,
      );
      ascCells.push(<span key={i} data-off={off} className={`inline-block w-[1ch] text-center ${b !== undefined && (b < 32 || b >= 127) ? 'text-muted' : 'text-ink'} ${cls}`}>{b === undefined ? ' ' : printable(b)}</span>);
    }
    lines.push(
      <div key={r} className="flex h-[22px] items-center whitespace-pre" data-row={r}>
        <span className="mr-[2ch] select-none text-muted">{base.toString(16).toUpperCase().padStart(offDigits, '0')}</span>
        <span className="mr-[1.5ch]">{hexCells}</span>
        <span className="border-l border-line pl-[1.5ch]">{ascCells}</span>
      </div>,
    );
  }

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to view this file instead"
      mainLabel="Bytes"
      wide
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
          <button type="button" className="btn btn-primary" disabled={!selLen} onClick={() => downloadBlob(selBlob(), `${baseName(file.name)} ${selStart.toString(16)}-${selEnd.toString(16)}.bin`)}>
            <Icon d={icons.download} />
            Save selection
          </button>
        </>
      }
      panelTitle="Navigate"
      panel={
        <>
          <form className="flex flex-col gap-1.5" onSubmit={(e) => (e.preventDefault(), doGo())}>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Go to offset
              <span className="flex gap-1.5">
                <input className="field min-w-0 flex-1 font-mono text-[13px]" placeholder="0x1F4, 500 or 50%" value={goTo} onChange={(e) => (setGoTo(e.target.value), setGoErr(''))} />
                <button type="submit" className="btn btn-ghost px-3">Go</button>
              </span>
            </label>
            {goErr && <span role="alert" className="text-xs text-danger">{goErr}</span>}
          </form>
          <form className="flex flex-col gap-2" onSubmit={(e) => (e.preventDefault(), doFind(false))}>
            <Segmented label="Find" name="mode" value={mode} onChange={(m) => (setMode(m), setFound(null), setFindMsg(''))} options={[{ value: 'text', label: 'Text' }, { value: 'hex', label: 'Hex bytes' }]} />
            <span className="flex gap-1.5">
              <input className="field min-w-0 flex-1 font-mono text-[13px]" aria-label="Find" placeholder={mode === 'hex' ? '50 4B 03 04' : 'Text to find'} value={needle} onChange={(e) => (setNeedle(e.target.value), setFound(null), setFindMsg(''))} />
              <button type="button" className="icon-quiet h-9 w-9" aria-label="Find previous" onClick={() => doFind(true)}><Icon d={icons.up} size={14} /></button>
              <button type="submit" className="icon-quiet h-9 w-9" aria-label="Find next"><Icon d={icons.down} size={14} /></button>
            </span>
            {mode === 'text' && <Check label="Match case" checked={matchCase} onChange={(v) => (setMatchCase(v), setFound(null))} />}
            {findMsg && <span className="text-xs text-ink2" role="status" data-find>{findMsg}</span>}
          </form>
          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink2">At 0x{cursor.toString(16).toUpperCase()}</span>
              <div className="seg w-32" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="radiogroup" aria-label="Byte order">
                {(['little', 'big'] as const).map((k) => (
                  <label key={k}><input type="radio" className="sr-only" name="endian" checked={endian === k} onChange={() => setEndian(k)} />{k === 'little' ? 'Little' : 'Big'}</label>
                ))}
              </div>
            </div>
            <Inspector bytes={inspect} endian={endian} />
          </div>
          {selLen > 1 && (
            <div className="flex flex-col gap-1.5 border-t border-line pt-3" data-selection>
              <span className="text-[13px] font-medium text-ink2">{selLen.toLocaleString()} bytes picked</span>
              <span className="font-mono text-xs text-muted">0x{selStart.toString(16).toUpperCase()} – 0x{selEnd.toString(16).toUpperCase()}</span>
              <div className="flex flex-wrap gap-1.5">
                <CopyButton text={selHex} label="Copy hex" />
                <CopyButton text={selText} label="Copy text" />
              </div>
            </div>
          )}
          <Segmented label="Bytes per row" name="width" value={width} onChange={setWidth} options={[{ value: 8, label: '8' }, { value: 16, label: '16' }, { value: 32, label: '32' }]} />
        </>
      }
    >
      <p className="m-0 min-w-0 text-sm text-ink2">
        <strong className="mr-2 inline-block max-w-full truncate align-bottom text-ink">{file.name}</strong>
        <span className="whitespace-nowrap">{formatBytes(file.size)} · {file.size.toLocaleString()} bytes{type ? ` · ${type.name}` : ''}</span>
      </p>
      <div className="flex min-h-0 gap-1.5" style={{ height: 'max(320px, calc(100vh - 200px))' }}>
        <div
          ref={box}
          tabIndex={0}
          role="grid"
          aria-label="Bytes of the file"
          className="relative min-w-0 flex-1 cursor-text select-none overflow-x-auto overflow-y-hidden rounded-xl border border-line bg-surface px-3 py-1.5 font-mono text-[12.5px] leading-[22px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onKeyDown={key}
          onWheel={(e) => setTop((t) => clampTop(t + Math.sign(e.deltaY) * Math.max(1, Math.round(Math.abs(e.deltaY) / ROW))))}
          onMouseDown={(e) => {
            const o = offAt(e.target);
            if (o === null) return;
            box.current?.focus();
            dragging.current = true;
            if (e.shiftKey) setAnchor((a) => (a === null ? cursor : a));
            else setAnchor(o);
            setCursor(o);
          }}
          onMouseMove={(e) => {
            if (!dragging.current) return;
            const o = offAt(e.target);
            if (o !== null) setCursor(o);
          }}
          onMouseUp={() => {
            dragging.current = false;
            if (anchor === cursor) setAnchor(null);
          }}
          data-hex
        >
          {file.size ? lines : <p className="m-0 text-sm text-muted">This file is empty.</p>}
        </div>
        {rows > viewRows && (
          <div ref={track} className="relative w-2.5 flex-none cursor-pointer rounded-full bg-surface2" onPointerDown={dragThumb} aria-hidden="true">
            <div className="absolute left-0 right-0 rounded-full bg-line-strong hover:bg-muted" style={{ height: `${Math.max(4, thumbFrac * 100)}%`, top: `${posFrac * (100 - Math.max(4, thumbFrac * 100))}%` }} />
          </div>
        )}
      </div>
    </ToolLayout>
  );
}

export default function HexViewer() {
  return <OneFile dropTitle="Drop a file to see its bytes" dropHint="Any size: only the part on screen is read.">{(f, open, clear) => <Viewer key={`${f.name}:${f.size}:${f.lastModified}`} file={f} open={open} clear={clear} />}</OneFile>;
}
