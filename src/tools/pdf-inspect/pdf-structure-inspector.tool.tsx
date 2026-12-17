import { useMemo, useState } from 'react';
import { PDFArray, PDFBool, PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString, type PDFDocument, type PDFObject } from '@cantoo/pdf-lib';
import { useSinglePdf, FileBar } from '../../ui/pdf/useSinglePdf.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { libDoc, asText, filtersOf, hexDump, nameStr, streamData, textStr } from './inspect.ts';
import { Async, Card, useAsync } from './common.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { formatBytes } from '../../lib/format.ts';

export default function StructureInspector() {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty('Drop a PDF to look inside it', 'Browse its objects, dictionaries and streams.')}</>;
  return <Inspector key={single.pdf.id} pdf={single.pdf} replace={single.addFiles} clear={single.clear} />;
}

type Root = 'trailer' | number;

interface Picked {
  num: number | null;
  stream: PDFStream;
}

function Inspector({ pdf, replace, clear }: { pdf: LoadedPdf; replace: (f: File[]) => void; clear: () => void }) {
  const state = useAsync(pdf, 'lib', () => libDoc(pdf));
  const [history, setHistory] = useState<Root[]>(['trailer']);
  const [goto, setGoto] = useState('');
  const [gotoErr, setGotoErr] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const root = history[history.length - 1];
  const jump = (r: Root) => setHistory((h) => (h[h.length - 1] === r ? h : [...h, r]));

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this PDF instead"
      panelTitle="Navigate"
      wide
      panel={
        <Async state={state}>
          {(doc) => (
            <>
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Number(goto);
                  if (!Number.isInteger(n) || !doc.context.lookup(PDFRef.of(n, 0)) && !findRef(doc, n)) {
                    setGotoErr(`There is no object ${goto}.`);
                    return;
                  }
                  setGotoErr('');
                  jump(n);
                }}
              >
                <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-ink2">
                  Go to object
                  <input className={`field ${gotoErr ? 'border-danger' : ''}`} inputMode="numeric" value={goto} placeholder={`1 – ${doc.context.largestObjectNumber}`} onChange={(e) => setGoto(e.target.value.replace(/\D/g, ''))} />
                </label>
                <button type="submit" className="btn btn-ghost">Go</button>
              </form>
              {gotoErr && <p className="m-0 text-xs text-danger">{gotoErr}</p>}
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="btn btn-ghost min-h-8 px-3 text-[13px]" onClick={() => jump('trailer')}>Trailer</button>
                <button type="button" className="btn btn-ghost min-h-8 px-3 text-[13px]" onClick={() => { const r = doc.context.trailerInfo.Root; if (r instanceof PDFRef) jump(r.objectNumber); }}>Catalog</button>
                <button type="button" className="btn btn-ghost min-h-8 px-3 text-[13px]" disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))}>← Back</button>
              </div>
              {picked ? <StreamPreview picked={picked} doc={doc} onClose={() => setPicked(null)} /> : <p className="m-0 text-xs text-muted">Choose “Show data” on a stream to see its contents here.</p>}
            </>
          )}
        </Async>
      }
    >
      <FileBar pdf={pdf} onChange={clear} />
      <Async state={state}>
        {(doc) => (
          <>
            <Card title={root === 'trailer' ? 'Trailer' : `Object ${root}`} right={<span className="text-xs text-muted">{doc.context.enumerateIndirectObjects().length.toLocaleString()} objects</span>}>
              <div data-tree className="overflow-x-auto px-2 py-2 font-mono text-[12.5px] leading-6">
                {root === 'trailer' ? (
                  Object.entries(doc.context.trailerInfo)
                    .filter(([, v]) => v)
                    .map(([k, v]) => <Node key={k} doc={doc} label={k} obj={v as PDFObject} depth={0} jump={jump} pick={setPicked} open={k === 'Root'} />)
                ) : (
                  <ObjectRoot doc={doc} num={root} jump={jump} pick={setPicked} />
                )}
              </div>
            </Card>
            <AllObjects doc={doc} jump={jump} />
          </>
        )}
      </Async>
    </ToolLayout>
  );
}

function findRef(doc: PDFDocument, n: number): PDFRef | undefined {
  return doc.context.enumerateIndirectObjects().find(([r]) => r.objectNumber === n)?.[0];
}

function ObjectRoot({ doc, num, jump, pick }: { doc: PDFDocument; num: number; jump: (r: Root) => void; pick: (p: Picked) => void }) {
  const ref = findRef(doc, num);
  const obj = ref ? doc.context.lookup(ref) : undefined;
  if (!ref || !obj) return <p className="m-0 p-2 font-sans text-sm text-muted">There is no object {num}.</p>;
  return <Node doc={doc} label={`${ref.objectNumber} ${ref.generationNumber} obj`} obj={obj} depth={0} jump={jump} pick={pick} open num={num} />;
}

