import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import { byteLength, readSvg, svgText, SvgError } from '../../lib/design/svg.ts';

export const SVG_ACCEPT = '.svg,.svgz,image/svg+xml';

export interface SvgFile {
  id: number;
  name: string;
  text: string;
  bytes: number;
  error?: string;
}

let n = 0;
const check = (text: string) => {
  try {
    readSvg(text);
    return undefined;
  } catch (e) {
    return e instanceof SvgError ? e.message : 'This SVG couldn’t be read.';
  }
};

/** SVG files opened on this page. They stay in memory only. */
export function useSvgFiles() {
  const [files, setFiles] = useState<SvgFile[]>([]);
  const [sel, setSel] = useState(0);
  const add = async (list: File[]) => {
    const got: SvgFile[] = [];
    for (const f of list) {
      if (!/\.svgz?$/i.test(f.name) && f.type !== 'image/svg+xml') {
        got.push({ id: ++n, name: f.name, text: '', bytes: f.size, error: 'This isn’t an SVG file.' });
        continue;
      }
      try {
        const text = await svgText(f);
        got.push({ id: ++n, name: f.name.replace(/\.svgz$/i, '.svg'), text, bytes: byteLength(text), error: check(text) });
      } catch {
        got.push({ id: ++n, name: f.name, text: '', bytes: f.size, error: 'This file couldn’t be opened.' });
      }
    }
    setFiles((cur) => {
      setSel(cur.length);
      return [...cur, ...got];
    });
  };
  const addText = (text: string, name = 'pasted.svg') => {
    const f = { id: ++n, name, text, bytes: byteLength(text), error: check(text) };
    setFiles((cur) => {
      setSel(cur.length);
      return [...cur, f];
    });
  };
  const update = (id: number, text: string) => setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, text, bytes: byteLength(text), error: check(text) } : f)));
  const remove = (id: number) =>
    setFiles((cur) => {
      const next = cur.filter((f) => f.id !== id);
      setSel((s) => Math.max(0, Math.min(s, next.length - 1)));
      return next;
    });
  const clear = () => (setFiles([]), setSel(0));
  const cur = files[Math.min(sel, files.length - 1)];
  return { files, sel: Math.min(sel, Math.max(0, files.length - 1)), setSel, cur, add, addText, update, remove, clear };
}

/** The empty page: drop files, paste code, or try the sample. */
export function SvgStart({ title, hint, multiple = true, onFiles, onText }: { title: string; hint?: string; multiple?: boolean; onFiles: (f: File[]) => void; onText: (t: string, name?: string) => void }) {
  const [paste, setPaste] = useState('');
  return (
    <div className="flex w-full flex-col items-center gap-4 py-6">
      <Dropzone variant="hero" title={title} hint={hint} accept={SVG_ACCEPT} multiple={multiple} onFiles={onFiles} />
      <div className="flex w-full max-w-xl flex-col gap-2">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Or paste SVG code
          <textarea className="field min-h-[96px] font-mono text-[12.5px]" value={paste} spellCheck={false} placeholder="<svg xmlns=&quot;http://www.w3.org/2000/svg&quot; …" onChange={(e) => setPaste(e.target.value)} />
        </label>
        <div className="flex gap-2">
          <button type="button" className="btn" disabled={!paste.trim()} onClick={() => onText(paste)}>
            Use this code
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onText(SAMPLE, 'hills.svg')}>
            Use a sample
          </button>
        </div>
      </div>
    </div>
  );
}

export type Backdrop = 'checks' | 'light' | 'dark';
export const BACKDROP: Record<Backdrop, CSSProperties> = {
  checks: { backgroundColor: '#fff', backgroundImage: 'conic-gradient(#e4e4e7 25%, transparent 0 50%, #e4e4e7 0 75%, transparent 0)', backgroundSize: '16px 16px' },
  light: { background: '#ffffff' },
  dark: { background: '#18181b' },
};

export function BackdropPick({ value, onChange }: { value: Backdrop; onChange: (b: Backdrop) => void }) {
  const names: Record<Backdrop, string> = { checks: 'Checks', light: 'White', dark: 'Dark' };
  return (
    <div className="flex gap-1 rounded-lg bg-white/80 p-1 shadow-sm" role="group" aria-label="Behind the picture">
      {(Object.keys(BACKDROP) as Backdrop[]).map((b) => (
        <button key={b} type="button" aria-pressed={b === value} aria-label={names[b]} title={names[b]} onClick={() => onChange(b)} className={`h-5 w-5 rounded border ${b === value ? 'border-zinc-900 ring-1 ring-zinc-900' : 'border-zinc-300'}`} style={BACKDROP[b]} />
      ))}
    </div>
  );
}

/** Draws SVG text as an image. Browsers never run scripts or fetch outside files for SVG images. */
export function SvgImg({ text, className = '', style, alt = '' }: { text: string; className?: string; style?: CSSProperties; alt?: string }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })), [text]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <img src={url} alt={alt} className={className} style={style} draggable={false} data-svgimg />;
}

export const SAMPLE = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Generator: a drawing app, sample file -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="480" height="320" viewBox="0 0 480 320" version="1.1" id="svg1" inkscape:version="1.3">
  <title>Hills at sunrise</title>
  <metadata id="metadata1"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></metadata>
  <defs id="defs1">
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFD7A8"/>
      <stop offset="1" stop-color="#FFF4E6"/>
    </linearGradient>
    <linearGradient id="unused"><stop offset="0" stop-color="#000000"/></linearGradient>
  </defs>
  <g id="layer1" inkscape:label="Sky">
    <rect x="0.000" y="0.000" width="480.000" height="320.000" fill="url(#sky)"/>
    <circle cx="360.0000" cy="110.0000" r="42.0000" fill="#FF8A3D" stroke="none"/>
  </g>
  <g id="layer2" inkscape:label="Hills">
    <g>
      <path d="M 0.0000 240.0000 C 80.0000 180.0000 160.0000 200.0000 240.0000 230.0000 C 320.0000 260.0000 400.0000 210.0000 480.0000 220.0000 L 480.0000 320.0000 L 0.0000 320.0000 Z" fill="#7FB77E"/>
      <path d="M 0 280 C 100 250 200 260 300 285 C 380 305 440 290 480 280 L 480 320 L 0 320 Z" fill="rgb(63, 125, 88)"/>
    </g>
  </g>
  <text x="24" y="44" font-family="Georgia, serif" font-size="22" fill="#5A3E2B">Good morning</text>
</svg>
`;
