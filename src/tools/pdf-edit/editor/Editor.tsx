import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ToolLayout, { PrimaryButton } from '../../../ui/ToolLayout.tsx';
import { PanelTitle, Icon, icons } from '../../../ui/fields.tsx';
import { Status, useRunner, type OutFile, type Runner } from '../../../ui/run.tsx';
import { FileBar } from '../../../ui/pdf/useSinglePdf.tsx';
import PageGrid, { PageAction } from '../../../ui/pdf/PageGrid.tsx';
import { isPdf, loadPdf, type LoadedPdf } from '../../../ui/pdf/load.ts';
import { errorText } from '../../../ui/run.tsx';
import { renderPage } from '../../../lib/pdfjs.ts';
import { FAMILY, cssFont, loadEditorFonts, measureText } from './fonts.ts';
import { toolInfo } from './icons.ts';
import { arrowHead, penPath, saveEdits } from './save.ts';
import { BASELINE, LINE_HEIGHT, NOTE_SIZE, bbox, moveObj, newId, type BoxObj, type Obj, type PageEntry, type Style, type TextObj, type Tool } from './types.ts';
import Properties from './Properties.tsx';

export interface EditorApi {
  objects: Obj[];
  pages: PageEntry[];
  sources: LoadedPdf[];
  selected: Obj | null;
  tool: Tool;
  setTool: (t: Tool) => void;
  style: Style;
  setStyle: (patch: Partial<Style>) => void;
  /** Adds objects as one undo step. */
  addObjects: (objs: Obj[]) => void;
  removeObjects: (pred: (o: Obj) => boolean) => void;
  update: (id: string, patch: Partial<Obj>) => void;
  /** Lets the user click a page to drop this image there. */
  placeImage: (src: string, w: number, h: number) => void;
  pending: { src: string; w: number; h: number } | null;
  select: (id: string | null) => void;
  runner: Runner;
  /** Key of the page last worked on. */
  currentPage: string;
}

export interface SaveCtx {
  sources: LoadedPdf[];
  pages: PageEntry[];
  objects: Obj[];
  unchanged: boolean;
}

interface Props {
  pdf: LoadedPdf;
  onReplace: (files: File[]) => void;
  onClose: () => void;
  tools: Tool[];
  pageOps?: boolean;
  panelTitle?: string;
  /** Extra panel content, shown above the properties of the selected object. */
  extra?: (api: EditorApi) => ReactNode;
  saveLabel?: string;
  save?: (ctx: SaveCtx, progress: (m: string) => void) => Promise<OutFile>;
  blocked?: (ctx: SaveCtx) => string | null;
  initialStyle?: Partial<Style>;
  /** Added to the saved file's name, e.g. "signed". */
  fileSuffix?: string;
}

const DEFAULT_STYLE: Style = { color: '#d11a2a', fill: null, width: 2, opacity: 1, size: 16, bold: false, italic: false, highlight: '#ffe14d' };
const STICKY: Tool[] = ['pen', 'highlight', 'underline', 'strike', 'redact'];

interface Snap {
  objects: Obj[];
  pages: PageEntry[];
}

type Drag =
  | { kind: 'create'; id: string; x0: number; y0: number; page: string }
  | { kind: 'move'; id: string; x0: number; y0: number; orig: Obj; committed: boolean }
  | { kind: 'resize'; id: string; handle: string; x0: number; y0: number; orig: Obj; committed: boolean }
  | { kind: 'pen'; id: string };

