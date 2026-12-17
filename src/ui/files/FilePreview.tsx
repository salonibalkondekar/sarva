import { useEffect, useState } from 'react';
import { detectType, textInfo, type FileType } from '../../lib/files/magic.ts';

const TEXT_LIMIT = 256 * 1024;

export function HexDump({ bytes, start = 0, rows = 32 }: { bytes: Uint8Array; start?: number; rows?: number }) {
  const lines: string[] = [];
  for (let r = 0; r < Math.min(rows, Math.ceil(bytes.length / 16)); r += 1) {
    const chunk = bytes.subarray(r * 16, r * 16 + 16);
    const hx = Array.from(chunk, (b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' ');
    const asc = Array.from(chunk, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·')).join('');
    lines.push(`${(start + r * 16).toString(16).padStart(8, '0')}  ${hx}  ${asc}`);
  }
  return <pre className="m-0 overflow-auto whitespace-pre p-3 font-mono text-[12px] leading-5 text-ink2" data-hexdump>{lines.join('\n')}</pre>;
}

type View =
  | { k: 'loading' }
  | { k: 'image' | 'video' | 'audio' | 'pdf'; url: string }
  | { k: 'text'; text: string; cut: boolean; lines: number }
  | { k: 'hex'; bytes: Uint8Array; type: FileType }
  | { k: 'empty' };

/** Shows a file the way it is best seen: picture, player, page, text or bytes. */
export default function FilePreview({ blob, name, onArchive }: { blob: Blob; name: string; onArchive?: () => void }) {
  const [v, setV] = useState<View>({ k: 'loading' });
  const [type, setType] = useState<FileType | null>(null);
  useEffect(() => {
    let live = true;
    let url = '';
    setV({ k: 'loading' });
    (async () => {
      if (!blob.size) return setV({ k: 'empty' });
      const named = Object.assign(blob.slice(0, blob.size, blob.type), { name }) as Blob & { name: string };
      const t = await detectType(named);
      if (!live) return;
      setType(t);
      const typed = (mime: string) => (url = URL.createObjectURL(new Blob([blob], { type: mime })));
      if (t.kind === 'image' && /^(png|jpg|gif|webp|avif|bmp|ico|svg)$/.test(t.ext)) return setV({ k: 'image', url: typed(t.mime) });
      if (t.kind === 'video' && /^(mp4|mov|mkv|m4v)$/.test(t.ext)) return setV({ k: 'video', url: typed(t.ext === 'mkv' ? 'video/webm' : 'video/mp4') });
      if (t.kind === 'audio' && /^(mp3|wav|flac|ogg|m4a|aac)$/.test(t.ext)) return setV({ k: 'audio', url: typed(t.mime) });
      if (t.ext === 'pdf') return setV({ k: 'pdf', url: typed('application/pdf') });
      const head = new Uint8Array(await blob.slice(0, TEXT_LIMIT).arrayBuffer());
      const ti = textInfo(head);
      if (ti && t.kind !== 'archive') {
        const dec = new TextDecoder(ti.encoding === 'UTF-16 LE' ? 'utf-16le' : ti.encoding === 'UTF-16 BE' ? 'utf-16be' : ti.encoding === 'Latin-1 or other' ? 'windows-1252' : 'utf-8');
        const text = dec.decode(head).replace(/^﻿/, '');
        return live && setV({ k: 'text', text, cut: blob.size > TEXT_LIMIT, lines: text.split('\n').length });
      }
      if (live) setV({ k: 'hex', bytes: head.subarray(0, 1024), type: t });
    })().catch(() => live && setV({ k: 'empty' }));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob, name]);

  const frame = 'min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-surface';
  if (v.k === 'loading') return <div className={`${frame} flex items-center justify-center text-sm text-muted`} role="status">Opening…</div>;
  if (v.k === 'empty') return <div className={`${frame} flex items-center justify-center text-sm text-muted`}>This file is empty.</div>;
  if (v.k === 'image') return <div className={`${frame} bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] flex items-center justify-center p-3`}><img src={v.url} alt={name} className="max-h-full max-w-full object-contain" data-preview="image" /></div>;
  if (v.k === 'video') return <div className={`${frame} flex items-center justify-center bg-black`}><video src={v.url} controls className="max-h-full max-w-full" data-preview="video" /></div>;
  if (v.k === 'audio') return <div className={`${frame} flex items-center justify-center p-6`}><audio src={v.url} controls className="w-full max-w-md" data-preview="audio" /></div>;
  if (v.k === 'pdf') return <iframe title={name} src={v.url} className={`${frame} w-full`} data-preview="pdf" />;
  if (v.k === 'text') {
    const lines = v.text.split('\n');
    const shown = lines.slice(0, 4000);
    return (
      <div className={`${frame} flex flex-col`}>
        <div className="min-h-0 flex-1 overflow-auto" data-preview="text">
          <table className="border-collapse font-mono text-[12.5px] leading-5">
            <tbody>
              {shown.map((l, i) => (
                <tr key={i}>
                  <td className="select-none border-r border-line bg-surface2 px-2 text-right align-top text-muted tabular-nums">{i + 1}</td>
                  <td className="whitespace-pre px-3 text-ink">{l || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(v.cut || lines.length > shown.length) && <p className="m-0 border-t border-line px-3 py-1.5 text-xs text-muted">Showing the start of the file.</p>}
      </div>
    );
  }
  if (v.k !== 'hex') return null;
  return (
    <div className={`${frame} flex flex-col`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2 text-[13px]">
        <span className="text-ink2">{type?.kind === 'archive' ? `${type.name}: an archive inside the archive.` : `${v.type.name}. No preview, so here are its first bytes.`}</span>
        {type?.kind === 'archive' && onArchive && <button type="button" className="btn btn-ghost h-8 px-3 text-xs" onClick={onArchive}>Open it</button>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto"><HexDump bytes={v.bytes} rows={64} /></div>
    </div>
  );
}
