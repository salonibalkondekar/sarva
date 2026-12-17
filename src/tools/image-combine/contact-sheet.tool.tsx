import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField, TextField } from '../../ui/fields.tsx';
import { MultiImageTool } from './common.tsx';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { embedFont, newPdf, PAGE_SIZES, savePdf } from '../../lib/pdflib.ts';
import { rgb } from '@cantoo/pdf-lib';
import type { ImageItem } from '../../ui/image/useImages.tsx';
import type { OutFile } from '../../ui/run.tsx';

type Out = 'pdf' | 'png' | 'jpg';
interface S {
  columns: number;
  paper: 'a4' | 'letter';
  landscape: boolean;
  captions: boolean;
  title: string;
  out: Out;
}

const M = 28; // page margin, pt
const GAP = 10;
const CAP = 14; // caption height, pt
const TITLE = 30;

interface Geo {
  W: number;
  H: number;
  cw: number;
  ch: number;
  perPage: number;
  pages: number;
  top: number;
}

function geometry(n: number, s: S): Geo {
  const [pw, ph] = PAGE_SIZES[s.paper].size;
  const [W, H] = s.landscape ? [ph, pw] : [pw, ph];
  const cols = Math.max(1, Math.min(12, Math.round(s.columns)));
  const cw = (W - 2 * M - (cols - 1) * GAP) / cols;
  const ch = cw * 0.75 + (s.captions ? CAP : 0);
  const top = M + (s.title.trim() ? TITLE : 0);
  const rows = Math.max(1, Math.floor((H - top - M + GAP) / (ch + GAP)));
  const perPage = rows * cols;
  return { W, H, cw, ch, perPage, pages: Math.max(1, Math.ceil(n / perPage)), top };
}

function cellBox(i: number, g: Geo, cols: number) {
  const k = i % g.perPage;
  return { x: M + (k % cols) * (g.cw + GAP), y: g.top + Math.floor(k / cols) * (g.ch + GAP) };
}

function fitIn(b: { width: number; height: number }, w: number, h: number) {
  const k = Math.min(w / b.width, h / b.height);
  return { w: b.width * k, h: b.height * k };
}

/** Draws one page as a picture. Units are points × scale. */
function drawPage(bitmaps: ImageBitmap[], items: ImageItem[], s: S, page: number, scale: number): OffscreenCanvas {
  const g = geometry(bitmaps.length, s);
  const cols = Math.max(1, Math.min(12, Math.round(s.columns)));
  const c = new OffscreenCanvas(Math.round(g.W * scale), Math.round(g.H * scale));
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  if (s.title.trim()) {
    x.fillStyle = '#111';
    x.font = `600 ${16 * scale}px system-ui, sans-serif`;
    x.textBaseline = 'top';
    x.fillText(s.title.trim(), M * scale, M * scale);
  }
  const start = page * g.perPage;
  bitmaps.slice(start, start + g.perPage).forEach((b, k) => {
    const i = start + k;
    const box = cellBox(i, g, cols);
    const imgH = g.cw * 0.75;
    x.fillStyle = '#f2f3f5';
    x.fillRect(box.x * scale, box.y * scale, g.cw * scale, imgH * scale);
    const f = fitIn(b, g.cw, imgH);
    x.drawImage(b, (box.x + (g.cw - f.w) / 2) * scale, (box.y + (imgH - f.h) / 2) * scale, f.w * scale, f.h * scale);
    if (s.captions) {
      x.fillStyle = '#333';
      x.font = `${8 * scale}px system-ui, sans-serif`;
      x.textBaseline = 'top';
      let name = items[i]?.file.name ?? '';
      while (name.length > 3 && x.measureText(name).width > g.cw * scale) name = `${name.slice(0, -2)}`;
      if (name !== items[i]?.file.name) name = `${name.slice(0, -1)}…`;
      x.fillText(name, box.x * scale, (box.y + imgH + 3) * scale);
    }
  });
  return c;
}