export default function Editor(props: Props) {
  const { pdf } = props;
  const runner = useRunner();
  const [sources, setSources] = useState<LoadedPdf[]>([pdf]);
  const [snap, setSnap] = useState<Snap>({ objects: [], pages: [] });
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const [initialKeys, setInitialKeys] = useState('');
  const [tool, setToolState] = useState<Tool>('select');
  const [style, setStyleState] = useState<Style>({ ...DEFAULT_STYLE, ...props.initialStyle });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pending, setPending] = useState<EditorApi['pending']>(null);
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState('');
  const [fontsReady, setFontsReady] = useState(false);
  const [notice, setNotice] = useState('');
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const scroller = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const { objects, pages } = snap;

  // Page sizes, as the reader sees them.
  useEffect(() => {
    let live = true;
    (async () => {
      const list: PageEntry[] = [];
      for (let i = 0; i < pdf.pages; i += 1) {
        const p = await pdf.doc.getPage(i + 1);
        const vp = p.getViewport({ scale: 1 });
        list.push({ key: `0:${i}`, src: 0, index: i, rotate: 0, w: vp.width, h: vp.height });
      }
      if (!live) return;
      setSnap({ objects: [], pages: list });
      setInitialKeys(list.map((p) => p.key).join(','));
      setCurrent(list[0]?.key ?? '');
      const width = scroller.current?.clientWidth ?? 800;
      const widest = Math.max(...list.map((p) => p.w));
      setZoom(Math.max(0.4, Math.min(1.5, Math.floor(((width - 40) / widest) * 20) / 20)));
    })();
    loadEditorFonts().then(() => live && setFontsReady(true)).catch(() => setFontsReady(true));
    return () => {
      live = false;
    };
  }, [pdf]);

  const commit = useCallback((next: Snap | ((s: Snap) => Snap)) => {
    setPast((p) => [...p.slice(-80), snapRef.current]);
    setFuture([]);
    setSnap((s) => (typeof next === 'function' ? next(s) : next));
  }, []);
  /** Changes without a new undo step (used while dragging, after one commit at the start). */
  const live = (fn: (s: Snap) => Snap) => setSnap(fn);
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [snapRef.current, ...f]);
    setSnap(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setEditingId(null);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, snapRef.current]);
    setSnap(future[0]);
    setFuture((f) => f.slice(1));
  };

  const selected = objects.find((o) => o.id === selectedId) ?? null;
  const setTool = (t: Tool) => {
    setToolState(t);
    if (t !== 'image') setPending(null);
    if (t !== 'select') setSelectedId(null);
    setEditingId(null);
  };
  const setStyle = (patch: Partial<Style>) => setStyleState((s) => ({ ...s, ...patch }));
  const update = (id: string, patch: Partial<Obj>) => commit((s) => ({ ...s, objects: s.objects.map((o) => (o.id === id ? ({ ...o, ...patch } as Obj) : o)) }));
  const removeIds = (ids: string[]) => {
    commit((s) => ({ ...s, objects: s.objects.filter((o) => !ids.includes(o.id)) }));
    setSelectedId(null);
    setEditingId(null);
  };
  const duplicate = (o: Obj) => {
    const copy = { ...moveObj(o, 12, 12), id: newId() } as Obj;
    commit((s) => ({ ...s, objects: [...s.objects, copy] }));
    setSelectedId(copy.id);
  };
  const toFront = (o: Obj) => commit((s) => ({ ...s, objects: [...s.objects.filter((x) => x.id !== o.id), o] }));

  const unchanged = sources.length === 1 && pages.map((p) => p.key).join(',') === initialKeys && pages.every((p) => !p.rotate);
  const ctx: SaveCtx = { sources, pages, objects, unchanged };

  const api: EditorApi = {
    objects,
    pages,
    sources,
    selected,
    tool,
    setTool,
    style,
    setStyle,
    addObjects: (objs) => objs.length && commit((s) => ({ ...s, objects: [...s.objects, ...objs] })),
    removeObjects: (pred) => commit((s) => ({ ...s, objects: s.objects.filter((o) => !pred(o)) })),
    update,
    placeImage: (src, w, h) => {
      setToolState('image');
      setSelectedId(null);
      setPending({ src, w, h });
    },
    pending,
    select: setSelectedId,
    runner,
    currentPage: current,
  };

  // Keyboard: delete, nudge, undo/redo, duplicate, tool keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selected) {
        e.preventDefault();
        duplicate(selected);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        setTool('select');
        return;
      }
      if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        removeIds([selected.id]);
        return;
      }
      if (selected && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commit((s) => ({ ...s, objects: s.objects.map((o) => (o.id === selected.id ? moveObj(o, dx, dy) : o)) }));
        return;
      }
      if (!mod && !e.altKey) {
        const hit = props.tools.find((k) => toolInfo[k].key === e.key.toLowerCase());
        if (hit) {
          if (hit === 'image') imageInput.current?.click();
          else setTool(hit);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function onImageFile(file: File) {
    try {
      const { src, w, h } = await imageToDataUrl(file);
      api.placeImage(src, w, h);
    } catch {
      runner.setError('That image could not be read. Try a PNG or JPG file.');
    }
  }

  // ---- Page operations (studio) ----
  const movePage = (from: number, to: number) =>
    commit((s) => {
      const next = [...s.pages];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return { ...s, pages: next };
    });
  const rotatePage = (key: string, deg: number) =>
    commit((s) => ({ ...s, pages: s.pages.map((p) => (p.key === key ? { ...p, rotate: (p.rotate + deg + 360) % 360, w: deg % 180 ? p.h : p.w, h: deg % 180 ? p.w : p.h } : p)) }));
  const deletePage = (key: string) => {
    if (pages.length <= 1) {
      setNotice('A PDF needs at least one page.');
      return;
    }
    commit((s) => ({ objects: s.objects.filter((o) => o.page !== key), pages: s.pages.filter((p) => p.key !== key) }));
  };
  const insertBlank = () => {
    const at = Math.max(0, pages.findIndex((p) => p.key === current));
    const ref = pages[at] ?? { w: 595.28, h: 841.89 };
    const entry: PageEntry = { key: `b:${newId()}`, src: -1, index: 0, rotate: 0, w: ref.w, h: ref.h };
    commit((s) => {
      const next = [...s.pages];
      next.splice(at + 1, 0, entry);
      return { ...s, pages: next };
    });
    setCurrent(entry.key);
  };
  async function addPdf(file: File) {
    try {
      const loaded = await loadPdf(file);
      const srcIndex = sources.length;
      const extra: PageEntry[] = [];
      for (let i = 0; i < loaded.pages; i += 1) {
        const vp = (await loaded.doc.getPage(i + 1)).getViewport({ scale: 1 });
        extra.push({ key: `${srcIndex}:${i}:${newId()}`, src: srcIndex, index: i, rotate: 0, w: vp.width, h: vp.height });
      }
      setSources((s) => [...s, loaded]);
      commit((s) => ({ ...s, pages: [...s.pages, ...extra] }));
      setNotice(`Added ${loaded.pages} page${loaded.pages === 1 ? '' : 's'} from ${file.name}.`);
    } catch (err) {
      setNotice(errorText(err, 'That PDF could not be added. If it has a password, unlock it first.'));
    }
  }

  const blockedReason = props.blocked?.(ctx) ?? (objects.length || !unchanged ? null : 'Add something to the pages first.');
  const save = () => {
    if (blockedReason) {
      runner.setError(blockedReason);
      return;
    }
    setEditingId(null);
    runner.run(async (progress) => {
      if (props.save) return props.save(ctx, progress);
      return { name: `${pdf.name} (${props.fileSuffix ?? 'edited'}).pdf`, blob: await saveEdits(sources, pages, objects, unchanged, progress) };
    });
  };

  const scrollTo = (key: string) => {
    setCurrent(key);
    scroller.current?.querySelector(`[data-pagekey="${CSS.escape(key)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const objsByPage = useMemo(() => {
    const m = new Map<string, Obj[]>();
    for (const o of objects) m.set(o.page, [...(m.get(o.page) ?? []), o]);
    return m;
  }, [objects]);

  return (
    <ToolLayout onFiles={props.onReplace} overlayText="Drop to open this PDF instead" actions={<PrimaryButton label={props.saveLabel ?? 'Save PDF'} busy={!!runner.busy} onClick={save} />} mainLabel="Pages"
      panel={
        <div className="flex flex-col gap-3.5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {props.pageOps && (
            <>
              <PanelTitle>Pages</PanelTitle>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-ghost px-2 text-[13px]" onClick={insertBlank}>Blank page</button>
                <button type="button" className="btn btn-ghost px-2 text-[13px]" onClick={() => pdfInput.current?.click()}>Add a PDF</button>
              </div>
            </>
          )}
          {props.extra?.(api)}
          <PanelTitle>{selected ? 'Selected' : (props.panelTitle ?? 'Style')}</PanelTitle>
          <Properties
            selected={selected}
            tool={tool}
            style={style}
            setStyle={setStyle}
            update={(patch) => selected && update(selected.id, patch)}
            onDelete={() => selected && removeIds([selected.id])}
            onDuplicate={() => selected && duplicate(selected)}
            onFront={() => selected && toFront(selected)}
            onEditText={() => selected && setEditingId(selected.id)}
          />
          <p className="m-0 text-xs text-muted">{objects.length ? `${objects.length} change${objects.length === 1 ? '' : 's'} on ${new Set(objects.map((o) => o.page)).size} page${new Set(objects.map((o) => o.page)).size === 1 ? '' : 's'}` : 'No changes yet'}</p>
          <Status runner={runner} />
        </div>
      }
    >
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" className="sr-only" tabIndex={-1} aria-label="Choose an image" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) onImageFile(f);
      }} />
      {props.pageOps && (
        <input ref={pdfInput} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label="Choose a PDF to add" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && isPdf(f)) addPdf(f);
        }} />
      )}
      <FileBar pdf={pdf} onChange={props.onClose} />

      {/* Toolbar */}
      <div role="toolbar" aria-label="Editing tools" className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-sm">
        {props.tools.map((t) => (
          <button
            key={t}
            type="button"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border-0 text-[13px] font-medium ${tool === t ? 'bg-accent text-on-accent' : 'bg-transparent text-ink2 hover:bg-surface2 hover:text-ink'}`}
            aria-pressed={tool === t}
            title={`${toolInfo[t].label}${toolInfo[t].key ? ` (${toolInfo[t].key.toUpperCase()})` : ''}`}
            onClick={() => (t === 'image' ? imageInput.current?.click() : setTool(t))}
          >
            <Icon d={toolInfo[t].d} size={15} />
            <span className="sr-only">{toolInfo[t].label}</span>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button type="button" className="icon-quiet" aria-label="Undo" title="Undo (Ctrl/⌘ Z)" disabled={!past.length} onClick={undo}><Icon d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" /></button>
        <button type="button" className="icon-quiet" aria-label="Redo" title="Redo (Ctrl/⌘ Shift Z)" disabled={!future.length} onClick={redo}><Icon d="M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" /></button>
        <span className="ml-auto flex items-center gap-0.5">
          <button type="button" className="icon-quiet" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.1).toFixed(2)))}><Icon d={icons.zoomOut} /></button>
          <span className="w-12 text-center text-[13px] tabular-nums text-ink2" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button type="button" className="icon-quiet" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, +(z + 0.1).toFixed(2)))}><Icon d={icons.zoomIn} /></button>
        </span>
      </div>
      {pending && (
        <p role="status" className="m-0 rounded-lg bg-accent-soft px-3 py-2 text-[13px] text-ink">Click on a page to place the image. Press Esc to cancel.</p>
      )}
      {notice && (
        <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
          {notice}
          <button type="button" className="icon-quiet h-6 w-6" aria-label="Dismiss" onClick={() => setNotice('')}><Icon d={icons.x} size={12} /></button>
        </p>
      )}

      <div className="flex min-h-0 flex-1 gap-4">
        {/* Page strip */}
        <nav aria-label="Pages" className="hidden w-[124px] flex-none flex-col gap-2 lg:flex">
          <PageGrid
            size={96}
            items={pages.map((p, i) => ({ key: p.key, doc: p.src >= 0 ? sources[p.src].doc : null, page: p.index + 1, rotate: p.rotate, label: String(i + 1), tone: p.key === current ? ('selected' as const) : undefined }))}
            onToggle={(key) => scrollTo(key)}
            toggleLabel={(it) => `Go to page ${it.label}`}
            onMove={props.pageOps ? movePage : undefined}
            actions={
              props.pageOps
                ? (it) => {
                    const has = (objsByPage.get(it.key) ?? []).length > 0;
                    return (
                      <>
                        <PageAction label={has ? `Page ${it.label} has edits, so it cannot be turned` : `Turn page ${it.label}`} d={icons.rotate} disabled={has} onClick={() => rotatePage(it.key, 90)} />
                        <PageAction label={`Delete page ${it.label}`} d={icons.trash} onClick={() => deletePage(it.key)} />
                      </>
                    );
                  }
                : undefined
            }
          />
        </nav>

        {/* Pages */}
        <div ref={scroller} className="flex min-w-0 flex-1 flex-col items-center gap-5 overflow-x-auto pb-10">
          {fontsReady &&
            pages.map((p, i) => (
              <PageView
                key={p.key}
                entry={p}
                number={i + 1}
                source={p.src >= 0 ? sources[p.src] : null}
                zoom={zoom}
                objects={objsByPage.get(p.key) ?? []}
                tool={tool}
                style={style}
                selectedId={selectedId}
                editingId={editingId}
                pending={pending}
                onFocusPage={() => setCurrent(p.key)}
                onSelect={setSelectedId}
                onEdit={setEditingId}
                commit={commit}
                live={live}
                afterCreate={(o) => {
                  if (!STICKY.includes(tool)) setToolState('select');
                  if (tool === 'image') setPending(null);
                  if (!STICKY.includes(tool) || o.type === 'note') setSelectedId(o.id);
                }}
                onRemove={(id) => removeIds([id])}
              />
            ))}
        </div>
      </div>

    </ToolLayout>
  );
}

