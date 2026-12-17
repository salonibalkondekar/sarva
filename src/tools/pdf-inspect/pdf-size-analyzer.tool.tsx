import { PDFArray, PDFDict, PDFName, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { libDoc, dictOf, filtersOf, get, nameStr, numVal, objectSize, pageDicts, pageResources, resourceEntries } from './inspect.ts';
import { Async, Card, CopyButton, jsonFile, Note, Stats, Table, useAsync } from './common.tsx';
import { formatBytes } from '../../lib/format.ts';
import { toolHref } from '../../lib/paths.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

type Cat = 'images' | 'fonts' | 'content' | 'files' | 'forms' | 'metadata' | 'other';
const CATS: { id: Cat; label: string; color: string }[] = [
  { id: 'images', label: 'Images', color: '#0f766e' },
  { id: 'fonts', label: 'Fonts', color: '#7c3aed' },
  { id: 'content', label: 'Page content', color: '#1d4ed8' },
  { id: 'files', label: 'Attached files', color: '#c2410c' },
  { id: 'forms', label: 'Forms and annotations', color: '#be123c' },
  { id: 'metadata', label: 'Metadata', color: '#a16207' },
  { id: 'other', label: 'Structure and other', color: '#64748b' },
];

interface Obj {
  num: number;
  cat: Cat;
  size: number;
  what: string;
}

interface Report {
  fileSize: number;
  sums: Record<Cat, number>;
  objects: Obj[];
  perPage: { n: number; content: number; images: number }[];
  count: number;
}

async function analyse(pdf: LoadedPdf): Promise<Report> {
  const doc = await libDoc(pdf);
  const ctx = doc.context;
  const all = ctx.enumerateIndirectObjects();
  const tag = new Map<string, Cat>();
  const mark = (o: PDFObject | undefined, cat: Cat) => {
    if (o instanceof PDFRef && !tag.has(o.toString())) tag.set(o.toString(), cat);
  };
  const markArr = (o: PDFObject | undefined, cat: Cat) => {
    mark(o, cat);
    const a = ctx.lookup(o as PDFRef);
    if (a instanceof PDFArray) a.asArray().forEach((x) => mark(x, cat));
  };

  // Pass 1: follow references whose role is known from where they are used.
  for (const [, obj] of all) {
    const d = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!d) continue;
    const type = nameStr(get(ctx, d, 'Type'));
    if (type === 'FontDescriptor') ['FontFile', 'FontFile2', 'FontFile3', 'CIDSet'].forEach((k) => mark(d.get(PDFName.of(k)), 'fonts'));
    if (type === 'Font') {
      ['FontDescriptor', 'ToUnicode', 'Widths', 'Encoding', 'CIDToGIDMap', 'W'].forEach((k) => mark(d.get(PDFName.of(k)), 'fonts'));
      markArr(d.get(PDFName.of('DescendantFonts')), 'fonts');
    }
    if (type === 'Page') markArr(d.get(PDFName.of('Contents')), 'content');
    if (type === 'Filespec') {
      const ef = dictOf(ctx, d.get(PDFName.of('EF')));
      ef?.values().forEach((v) => mark(v, 'files'));
    }
    if (type === 'Annot' || d.has(PDFName.of('AP'))) {
      const ap = dictOf(ctx, d.get(PDFName.of('AP')));
      ap?.values().forEach((v) => {
        mark(v, 'forms');
        const sub = ctx.lookup(v as PDFRef);
        if (sub instanceof PDFDict) sub.values().forEach((x) => mark(x, 'forms'));
      });
    }
    if (nameStr(get(ctx, d, 'Subtype')) === 'Image') mark(d.get(PDFName.of('SMask')), 'images');
  }
  mark(ctx.trailerInfo.Info as PDFObject | undefined, 'metadata');
  mark(doc.catalog.get(PDFName.of('AcroForm')), 'forms');

  // Pass 2: classify every object.
  const objects: Obj[] = [];
  const sums = Object.fromEntries(CATS.map((c) => [c.id, 0])) as Record<Cat, number>;
  for (const [ref, obj] of all) {
    // Object and cross-reference streams only hold other objects, which are counted on their own.
    if (obj instanceof PDFStream && /^(ObjStm|XRef)$/.test(nameStr(get(ctx, obj.dict, 'Type')) ?? '')) continue;
    const size = objectSize(obj);
    const d = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    const type = d ? nameStr(get(ctx, d, 'Type')) : undefined;
    const sub = d ? nameStr(get(ctx, d, 'Subtype')) : undefined;
    let cat: Cat = tag.get(ref.toString()) ?? 'other';
    let what = type ?? (obj instanceof PDFStream ? 'Stream' : obj instanceof PDFArray ? 'Array' : 'Object');
    if (obj instanceof PDFStream && sub === 'Image') {
      cat = 'images';
      const w = numVal(get(ctx, obj.dict, 'Width'));
      const h = numVal(get(ctx, obj.dict, 'Height'));
      const f = filtersOf(ctx, obj.dict);
      what = `Image ${w ?? '?'}×${h ?? '?'}${f.length ? ` · ${f.join(', ').replace('DCTDecode', 'JPEG').replace('FlateDecode', 'Flate').replace('JPXDecode', 'JPEG 2000')}` : ''}`;
    } else if (type === 'Font' || type === 'FontDescriptor') {
      cat = 'fonts';
      what = `${type} ${(nameStr(get(ctx, d!, 'BaseFont')) ?? nameStr(get(ctx, d!, 'FontName')) ?? '').replace(/^[A-Z]{6}\+/, '')}`.trim();
    } else if (cat === 'fonts' && obj instanceof PDFStream) what = 'Font file';
    else if (type === 'EmbeddedFile') cat = 'files';
    else if (type === 'Filespec') cat = 'files';
    else if (type === 'Metadata') cat = 'metadata';
    else if (type === 'Annot' || sub === 'Widget') {
      cat = 'forms';
      what = `${sub ?? 'Annotation'}`;
    } else if (obj instanceof PDFStream && sub === 'Form' && cat === 'other') {
      cat = 'content';
      what = 'Form XObject';
    } else if (cat === 'content' && obj instanceof PDFStream) what = 'Page content';
    else if (type === 'Page') cat = 'content';
    else if (type === 'ObjStm' || type === 'XRef') what = type;
    sums[cat] += size;
    objects.push({ num: ref.objectNumber, cat, size, what });
  }

  // Rough size per page: its content streams plus the images it draws.
  const perPage = pageDicts(doc).map((p, i) => {
    let content = 0;
    let images = 0;
    const c = p.get(PDFName.of('Contents'));
    const list = c instanceof PDFRef && ctx.lookup(c) instanceof PDFArray ? (ctx.lookup(c) as PDFArray).asArray() : c instanceof PDFArray ? c.asArray() : [c];
    for (const x of list) {
      const s = ctx.lookup(x as PDFRef);
      if (s) content += objectSize(s);
    }
    for (const x of resourceEntries(ctx, pageResources(ctx, p), 'XObject')) {
      if (x.obj instanceof PDFStream) {
        if (nameStr(get(ctx, x.obj.dict, 'Subtype')) === 'Image') images += objectSize(x.obj);
        else content += objectSize(x.obj);
      }
    }
    return { n: i + 1, content, images };
  });

  objects.sort((a, b) => b.size - a.size);
  return { fileSize: pdf.bytes.length, sums, objects, perPage, count: all.length };
}