function kindOf(o: PDFObject): string {
  if (o instanceof PDFDict) return 'dict';
  if (o instanceof PDFStream) return 'stream';
  if (o instanceof PDFArray) return 'array';
  if (o instanceof PDFRef) return 'ref';
  if (o instanceof PDFName) return 'name';
  if (o instanceof PDFString || o instanceof PDFHexString) return 'string';
  if (o instanceof PDFNumber) return 'number';
  if (o instanceof PDFBool) return 'bool';
  if (o === PDFNull) return 'null';
  return 'other';
}

function summary(doc: PDFDocument, o: PDFObject): React.ReactNode {
  if (o instanceof PDFName) return <span className="text-accent-strong">/{o.decodeText()}</span>;
  if (o instanceof PDFString || o instanceof PDFHexString) {
    const t = textStr(o) ?? '';
    return <span className="text-[color:light-dark(#9a3412,#fdba74)]">({t.length > 120 ? `${t.slice(0, 120)}…` : t})</span>;
  }
  if (o instanceof PDFNumber) return <span className="text-[color:light-dark(#1d4ed8,#93c5fd)]">{String(o.asNumber())}</span>;
  if (o instanceof PDFBool) return <span className="text-[color:light-dark(#7c3aed,#c4b5fd)]">{String(o.asBoolean())}</span>;
  if (o === PDFNull) return <span className="text-muted">null</span>;
  const d = o instanceof PDFDict ? o : o instanceof PDFStream ? o.dict : null;
  if (d) {
    const type = nameStr(d.get(PDFName.of('Type')));
    const sub = nameStr(d.get(PDFName.of('Subtype')));
    return <span className="text-muted">{o instanceof PDFStream ? 'stream ' : ''}{'<<'} {d.keys().length} keys {'>>'}{type || sub ? <span className="ml-1.5 text-ink2">{[type, sub].filter(Boolean).map((x) => `/${x}`).join(' ')}</span> : null}</span>;
  }
  if (o instanceof PDFArray) {
    const a = o.asArray();
    if (a.length <= 6 && a.every((x) => x instanceof PDFNumber || x instanceof PDFName)) return <span className="text-ink2">[{a.map((x) => (x instanceof PDFName ? `/${x.decodeText()}` : String((x as PDFNumber).asNumber()))).join(' ')}]</span>;
    return <span className="text-muted">[{a.length} items]</span>;
  }
  void doc;
  return <span className="text-muted">{o.toString().slice(0, 80)}</span>;
}