// ---------------------------------------------------------------------------

interface PageViewProps {
  entry: PageEntry;
  number: number;
  source: LoadedPdf | null;
  zoom: number;
  objects: Obj[];
  tool: Tool;
  style: Style;
  selectedId: string | null;
  editingId: string | null;
  pending: EditorApi['pending'];
  onFocusPage: () => void;
  onSelect: (id: string | null) => void;
  onEdit: (id: string | null) => void;
  commit: (fn: (s: Snap) => Snap) => void;
  live: (fn: (s: Snap) => Snap) => void;
  afterCreate: (o: Obj) => void;
  onRemove: (id: string) => void;
}

function PageView(p: PageViewProps) {
  const { entry, zoom } = p;
  const holder = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [visible, setVisible] = useState(false);
  const [img, setImg] = useState('');
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !p.source) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const canvas = await renderPage(p.source!.doc, entry.index + 1, { scale: zoom * Math.min(2, window.devicePixelRatio || 1), rotate: entry.rotate });
        const url = await new Promise<string>((res) => canvas.toBlob((b) => res(b ? URL.createObjectURL(b) : ''), 'image/png'));
        if (alive) setImg((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
      } catch {
        /* page could not be drawn; leave it blank */
      }
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [visible, p.source, entry.index, entry.rotate, zoom]);

  const point = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * entry.w, ((e.clientY - r.top) / r.height) * entry.h];
  };
  const clampPt = (v: number, max: number) => Math.max(0, Math.min(max, v));

  const setObj = (id: string, fn: (o: Obj) => Obj) => p.live((s) => ({ ...s, objects: s.objects.map((o) => (o.id === id ? fn(o) : o)) }));

  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    // Stops the browser moving focus away, so a new text box keeps its cursor.
    e.preventDefault();
    p.onFocusPage();
    const [x, y] = point(e);
    const target = e.target as Element;
    const handle = target.getAttribute('data-handle');
    const objId = target.closest('[data-obj]')?.getAttribute('data-obj');
    if (p.tool === 'select') {
      if (handle && p.selectedId) {
        const orig = p.objects.find((o) => o.id === p.selectedId);
        if (!orig) return;
        drag.current = { kind: 'resize', id: orig.id, handle, x0: x, y0: y, orig, committed: false };
        svg.current!.setPointerCapture(e.pointerId);
        return;
      }
      if (objId) {
        const orig = p.objects.find((o) => o.id === objId)!;
        p.onSelect(objId);
        if (p.editingId !== objId) p.onEdit(null);
        drag.current = { kind: 'move', id: objId, x0: x, y0: y, orig, committed: false };
        svg.current!.setPointerCapture(e.pointerId);
        return;
      }
      p.onSelect(null);
      p.onEdit(null);
      return;
    }
    const s = p.style;
    const id = newId();
    let obj: Obj | null = null;
    switch (p.tool) {
      case 'text':
        obj = { id, page: entry.key, type: 'text', x, y: y - s.size * 0.6, text: '', size: s.size, color: s.color, bold: s.bold, italic: s.italic };
        break;
      case 'note':
        obj = { id, page: entry.key, type: 'note', x: x - NOTE_SIZE / 2, y: y - NOTE_SIZE / 2, text: '', color: '#f5c518' };
        break;
      case 'image':
        if (p.pending) {
          const w = Math.min(p.pending.w, entry.w / 3, 220);
          const h = (w * p.pending.h) / p.pending.w;
          obj = { id, page: entry.key, type: 'image', x: x - w / 2, y: y - h / 2, w, h, src: p.pending.src, opacity: 1 };
        }
        break;
      case 'pen':
        obj = { id, page: entry.key, type: 'pen', points: [[x, y]], stroke: s.color, width: s.width, opacity: s.opacity };
        break;
      case 'line':
      case 'arrow':
        obj = { id, page: entry.key, type: p.tool, x1: x, y1: y, x2: x, y2: y, stroke: s.color, width: s.width, opacity: s.opacity };
        break;
      default: {
        const t = p.tool as BoxObj['type'];
        const base: BoxObj = { id, page: entry.key, type: t, x, y, w: 0, h: 0, stroke: s.color, fill: s.fill, width: s.width, opacity: s.opacity };
        if (t === 'whiteout') Object.assign(base, { fill: '#ffffff', width: 0, opacity: 1 });
        if (t === 'redact') Object.assign(base, { fill: '#000000', width: 0, opacity: 1, stroke: '#000000' });
        if (t === 'highlight') Object.assign(base, { fill: s.highlight, width: 0, opacity: 0.4 });
        if (t === 'underline' || t === 'strike') Object.assign(base, { fill: null, width: Math.max(1, Math.min(s.width, 3)) });
        obj = base;
      }
    }
    if (!obj) return;
    const created = obj;
    p.commit((st) => ({ ...st, objects: [...st.objects, created] }));
    if (created.type === 'text') {
      p.onSelect(created.id);
      p.onEdit(created.id);
      p.afterCreate(created);
      return;
    }
    if (created.type === 'note' || created.type === 'image') {
      p.afterCreate(created);
      return;
    }
    drag.current = created.type === 'pen' ? { kind: 'pen', id } : { kind: 'create', id, x0: x, y0: y, page: entry.key };
    svg.current!.setPointerCapture(e.pointerId);
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    const [rx, ry] = point(e);
    const x = clampPt(rx, entry.w);
    const y = clampPt(ry, entry.h);
    if (d.kind === 'pen') {
      setObj(d.id, (o) => (o.type === 'pen' ? { ...o, points: [...o.points, [x, y]] } : o));
    } else if (d.kind === 'create') {
      setObj(d.id, (o) => {
        if (o.type === 'line' || o.type === 'arrow') return { ...o, x2: x, y2: y };
        if ('w' in o) return { ...o, x: Math.min(d.x0, x), y: Math.min(d.y0, y), w: Math.abs(x - d.x0), h: Math.abs(y - d.y0) } as Obj;
        return o;
      });
    } else if (d.kind === 'move') {
      const dx = rx - d.x0;
      const dy = ry - d.y0;
      if (!d.committed) {
        if (Math.abs(dx) + Math.abs(dy) < 1) return;
        p.commit((st) => st);
        d.committed = true;
      }
      setObj(d.id, () => moveObj(d.orig, dx, dy));
    } else if (d.kind === 'resize') {
      if (!d.committed) {
        p.commit((st) => st);
        d.committed = true;
      }
      setObj(d.id, () => resize(d.orig, d.handle, rx - d.x0, ry - d.y0));
    }
  }

  function onUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === 'create' || d.kind === 'pen') {
      const cur = p.objects.find((o) => o.id === d.id);
      const fixed = cur ? fixTiny(cur, entry) : null;
      p.live((s) => ({ ...s, objects: fixed ? s.objects.map((o) => (o.id === d.id ? fixed : o)) : s.objects.filter((o) => o.id !== d.id) }));
      if (fixed) p.afterCreate(fixed);
    }
  }

  const editing = p.objects.find((o) => o.id === p.editingId && o.type === 'text') as TextObj | undefined;
  const cursor = p.tool === 'select' ? 'default' : p.tool === 'text' ? 'text' : 'crosshair';

  return (
    <div ref={holder} data-pagekey={entry.key} className="relative flex-none select-none bg-white shadow-[0_1px_4px_rgb(0_0_0/0.25)]" style={{ width: entry.w * zoom, height: entry.h * zoom }}>
      {img && <img src={img} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />}
      <svg
        ref={svg}
        role="application"
        aria-label={`Page ${p.number}`}
        data-page-svg={p.number}
        className="absolute inset-0 h-full w-full touch-none"
        viewBox={`0 0 ${entry.w} ${entry.h}`}
        style={{ cursor }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => {
          const id = (e.target as Element).closest('[data-obj]')?.getAttribute('data-obj');
          const o = p.objects.find((x) => x.id === id);
          if (o?.type === 'text') p.onEdit(o.id);
        }}
      >
        {p.objects.map((o) => (
          <ObjView key={o.id} o={o} hit={p.tool === 'select'} hidden={o.id === p.editingId} />
        ))}
        {p.selectedId && p.tool === 'select' && (() => {
          const o = p.objects.find((x) => x.id === p.selectedId);
          return o ? <Handles o={o} zoom={zoom} /> : null;
        })()}
      </svg>
      {editing && (
        <TextEditor
          key={editing.id}
          o={editing}
          zoom={zoom}
          onChange={(text) => setObj(editing.id, (o) => ({ ...o, text }) as Obj)}
          onDone={() => {
            p.onEdit(null);
            if (!editing.text.trim()) p.onRemove(editing.id);
          }}
        />
      )}
      <span className="pointer-events-none absolute -left-7 top-0 text-[11px] tabular-nums text-muted">{p.number}</span>
    </div>
  );
}