export default function SizeAnalyzer() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to see what takes up space"
      dropHint="Images, fonts, page content and attachments, measured."
      action="Download report"
      initial={{}}
      panelTitle="Report"
      panel={({ pdf }) => (
        <CopyButton
          text={async () => {
            const r = await analyse(pdf);
            const total = Object.values(r.sums).reduce((a, b) => a + b, 0) || 1;
            return [`${pdf.file.name}: ${formatBytes(r.fileSize)}`, ...CATS.filter((c) => r.sums[c.id]).sort((a, b) => r.sums[b.id] - r.sums[a.id]).map((c) => `${c.label}: ${Math.round((r.sums[c.id] / total) * 1000) / 10}%`)].join('\n');
          }}
        />
      )}
      main={({ pdf }) => <View pdf={pdf} />}
      run={async ({ pdf }) => {
        const r = await analyse(pdf);
        const total = Object.values(r.sums).reduce((a, b) => a + b, 0) || 1;
        return jsonFile(`${pdf.name} size report.json`, {
          fileSize: r.fileSize,
          objects: r.count,
          categories: CATS.map((c) => ({ category: c.label, bytes: r.sums[c.id], percent: Math.round((r.sums[c.id] / total) * 1000) / 10 })),
          largest: r.objects.slice(0, 25).map((o) => ({ object: o.num, category: o.cat, bytes: o.size, what: o.what })),
          pages: r.perPage,
        });
      }}
    />
  );
}