async function makePdf(bitmaps: ImageBitmap[], items: ImageItem[], s: S, progress: (m: string) => void): Promise<Blob> {
  const g = geometry(bitmaps.length, s);
  const cols = Math.max(1, Math.min(12, Math.round(s.columns)));
  const doc = await newPdf();
  const font = await embedFont(doc, 'regular');
  const bold = s.title.trim() ? await embedFont(doc, 'bold') : font;
  if (s.title.trim()) doc.setTitle(s.title.trim());
  let page = doc.addPage([g.W, g.H]);
  for (let i = 0; i < bitmaps.length; i += 1) {
    if (i > 0 && i % g.perPage === 0) page = doc.addPage([g.W, g.H]);
    if (i % g.perPage === 0 && s.title.trim()) page.drawText(s.title.trim(), { x: M, y: g.H - M - 14, size: 16, font: bold, color: rgb(0.07, 0.07, 0.07) });
    progress(`Adding image ${i + 1} of ${bitmaps.length}…`);
    const b = bitmaps[i];
    const box = cellBox(i, g, cols);
    const imgH = g.cw * 0.75;
    const f = fitIn(b, g.cw, imgH);
    // Thumbnails at ~200 dpi keep the file small but sharp in print.
    const k = Math.min(1, (f.w * 200) / 72 / b.width);
    const t = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
    const tx = t.getContext('2d')!;
    tx.imageSmoothingQuality = 'high';
    tx.drawImage(b, 0, 0, t.width, t.height);
    const jpg = await doc.embedJpg(new Uint8Array(await (await encodeCanvas(t, 'jpg', { quality: 85 })).arrayBuffer()));
    page.drawRectangle({ x: box.x, y: g.H - box.y - imgH, width: g.cw, height: imgH, color: rgb(0.95, 0.953, 0.96) });
    page.drawImage(jpg, { x: box.x + (g.cw - f.w) / 2, y: g.H - box.y - imgH + (imgH - f.h) / 2, width: f.w, height: f.h });
    if (s.captions) {
      let name = items[i]?.file.name ?? '';
      const full = name;
      while (name.length > 3 && font.widthOfTextAtSize(name, 8) > g.cw) name = name.slice(0, -2);
      if (name !== full) name = `${name.slice(0, -1)}…`;
      page.drawText(name, { x: box.x, y: g.H - box.y - imgH - 10, size: 8, font, color: rgb(0.2, 0.2, 0.2) });
    }
  }
  return savePdf(doc);
}

export default function ContactSheet() {
  return (
    <MultiImageTool<S>
      dropTitle="Drop images to make a contact sheet"
      dropHint="Small pictures of all your images on printable pages, with their names."
      action="Make contact sheet"
      initial={{ columns: 4, paper: 'a4', landscape: false, captions: true, title: '', out: 'pdf' }}
      outName="contact sheet"
      formats={['png']}
      showSize={false}
      size={(b, s) => {
        const g = geometry(b.length, s);
        return { width: Math.round(g.W * 2), height: Math.round(g.H * 2) };
      }}
      compose={(b, s, scale, items) => drawPage(b, items, s, 0, 2 * Math.max(scale, 0.5))}
      save={async ({ bitmaps, items, s }, progress) => {
        if (s.out === 'pdf') return { name: 'contact sheet.pdf', blob: await makePdf(bitmaps, items, s, progress) };
        const g = geometry(bitmaps.length, s);
        const files: OutFile[] = [];
        for (let p = 0; p < g.pages; p += 1) {
          progress(`Drawing page ${p + 1} of ${g.pages}…`);
          const c = drawPage(bitmaps, items, s, p, 150 / 72);
          files.push({ name: `contact sheet${g.pages > 1 ? ` ${p + 1}` : ''}.${s.out}`, blob: await encodeCanvas(c, s.out, { quality: 90 }) });
        }
        return files;
      }}
      panel={({ s, set, bitmaps }) => {
        const g = geometry(bitmaps.length, s);
        return (
          <>
            <NumberField label="Columns" value={s.columns} min={1} max={12} onChange={(columns) => set({ columns })} />
            <Segmented label="Paper" name="paper" value={s.paper} onChange={(paper) => set({ paper })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }]} />
            <Check label="Landscape" checked={s.landscape} onChange={(landscape) => set({ landscape })} />
            <Check label="File names under each picture" checked={s.captions} onChange={(captions) => set({ captions })} />
            <TextField label="Title (optional)" value={s.title} onChange={(title) => set({ title })} />
            <Segmented<Out> label="Save as" name="out" value={s.out} onChange={(out) => set({ out })} options={[{ value: 'pdf', label: 'PDF' }, { value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} />
            <p className="m-0 text-[13px] text-ink2">{g.perPage} per page · {g.pages} page{g.pages === 1 ? '' : 's'}{g.pages > 1 && s.out !== 'pdf' ? ' (pictures saved in a ZIP)' : ''}</p>
          </>
        );
      }}
    />
  );
}