function fixTiny(o: Obj, entry: PageEntry): Obj | null {
  if (o.type === 'pen') return o.points.length > 1 ? o : null;
  if (o.type === 'line' || o.type === 'arrow') {
    if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 3) return { ...o, x2: Math.min(entry.w, o.x1 + 100), y2: o.y1 };
    return o;
  }
  if ('w' in o && o.type !== 'image' && (o.w < 3 || o.h < 3)) {
    const dims: Record<string, [number, number]> = { highlight: [140, 16], underline: [140, 14], strike: [140, 14], redact: [140, 18] };
    const [w, h] = dims[o.type] ?? [120, 60];
    return { ...o, w: Math.max(o.w, w), h: o.h < 3 ? h : o.h } as Obj;
  }
  return o;
}

function resize(o: Obj, handle: string, dx: number, dy: number): Obj {
  if (o.type === 'line' || o.type === 'arrow') {
    return handle === 'p1' ? { ...o, x1: o.x1 + dx, y1: o.y1 + dy } : { ...o, x2: o.x2 + dx, y2: o.y2 + dy };
  }
  if (o.type === 'text') {
    const m = measureText(o);
    const scale = Math.max(0.2, (m.w + dx) / m.w);
    return { ...o, size: Math.max(4, Math.min(300, Math.round(o.size * scale * 2) / 2)) };
  }
  if (o.type === 'note') return o;
  const b = bbox(o, measureText);
  let { x, y, w, h } = b;
  if (handle.includes('e')) w = Math.max(4, b.w + dx);
  if (handle.includes('s')) h = Math.max(4, b.h + dy);
  if (handle.includes('w')) {
    w = Math.max(4, b.w - dx);
    x = b.x + b.w - w;
  }
  if (handle.includes('n')) {
    h = Math.max(4, b.h - dy);
    y = b.y + b.h - h;
  }
  if (o.type === 'image' && b.w > 0 && b.h > 0) {
    // Keep the picture's shape.
    const ratio = b.w / b.h;
    if (Math.abs(w - b.w) / b.w > Math.abs(h - b.h) / b.h) h = w / ratio;
    else w = h * ratio;
    if (handle.includes('w')) x = b.x + b.w - w;
    if (handle.includes('n')) y = b.y + b.h - h;
  }
  if (o.type === 'pen') {
    const sx = b.w ? w / b.w : 1;
    const sy = b.h ? h / b.h : 1;
    return { ...o, points: o.points.map(([px, py]) => [x + (px - b.x) * sx, y + (py - b.y) * sy] as [number, number]) };
  }
  return { ...o, x, y, w, h } as Obj;
}