function Node({ doc, label, obj, depth, jump, pick, open = false, num = null }: { doc: PDFDocument; label: string; obj: PDFObject; depth: number; jump: (r: Root) => void; pick: (p: Picked) => void; open?: boolean; num?: number | null }) {
  const [expanded, setExpanded] = useState(open);
  const k = kindOf(obj);
  const target = obj instanceof PDFRef ? doc.context.lookup(obj) : undefined;
  const expandable = k === 'dict' || k === 'stream' || (k === 'array' && (obj as PDFArray).size() > 0) || (k === 'ref' && !!target);
  const children = useMemo(() => {
    if (!expanded) return null;
    if (obj instanceof PDFDict) return obj.entries().map(([key, v]) => [key.decodeText(), v] as const);
    if (obj instanceof PDFStream) return obj.dict.entries().map(([key, v]) => [key.decodeText(), v] as const);
    if (obj instanceof PDFArray) return obj.asArray().slice(0, 500).map((v, i) => [String(i), v] as const);
    return null;
  }, [expanded, obj]);

  return (
    <div style={{ paddingLeft: depth ? 16 : 0 }}>
      <div className="flex items-center gap-1.5 whitespace-nowrap rounded hover:bg-surface2">
        {expandable ? (
          <button type="button" aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`} className="flex h-5 w-5 flex-none items-center justify-center rounded border-0 bg-transparent p-0 text-muted hover:text-ink" onClick={() => setExpanded(!expanded)}>
            <span className={`inline-block transition-transform ${expanded ? 'rotate-90' : ''}`}>▸</span>
          </button>
        ) : (
          <span className="w-5 flex-none" />
        )}
        <span className="font-semibold text-ink">{label}</span>
        {obj instanceof PDFRef ? (
          <>
            <button type="button" className="border-0 bg-transparent p-0 font-mono text-[12.5px] text-accent-strong underline" title="Open this object" onClick={() => jump(obj.objectNumber)}>{obj.objectNumber} {obj.generationNumber} R</button>
            {target && <span className="text-xs">{summary(doc, target)}</span>}
          </>
        ) : (
          summary(doc, obj)
        )}
      </div>
      {expanded && obj instanceof PDFRef && target && <Node doc={doc} label={`${obj.objectNumber} ${obj.generationNumber} obj`} obj={target} depth={depth + 1} jump={jump} pick={pick} open num={obj.objectNumber} />}
      {children?.map(([key, v]) => <Node key={key} doc={doc} label={k === 'array' ? `[${key}]` : `/${key}`} obj={v} depth={depth + 1} jump={jump} pick={pick} />)}
      {expanded && obj instanceof PDFArray && obj.size() > 500 && <p className="m-0 pl-6 font-sans text-xs text-muted">…and {obj.size() - 500} more</p>}
      {expanded && obj instanceof PDFStream && (
        <div className="flex items-center gap-2 pl-[38px] font-sans text-xs text-ink2">
          Stream data · {formatBytes(obj instanceof PDFRawStream ? obj.contents.length : obj.getContentsSize())}
          <button type="button" className="border-0 bg-transparent p-0 font-semibold text-accent-strong underline" onClick={() => pick({ num, stream: obj })}>Show data</button>
        </div>
      )}
    </div>
  );
}

function StreamPreview({ picked, doc, onClose }: { picked: Picked; doc: PDFDocument; onClose: () => void }) {
  const s = picked.stream;
  const raw = s instanceof PDFRawStream ? s.contents : s.getContents();
  const decoded = streamData(s);
  const filters = filtersOf(doc.context, s.dict);
  const isImage = nameStr(s.dict.get(PDFName.of('Subtype'))) === 'Image';
  const data = decoded ?? raw;
  const text = isImage ? null : asText(data);
  return (
    <div data-stream className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-bg p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-sm font-semibold">{picked.num ? `Object ${picked.num} data` : 'Stream data'}</p>
        <button type="button" className="icon-quiet h-7 w-7" aria-label="Close preview" onClick={onClose}>✕</button>
      </div>
      <p className="m-0 text-xs text-ink2">
        Stored {formatBytes(raw.length)}{decoded && filters.length ? ` · decoded ${formatBytes(decoded.length)}` : ''}{filters.length ? ` · ${filters.join(', ')}` : ' · no filter'}
        {!decoded && filters.length ? ' · shown as stored (this filter is not decoded here)' : ''}
      </p>
      <pre className="m-0 max-h-[50vh] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-surface2 p-2.5 font-mono text-[11.5px] leading-relaxed text-ink">{text !== null ? text.slice(0, 20000) + (data.length > 20000 ? '\n…' : '') : hexDump(data)}</pre>
      <button type="button" className="btn btn-ghost min-h-8 self-start px-3 text-[13px]" onClick={() => downloadBlob(new Blob([data as BlobPart]), `object-${picked.num ?? 'stream'}${text !== null ? '.txt' : '.bin'}`)}>Save data</button>
    </div>
  );
}

function AllObjects({ doc, jump }: { doc: PDFDocument; jump: (r: Root) => void }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const list = useMemo(() => {
    if (!open) return [];
    return doc.context
      .enumerateIndirectObjects()
      .map(([ref, o]) => {
        const d = o instanceof PDFDict ? o : o instanceof PDFStream ? o.dict : null;
        const type = d ? [nameStr(d.get(PDFName.of('Type'))), nameStr(d.get(PDFName.of('Subtype')))].filter(Boolean).join(' / ') : '';
        return { num: ref.objectNumber, kind: kindOf(o), type };
      })
      .sort((a, b) => a.num - b.num);
  }, [open, doc]);
  const shown = list.filter((x) => !filter || `${x.num} ${x.kind} ${x.type}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <Card
      title={
        <button type="button" className="flex items-center gap-1.5 border-0 bg-transparent p-0 text-sm font-semibold text-ink" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className={`inline-block text-muted transition-transform ${open ? 'rotate-90' : ''}`}>▸</span> All objects
        </button>
      }
      right={open ? <input aria-label="Filter objects" className="field h-8 min-h-8 w-44 px-2 text-[13px]" placeholder="Filter, e.g. Font" value={filter} onChange={(e) => setFilter(e.target.value)} /> : undefined}
    >
      {open && (
        <ul className="m-0 grid max-h-[45vh] list-none overflow-auto p-2 font-mono text-[12.5px]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
          {shown.slice(0, 2000).map((x) => (
            <li key={x.num}>
              <button type="button" className="flex w-full gap-2 rounded border-0 bg-transparent px-2 py-0.5 text-left hover:bg-surface2" onClick={() => jump(x.num)}>
                <span className="w-12 text-right text-accent-strong">{x.num}</span>
                <span className="truncate text-ink2">{x.type || x.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