function View({ pdf }: { pdf: LoadedPdf }) {
  const state = useAsync(pdf, 'size', () => analyse(pdf));
  return (
    <Async state={state} text="Measuring every object…">
      {(r) => {
        const total = Object.values(r.sums).reduce((a, b) => a + b, 0) || 1;
        const share = (c: Cat) => r.sums[c] / total;
        const rows = CATS.filter((c) => r.sums[c.id] > 0).sort((a, b) => r.sums[b.id] - r.sums[a.id]);
        const est = (c: Cat) => Math.round(share(c) * r.fileSize);
        const top = rows[0];
        const maxPage = Math.max(1, ...r.perPage.map((p) => p.content + p.images));
        return (
          <div className="flex flex-col gap-3">
            <Stats items={[{ label: 'File size', value: formatBytes(r.fileSize) }, { label: 'Objects', value: r.count.toLocaleString() }, { label: 'Biggest part', value: top ? top.label : '—', hint: top ? `${Math.round(share(top.id) * 100)}% of the file` : undefined }, { label: 'Per page', value: formatBytes(r.fileSize / Math.max(1, pdf.pages)), hint: 'on average' }]} />
            {share('images') > 0.5 && (
              <Note>Images make up <strong>{Math.round(share('images') * 100)}%</strong> of this file. <a className="font-semibold text-accent-strong" href={toolHref('compress-pdf')}>Compress PDF</a> can shrink them and keep the text sharp.</Note>
            )}
            {share('fonts') > 0.3 && <Note>Fonts take <strong>{Math.round(share('fonts') * 100)}%</strong>. Fully embedded fonts are large; saving from the original app with “subset fonts” turned on makes them smaller.</Note>}
            {share('files') > 0.2 && <Note>Attached files take <strong>{Math.round(share('files') * 100)}%</strong>. See them with <a className="font-semibold text-accent-strong" href={toolHref('pdf-attachment-extractor')}>PDF Attachment Extractor</a>.</Note>}
            {share('metadata') > 0.1 && <Note>Metadata takes <strong>{Math.round(share('metadata') * 100)}%</strong>. <a className="font-semibold text-accent-strong" href={toolHref('remove-pdf-metadata')}>Remove PDF Metadata</a> can strip it.</Note>}
            <Card title="Where the space goes">
              <div className="flex flex-col gap-3 p-4">
                <div className="flex h-3 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
                  {rows.map((c) => <span key={c.id} style={{ width: `${share(c.id) * 100}%`, background: c.color }} />)}
                </div>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {rows.map((c) => (
                    <li key={c.id} data-cat={c.label} className="grid grid-cols-[14px_1fr_auto_52px] items-center gap-2.5 text-sm">
                      <span className="h-3 w-3 rounded-sm" style={{ background: c.color }} />
                      <span>{c.label}</span>
                      <span className="tabular-nums text-ink2">≈ {formatBytes(est(c.id))}</span>
                      <span className="text-right font-semibold tabular-nums">{(share(c.id) * 100).toFixed(share(c.id) < 0.1 ? 1 : 0)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
            <div className="grid gap-3 xl:grid-cols-2">
              <Card title="Largest objects">
                <Table label="Largest objects" head={['Object', 'What', 'Size']} align={['r', 'l', 'r']} rows={r.objects.slice(0, 15).map((o) => [o.num, <span className="break-all">{o.what}</span>, formatBytes(o.size)])} />
              </Card>
              <Card title="Pages">
                <Table
                  label="Size per page"
                  head={['Page', 'Content', 'Images', '']}
                  align={['r', 'r', 'r', 'l']}
                  rows={r.perPage.slice(0, 200).map((p) => [p.n, formatBytes(p.content), p.images ? formatBytes(p.images) : '—', <span className="block h-1.5 min-w-14 rounded-full bg-surface2"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${((p.content + p.images) / maxPage) * 100}%` }} /></span>])}
                />
                <p className="m-0 border-t border-line px-4 py-2 text-xs text-muted">Images used on several pages count on each of them.</p>
              </Card>
            </div>
          </div>
        );
      }}
    </Async>
  );
}