function ObjView({ o, hit, hidden }: { o: Obj; hit: boolean; hidden: boolean }) {
  const pe = hit ? 'all' : 'none';
  const b = bbox(o, measureText);
  const hitRect = <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} fill="transparent" />;
  let body: ReactNode = null;
  switch (o.type) {
    case 'text':
      body = (
        <text fontFamily={`${FAMILY}, sans-serif`} fontSize={o.size} fontWeight={o.bold ? 700 : 400} fontStyle={o.italic ? 'italic' : 'normal'} fill={o.color} style={{ whiteSpace: 'pre' }}>
          {o.text.split('\n').map((line, i) => (
            <tspan key={i} x={o.x} y={o.y + o.size * BASELINE + i * o.size * LINE_HEIGHT}>{line || ' '}</tspan>
          ))}
        </text>
      );
      break;
    case 'image':
      body = <image href={o.src} x={o.x} y={o.y} width={o.w} height={o.h} opacity={o.opacity} preserveAspectRatio="none" />;
      break;
    case 'rect':
      body = <rect x={o.x} y={o.y} width={o.w} height={o.h} fill={o.fill ?? 'none'} stroke={o.width ? o.stroke : 'none'} strokeWidth={o.width} opacity={o.opacity} />;
      break;
    case 'ellipse':
      body = <ellipse cx={o.x + o.w / 2} cy={o.y + o.h / 2} rx={o.w / 2} ry={o.h / 2} fill={o.fill ?? 'none'} stroke={o.width ? o.stroke : 'none'} strokeWidth={o.width} opacity={o.opacity} />;
      break;
    case 'whiteout':
      body = <rect x={o.x} y={o.y} width={o.w} height={o.h} fill={o.fill ?? '#fff'} stroke="#9ca3af" strokeWidth={0.6} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />;
      break;
    case 'redact':
      body = <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="#000" fillOpacity={0.82} stroke="#e11d48" strokeWidth={1} vectorEffect="non-scaling-stroke" />;
      break;
    case 'highlight':
      body = <rect x={o.x} y={o.y} width={o.w} height={o.h} fill={o.fill ?? '#ffe14d'} opacity={o.opacity} style={{ mixBlendMode: 'multiply' }} />;
      break;
    case 'underline':
    case 'strike': {
      const yy = o.type === 'underline' ? o.y + o.h - o.width / 2 : o.y + o.h / 2;
      body = <line x1={o.x} y1={yy} x2={o.x + o.w} y2={yy} stroke={o.stroke} strokeWidth={o.width} opacity={o.opacity} />;
      break;
    }
    case 'line':
    case 'arrow': {
      const head = o.type === 'arrow' ? arrowHead(o.x1, o.y1, o.x2, o.y2, o.width) : null;
      body = (
        <g opacity={o.opacity}>
          <line x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={o.stroke} strokeWidth={o.width} strokeLinecap="round" />
          {head && <polygon points={head.map((pt) => pt.join(',')).join(' ')} fill={o.stroke} />}
        </g>
      );
      break;
    }
    case 'pen':
      body = o.points.length > 1 ? <path d={penPath(o.points)} fill="none" stroke={o.stroke} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" opacity={o.opacity} /> : null;
      break;
    case 'note':
      body = (
        <g>
          <path d={`M${o.x} ${o.y}h${NOTE_SIZE}v${NOTE_SIZE * 0.7}l-${NOTE_SIZE * 0.3} ${NOTE_SIZE * 0.3}h-${NOTE_SIZE * 0.7}z`} fill={o.color} stroke="#8a6d00" strokeWidth={0.8} />
          <path d={`M${o.x + 5} ${o.y + 7}h12M${o.x + 5} ${o.y + 11}h12M${o.x + 5} ${o.y + 15}h7`} stroke="#5c4a00" strokeWidth={1} />
        </g>
      );
      break;
  }
  return (
    <g data-obj={o.id} pointerEvents={pe} style={{ visibility: hidden ? 'hidden' : undefined, cursor: hit ? 'move' : undefined }}>
      {hitRect}
      {body}
    </g>
  );
}

