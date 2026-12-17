import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { inspect, kb, readSvg, recolor, sanitize, serialize, type SvgInfo } from '../../lib/design/svg.ts';
import { ColorIn } from '../design-color/common.tsx';
import { BackdropPick, SVG_ACCEPT, SvgStart, useSvgFiles, type Backdrop } from './common.tsx';

const TAG = 'data-sarva-i';
interface Node {
  i: number;
  tag: string;
  id: string;
  cls: string;
  kids: Node[];
}

function tree(el: Element, counter: { n: number }): Node {
  const i = counter.n++;
  el.setAttribute(TAG, String(i));
  return { i, tag: el.localName, id: el.getAttribute('id') ?? '', cls: el.getAttribute('class') ?? '', kids: [...el.children].filter((c) => c.localName !== 'parsererror').map((c) => tree(c, counter)) };
}

const BG_CSS: Record<Backdrop, string> = {
  checks: 'background-color:#fff;background-image:conic-gradient(#e4e4e7 25%,transparent 0 50%,#e4e4e7 0 75%,transparent 0);background-size:16px 16px',
  light: 'background:#fff',
  dark: 'background:#18181b',
};

function Outline({ n, sel, onSel, depth = 0 }: { n: Node; sel: number; onSel: (i: number) => void; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  return (
    <li className="m-0 list-none">
      <div className="flex items-center" style={{ paddingLeft: depth * 14 }}>
        {n.kids.length ? (
          <button type="button" className="h-5 w-5 flex-none text-[11px] text-muted" aria-label={open ? 'Fold' : 'Unfold'} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="w-5 flex-none" />
        )}
        <button type="button" className={`rounded px-1.5 py-0.5 text-left font-mono text-[12px] whitespace-nowrap ${sel === n.i ? 'bg-accent-soft text-ink' : 'text-ink2 hover:bg-surface2 hover:text-ink'}`} onClick={() => onSel(n.i)} data-node={n.i}>
          &lt;{n.tag}
          {n.id && <span className="text-accent-strong"> #{n.id}</span>}
          {n.cls && <span className="text-muted"> .{n.cls.split(/\s+/)[0]}</span>}&gt;
          {n.kids.length > 0 && !open && <span className="text-muted"> {n.kids.length}</span>}
        </button>
      </div>
      {open && n.kids.length > 0 && (
        <ul className="m-0 p-0">
          {n.kids.map((k) => (
            <Outline key={k.i} n={k} sel={sel} onSel={onSel} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return (
    <>
      <dt className="text-ink2">{k}</dt>
      <dd className="m-0 text-ink tabular-nums [overflow-wrap:anywhere]">{v}</dd>
    </>
  );
}

export default function SvgInspector() {
  const f = useSvgFiles();
  const [bg, setBg] = useState<Backdrop>('checks');
  const [sel, setSel] = useState(-1);
  const [pickHex, setPickHex] = useState('');
  const [newColor, setNewColor] = useState('#e11d48');
  const frame = useRef<HTMLIFrameElement>(null);
  const more = useRef<HTMLInputElement>(null);
  const cur = f.cur;

  const parsed = useMemo(() => {
    if (!cur || cur.error) return null;
    const doc = readSvg(cur.text);
    const info: SvgInfo = inspect(doc, cur.bytes);
    const tagged = doc.cloneNode(true) as Document;
    const root = tree(tagged.documentElement, { n: 0 });
    const safe = serialize(sanitize(tagged));
    return { doc, info, root, safe };
  }, [cur?.id, cur?.text]);

  useEffect(() => {
    setSel(-1);
    setPickHex('');
  }, [cur?.id]);

  const srcdoc = parsed ? `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;${BG_CSS[bg]}}body>svg{max-width:92%;max-height:92%;height:auto}#hl{position:fixed;pointer-events:none;outline:2px solid #e11d48;outline-offset:1px;background:rgba(225,29,72,.12);display:none}</style></head><body>${parsed.safe}<div id="hl"></div></body></html>` : '';

  // draw a box around the picked element
  const highlight = () => {
    const d = frame.current?.contentDocument;
    const hl = d?.getElementById('hl');
    if (!d || !hl) return;
    const el = sel >= 0 ? d.querySelector(`[${TAG}="${sel}"]`) : null;
    const r = el?.getBoundingClientRect();
    if (!r || (r.width === 0 && r.height === 0)) {
      hl.style.display = 'none';
      return;
    }
    Object.assign(hl.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${Math.max(1, r.width)}px`, height: `${Math.max(1, r.height)}px` });
  };
  useEffect(highlight, [sel, srcdoc]);

  const info = parsed?.info;
  const applyColor = () => {
    if (!parsed || !pickHex || !cur) return;
    const d = recolor(parsed.doc, pickHex, newColor.trim());
    f.update(cur.id, serialize(d));
    setPickHex('');
  };
  const selAttrs = useMemo(() => {
    if (!parsed || sel < 0) return null;
    const tagged = parsed.doc.cloneNode(true) as Document;
    tree(tagged.documentElement, { n: 0 });
    const el = tagged.querySelector(`[${TAG}="${sel}"]`);
    if (!el) return null;
    return { tag: el.localName, attrs: [...el.attributes].filter((a) => a.name !== TAG).map((a) => [a.name, a.value.length > 160 ? `${a.value.slice(0, 160)}…` : a.value] as [string, string]) };
  }, [parsed, sel]);

  return (
    <ToolLayout
      mainLabel="SVG"
      onFiles={f.add}
      overlayText="Drop an SVG to look inside it"
      actions={
        cur ? (
          <>
            <button type="button" className="btn" onClick={() => more.current?.click()}>
              <Icon d="M12 5v14M5 12h14" />
              Open another
            </button>
            {info && info.risks.length > 0 && (
              <button type="button" className="btn" onClick={() => downloadBlob(new Blob([serialize(sanitize(parsed!.doc))], { type: 'image/svg+xml' }), cur.name.replace(/\.svg$/i, '') + '-safe.svg')}>
                <Icon d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />
                Save a safe copy
              </button>
            )}
            <button type="button" className="btn" disabled={!!cur.error} onClick={() => downloadBlob(new Blob([cur.text], { type: 'image/svg+xml' }), cur.name)}>
              <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
              Save SVG
            </button>
            <CopyBtn primary label="Copy code" text={() => cur.text} />
          </>
        ) : undefined
      }
      panel={
        info ? (
          <>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" data-colors>
              <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Colours · {info.colors.length}</legend>
              <div className="flex flex-wrap gap-1.5">
                {info.colors.map((c) => (
                  <button key={c.hex} type="button" title={`${c.hex} · used ${c.uses}×`} aria-label={`${c.hex}, used ${c.uses} times`} aria-pressed={pickHex === c.hex} data-color={c.hex} onClick={() => setPickHex(pickHex === c.hex ? '' : c.hex)} className={`h-8 w-8 rounded-md border ${pickHex === c.hex ? 'ring-2 ring-accent-strong ring-offset-1' : 'border-line-strong'}`} style={{ background: c.hex }} />
                ))}
                {!info.colors.length && <span className="text-[13px] text-muted">None written in the file</span>}
              </div>
              {pickHex && (
                <div className="flex flex-col gap-2 rounded-lg border border-line p-2.5" data-recolor>
                  <span className="text-[13px] text-ink2">
                    Change <span className="font-mono text-ink">{pickHex}</span> everywhere to
                  </span>
                  <ColorIn compact hideLabel label="New colour" value={newColor} onChange={setNewColor} />
                  <button type="button" className="btn" onClick={applyColor}>
                    Change colour
                  </button>
                </div>
              )}
            </fieldset>
            <fieldset className="m-0 flex flex-col border-0 p-0" data-counts>
              <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Elements · {info.elements}</legend>
              <div className="flex flex-wrap gap-1.5">
                {info.counts.map(([t, n]) => (
                  <span key={t} className="rounded-md bg-surface2 px-2 py-0.5 font-mono text-[12px] text-ink2" data-count={t}>
                    {t} <span className="text-ink">{n}</span>
                  </span>
                ))}
              </div>
            </fieldset>
            {(info.fonts.length > 0 || info.text.length > 0) && (
              <fieldset className="m-0 flex flex-col gap-1 border-0 p-0" data-text>
                <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Text</legend>
                {info.fonts.map((ft) => (
                  <span key={ft} className="text-[13px] text-ink">
                    Font: {ft}
                  </span>
                ))}
                {info.text.slice(0, 8).map((t, i) => (
                  <span key={i} className="text-[13px] text-ink2 [overflow-wrap:anywhere]">
                    “{t}”
                  </span>
                ))}
              </fieldset>
            )}
            {info.ids.length > 0 && (
              <fieldset className="m-0 flex flex-col border-0 p-0">
                <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">IDs · {info.ids.length}</legend>
                <p className="m-0 font-mono text-[12px] text-ink2 [overflow-wrap:anywhere]" data-ids>
                  {info.ids.slice(0, 40).map((x) => `#${x}`).join('  ')}
                </p>
              </fieldset>
            )}
          </>
        ) : undefined
      }
    >
      <input ref={more} type="file" hidden accept={SVG_ACCEPT} onChange={(e) => (f.add([...(e.target.files ?? [])]), (e.target.value = ''))} />
      {!cur ? (
        <SvgStart title="Drop an SVG to look inside it" hint="Its size, colours, parts, fonts and anything unsafe. Nothing leaves your device." multiple={false} onFiles={f.add} onText={f.addText} />
      ) : cur.error ? (
        <div className="mx-auto flex max-w-xl flex-col items-start gap-3 py-10">
          <p className="m-0 text-[14px] text-danger" role="alert">
            {cur.error}
          </p>
          <button type="button" className="btn" onClick={f.clear}>
            Try another file
          </button>
        </div>
      ) : (
        info &&
        parsed && (
          <div className="mx-auto grid w-full max-w-[1100px] gap-3 lg:grid-cols-[1fr_340px]">
            <div className="flex min-w-0 flex-col gap-3">
              <section className="relative overflow-hidden rounded-xl border border-line" data-stage>
                <div className="absolute top-2 right-2 z-10">
                  <BackdropPick value={bg} onChange={setBg} />
                </div>
                <iframe ref={frame} title="SVG preview" sandbox="allow-same-origin" srcDoc={srcdoc} onLoad={highlight} className="block h-[380px] w-full border-0" data-frame />
              </section>
              <section className={`card flex flex-col gap-1.5 p-3.5 ${info.risks.length ? 'border-danger' : ''}`} data-safety={info.risks.length ? 'risky' : 'clean'}>
                {info.risks.length ? (
                  <>
                    <p className="m-0 text-[14px] font-medium text-danger">This file can do more than draw</p>
                    <ul className="m-0 pl-5 text-[13px] text-ink">
                      {info.risks.map((r) => (
                        <li key={r.kind} data-risk={r.kind}>
                          {r.text}
                        </li>
                      ))}
                    </ul>
                    <p className="m-0 text-[13px] text-ink2">They are switched off in this preview. Save a safe copy to remove them.</p>
                  </>
                ) : (
                  <p className="m-0 text-[14px] text-accent-strong">✓ No scripts, event handlers or outside links</p>
                )}
              </section>
              <section className="card p-3.5">
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]" data-facts>
                  <Fact k="Drawn at" v={`${Math.round(info.size.w * 100) / 100} × ${Math.round(info.size.h * 100) / 100} px${info.size.from === 'viewBox' ? ' (from the viewBox)' : info.size.from === 'default' ? ' (no size set, browser default)' : ''}`} />
                  <Fact k="width / height" v={`${info.width ?? 'not set'} / ${info.height ?? 'not set'}`} />
                  <Fact k="viewBox" v={info.viewBox ? `${info.viewBox.x} ${info.viewBox.y} ${info.viewBox.w} ${info.viewBox.h}` : 'none, so it won’t scale with CSS'} />
                  <Fact k="File size" v={kb(info.bytes)} />
                  <Fact k="Paths" v={`${info.paths}${info.pathData ? ` · ${kb(info.pathData)} of path data` : ''}`} />
                  {info.title && <Fact k="Title" v={info.title} />}
                  {info.editor && <Fact k="Made with" v={info.editor} />}
                  {info.images.length > 0 && <Fact k="Pictures inside" v={info.images.map((im) => (im.external ? `outside: ${im.href}` : `embedded ${kb(Math.round(im.bytes * 0.75))}`)).join(', ')} />}
                  {info.comments > 0 && <Fact k="Comments" v={info.comments} />}
                  <Fact k="Has CSS" v={info.hasStyle ? 'yes, a <style> block' : 'no'} />
                </dl>
              </section>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <section className="card flex max-h-[460px] flex-col overflow-hidden" data-tree>
                <p className="m-0 border-b border-line px-3.5 py-2 text-[13px] font-medium text-ink2">Parts — pick one to see it</p>
                <ul className="m-0 overflow-auto p-2">
                  <Outline n={parsed.root} sel={sel} onSel={(i) => setSel(i === sel ? -1 : i)} />
                </ul>
              </section>
              {selAttrs && (
                <section className="card flex flex-col gap-1 p-3.5" data-attrs>
                  <p className="m-0 font-mono text-[13px] font-medium text-ink">&lt;{selAttrs.tag}&gt;</p>
                  {selAttrs.attrs.length ? (
                    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-[12px]">
                      {selAttrs.attrs.map(([k, v]) => (
                        <Fact key={k} k={k} v={v} />
                      ))}
                    </dl>
                  ) : (
                    <p className="m-0 text-[13px] text-muted">No attributes</p>
                  )}
                </section>
              )}
            </div>
          </div>
        )
      )}
    </ToolLayout>
  );
}
