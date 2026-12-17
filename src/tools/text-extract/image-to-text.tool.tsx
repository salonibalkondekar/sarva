import { useEffect, useRef, useState } from 'react';
import type Tesseract from 'tesseract.js';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { areaCls, CopyBtn, Pane, quickCounts, saveText } from '../../ui/text/kit.tsx';
import { decodeImage } from '../../lib/image/decode.ts';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName } from '../../lib/format.ts';
import { makeOcrWorker } from '../pdf-convert/ocr.ts';

type Layout = 'auto' | 'block' | 'sparse';

interface Item {
  id: number;
  name: string;
  file: File;
  url: string;
  status: 'waiting' | 'reading' | 'done' | 'failed';
  progress: number;
  text: string;
  confidence: number;
  error?: string;
}

interface S {
  layout: Layout;
  enhance: boolean;
  keepLines: boolean;
}

const PSM: Record<Layout, string> = { auto: '3', block: '6', sparse: '11' };
let nextId = 0;

/** Grey, contrast-stretched and enlarged when small: Tesseract reads that best. */
async function prepare(file: File, enhance: boolean): Promise<HTMLCanvasElement> {
  const d = await decodeImage(file);
  const bmp = d.frames[0].bitmap;
  const scale = enhance && Math.max(bmp.width, bmp.height) < 1400 ? Math.min(3, 1800 / Math.max(bmp.width, bmp.height)) : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  for (const f of d.frames) f.bitmap.close();
  if (enhance) {
    const img = g.getImageData(0, 0, c.width, c.height);
    const px = img.data;
    let lo = 255;
    let hi = 0;
    const lum = new Uint8Array(px.length / 4);
    for (let i = 0, j = 0; i < px.length; i += 4, j += 1) {
      const y = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      lum[j] = y;
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    // Light text on a dark background reads better turned around.
    const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
    const invert = mean < 110;
    const range = Math.max(1, hi - lo);
    for (let i = 0, j = 0; i < px.length; i += 4, j += 1) {
      let y = ((lum[j] - lo) * 255) / range;
      if (invert) y = 255 - y;
      px[i] = px[i + 1] = px[i + 2] = y;
    }
    g.putImageData(img, 0, 0);
  }
  return c;
}

export default function ImageToText() {
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [s, setS] = useState<S>({ layout: 'auto', enhance: true, keepLines: true });
  const [engine, setEngine] = useState('');
  const worker = useRef<Tesseract.Worker | null>(null);
  const busy = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const sRef = useRef(s);
  sRef.current = s;

  const update = (id: number, p: Partial<Item>) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function pump() {
    if (busy.current) return;
    busy.current = true;
    try {
      for (;;) {
        const next = itemsRef.current.find((x) => x.status === 'waiting');
        if (!next) break;
        update(next.id, { status: 'reading', progress: 0 });
        try {
          if (!worker.current) {
            setEngine('Loading the text reader (first time only)…');
            worker.current = await makeOcrWorker((p) => {
              const cur = itemsRef.current.find((x) => x.status === 'reading');
              if (cur) update(cur.id, { progress: p });
            });
            setEngine('');
          }
          await worker.current.setParameters({ tessedit_pageseg_mode: PSM[sRef.current.layout] as never, preserve_interword_spaces: '1', user_defined_dpi: '300' });
          const canvas = await prepare(next.file, sRef.current.enhance);
          const { data } = await worker.current.recognize(canvas);
          update(next.id, { status: 'done', text: (data.text ?? '').replace(/\n{3,}/g, '\n\n').trim(), confidence: data.confidence ?? 0 });
        } catch (e) {
          console.error(e);
          setEngine('');
          update(next.id, { status: 'failed', error: e instanceof Error && /image/i.test(e.message) ? e.message : 'This picture could not be read.' });
        }
      }
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    if (items.some((x) => x.status === 'waiting')) pump();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) add(f);
    });
    return () => {
      worker.current?.terminate();
      itemsRef.current.forEach((x) => URL.revokeObjectURL(x.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function add(files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif|tiff?|bmp|ico|avif|webp)$/i.test(f.name));
    if (!imgs.length) return;
    const fresh: Item[] = imgs.map((file) => ({ id: (nextId += 1), name: file.name || 'pasted image.png', file, url: URL.createObjectURL(file), status: 'waiting', progress: 0, text: '', confidence: 0 }));
    setItems((prev) => [...prev, ...fresh]);
    setSel((cur) => cur ?? fresh[0].id);
  }

  /** Read every picture again with the current settings. */
  function again() {
    setItems((prev) => prev.map((x) => ({ ...x, status: 'waiting', text: '', progress: 0, error: undefined })));
  }

  const intake = useFileIntake(add);
  const done = items.filter((x) => x.status === 'done');
  const joined = () => (done.length > 1 ? done.map((x) => `--- ${x.name} ---\n${tidy(x.text)}`).join('\n\n') : tidy(done[0]?.text ?? ''));
  const tidy = (t: string) => (s.keepLines ? t : t.replace(/([^\n])\n(?!\n)/g, '$1 '));
  const cur = items.find((x) => x.id === sel) ?? items[0];

  if (!items.length) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Dropzone variant="hero" title="Drop pictures to read their text" hint="Photos, scans and screenshots. JPG, PNG, WebP, HEIC and more." accept={IMAGE_ACCEPT} onFiles={add} />
      </div>
    );
  }

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop pictures"
      mainLabel="Pictures"
      actions={
        <>
          <AddButton label="Add pictures" onClick={intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!done.length} onClick={() => saveText(joined(), `${done.length === 1 ? baseName(done[0].name) : 'pictures'} text.txt`)}>
            <Icon d={icons.download} />
            Save .txt
          </button>
          <CopyBtn primary label={done.length > 1 ? 'Copy all text' : 'Copy text'} disabled={!done.length} text={joined} />
        </>
      }
      panelTitle="Reading"
      panel={
        <>
          <Segmented label="The picture has" name="layout" value={s.layout} onChange={(layout) => setS({ ...s, layout })} options={[{ value: 'auto', label: 'Any layout' }, { value: 'block', label: 'One block' }, { value: 'sparse', label: 'Scattered' }]} />
          <Check label="Clean up the picture first" hint="Grey, sharper contrast, enlarged if small" checked={s.enhance} onChange={(enhance) => setS({ ...s, enhance })} />
          <Check label="Keep line breaks" hint="Off joins lines into paragraphs" checked={s.keepLines} onChange={(keepLines) => setS({ ...s, keepLines })} />
          <button type="button" className="btn btn-ghost" disabled={items.some((x) => x.status === 'reading' || x.status === 'waiting')} onClick={again}>
            <Icon d={icons.rotate} />
            Read again with these settings
          </button>
          <p className="m-0 text-xs text-muted">Reads English text. The reader runs on this device.</p>
          {engine && (
            <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
              <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
              {engine}
            </p>
          )}
        </>
      }
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      {items.length > 1 && (
        <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1" aria-label="Pictures">
          {items.map((x) => (
            <li key={x.id} className="flex-none">
              <button type="button" onClick={() => setSel(x.id)} aria-pressed={cur?.id === x.id} className={`flex w-28 flex-col gap-1 rounded-xl border p-1.5 text-left ${cur?.id === x.id ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface'}`}>
                <img src={x.url} alt="" className="h-16 w-full rounded-lg object-cover" />
                <span className="truncate text-xs font-medium">{x.name}</span>
                <span className="text-[11px] text-muted">{x.status === 'done' ? `${x.text.split(/\s+/).filter(Boolean).length} words` : x.status === 'reading' ? `Reading ${Math.round(x.progress * 100)}%` : x.status === 'failed' ? 'Could not read' : 'Waiting'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {cur && (
        <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2">
          <Pane
            title={cur.name}
            right={
              <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => { URL.revokeObjectURL(cur.url); setItems((p) => p.filter((y) => y.id !== cur.id)); setSel(null); }}>
                <Icon d={icons.trash} size={14} />
                Remove
              </button>
            }
          >
            <div className="flex min-h-[240px] flex-1 items-center justify-center bg-surface2 p-3">
              <img src={cur.url} alt={`Picture: ${cur.name}`} className="max-h-[560px] max-w-full rounded object-contain" />
            </div>
          </Pane>
          <Pane title="Text" info={cur.status === 'done' ? `${quickCounts(tidy(cur.text))}${cur.confidence ? ` · ${Math.round(cur.confidence)}% sure` : ''}` : undefined} right={cur.status === 'done' && cur.text ? <CopyBtn small text={() => tidy(cur.text)} /> : null}>
            {cur.status === 'done' ? (
              <textarea aria-label="Text found" className={`${areaCls} text-[15px]`} value={tidy(cur.text)} placeholder="No text was found in this picture." spellCheck={false} onChange={(e) => update(cur.id, { text: e.target.value })} />
            ) : cur.status === 'failed' ? (
              <p role="alert" className="m-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{cur.error}</p>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-ink2" role="status">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
                {cur.status === 'reading' ? `Reading the text… ${Math.round(cur.progress * 100)}%` : 'Waiting for its turn…'}
              </div>
            )}
          </Pane>
        </div>
      )}
    </ToolLayout>
  );
}