function Handles({ o, zoom }: { o: Obj; zoom: number }) {
  const s = 8 / zoom;
  const sq = (x: number, y: number, h: string, cur: string) => (
    <rect key={h} data-handle={h} x={x - s / 2} y={y - s / 2} width={s} height={s} fill="#fff" stroke="var(--accent-strong, #0f766e)" strokeWidth={1.5 / zoom} style={{ cursor: cur }} />
  );
  if (o.type === 'line' || o.type === 'arrow') {
    return <g>{sq(o.x1, o.y1, 'p1', 'move')}{sq(o.x2, o.y2, 'p2', 'move')}</g>;
  }
  const b = bbox(o, measureText);
  const pad = 2;
  const x0 = b.x - pad;
  const y0 = b.y - pad;
  const x1 = b.x + b.w + pad;
  const y1 = b.y + b.h + pad;
  return (
    <g>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="#0f766e" strokeWidth={1 / zoom} strokeDasharray={`${4 / zoom} ${3 / zoom}`} pointerEvents="none" />
      {o.type === 'text' ? sq(x1, y1, 'se', 'nwse-resize') : o.type === 'note' ? null : [sq(x0, y0, 'nw', 'nwse-resize'), sq(x1, y0, 'ne', 'nesw-resize'), sq(x0, y1, 'sw', 'nesw-resize'), sq(x1, y1, 'se', 'nwse-resize')]}
    </g>
  );
}

function TextEditor({ o, zoom, onChange, onDone }: { o: TextObj; zoom: number; onChange: (t: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const id = requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const m = measureText({ ...o, text: o.text || 'M' });
  const lines = Math.max(1, o.text.split('\n').length);
  return (
    <textarea
      ref={ref}
      aria-label="Text on the page"
      value={o.text}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          (e.target as HTMLTextAreaElement).blur();
        }
      }}
      className="absolute m-0 resize-none overflow-hidden border-0 bg-transparent p-0 outline outline-2 outline-offset-2 outline-accent-strong"
      style={{
        left: o.x * zoom,
        top: o.y * zoom,
        width: (m.w + o.size) * zoom,
        height: lines * o.size * LINE_HEIGHT * zoom,
        font: cssFont(o, o.size * zoom),
        lineHeight: LINE_HEIGHT,
        color: o.color,
        whiteSpace: 'pre',
      }}
    />
  );
}

/** Reads an image file as PNG or JPEG data (other formats are converted to PNG). */
export async function imageToDataUrl(file: Blob): Promise<{ src: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const { width: w, height: h } = bmp;
  let src: string;
  if (file.type === 'image/png' || file.type === 'image/jpeg') {
    src = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsDataURL(file);
    });
  } else {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(bmp, 0, 0);
    src = c.toDataURL('image/png');
  }
  bmp.close();
  return { src, w, h };
}
