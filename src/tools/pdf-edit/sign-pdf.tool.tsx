import { useEffect, useState } from 'react';
import EditorTool from './EditorTool.tsx';
import SignatureMaker, { typedSignature } from './SignatureMaker.tsx';
import { Check, PanelTitle, Icon, icons } from '../../ui/fields.tsx';
import type { EditorApi } from './editor/Editor.tsx';
import { newId } from './editor/types.ts';

interface Sig {
  id: string;
  src: string;
  w: number;
  h: number;
}
const KEY = 'sarva-signatures';

function readSaved(): Sig[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((s) => typeof s?.src === 'string' && s.src.startsWith('data:image/png')) : [];
  } catch {
    return [];
  }
}

function SignPanel({ api }: { api: EditorApi }) {
  const [sigs, setSigs] = useState<Sig[]>(() => readSaved());
  const [remember, setRemember] = useState(() => readSaved().length > 0);
  const [making, setMaking] = useState(sigs.length === 0);
  const [initials, setInitials] = useState('');
  const [dateFmt, setDateFmt] = useState<'long' | 'iso' | 'short'>('long');

  useEffect(() => {
    try {
      if (remember) localStorage.setItem(KEY, JSON.stringify(sigs));
      else localStorage.removeItem(KEY);
    } catch {
      /* storage full or blocked: signatures still work for this visit */
    }
  }, [remember, sigs]);

  const place = (s: { src: string; w: number; h: number }) => {
    // Shown at about 180 pt wide; the picture keeps its full sharpness inside.
    const w = Math.min(180, s.w);
    api.placeImage(s.src, w, (w * s.h) / s.w);
  };

  const page = api.pages.find((p) => p.key === api.currentPage) ?? api.pages[0];
  const addText = (text: string) => {
    if (!page) return;
    const id = newId();
    api.addObjects([{ id, page: page.key, type: 'text', x: page.w * 0.6, y: page.h * 0.85, text, size: 12, color: '#111111', bold: false, italic: false }]);
    api.setTool('select');
    api.select(id);
  };
  const today = () => {
    const d = new Date();
    if (dateFmt === 'iso') return d.toISOString().slice(0, 10);
    if (dateFmt === 'short') return d.toLocaleDateString();
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <>
      <PanelTitle>Signature</PanelTitle>
      {sigs.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {sigs.map((s, i) => (
            <li key={s.id} className="flex items-center gap-2">
              <button type="button" aria-label={`Place signature ${i + 1}`} className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-lg border border-line bg-white p-1.5 hover:border-accent-strong" onClick={() => place(s)}>
                <img src={s.src} alt="" className="max-h-full max-w-full" />
              </button>
              <button type="button" className="icon-quiet" aria-label={`Forget signature ${i + 1}`} onClick={() => setSigs((list) => list.filter((x) => x.id !== s.id))}><Icon d={icons.trash} /></button>
            </li>
          ))}
        </ul>
      )}
      {sigs.length > 0 && <p className="m-0 text-xs text-muted">Click a signature, then click on the page where it goes.</p>}
      {making ? (
        <SignatureMaker
          onCancel={sigs.length ? () => setMaking(false) : undefined}
          onDone={(sig) => {
            const s = { ...sig, id: newId() };
            setSigs((list) => [...list, s]);
            setMaking(false);
            place(s);
          }}
        />
      ) : (
        <button type="button" className="btn btn-ghost self-start" onClick={() => setMaking(true)}>New signature</button>
      )}
      <Check label="Remember on this device" hint="Keeps your signatures in this browser only, for next time." checked={remember} onChange={setRemember} />

      <PanelTitle>Initials and date</PanelTitle>
      <div className="flex gap-2">
        <input className="field min-w-0 flex-1" aria-label="Initials" placeholder="Initials" value={initials} maxLength={6} onChange={(e) => setInitials(e.target.value)} />
        <button type="button" className="btn btn-ghost" disabled={!initials.trim()} onClick={() => {
          const sig = typedSignature(initials.trim(), 'script', '#111111');
          if (sig) {
            const w = Math.min(60, sig.w);
            api.placeImage(sig.src, w, (w * sig.h) / sig.w);
          }
        }}>Place</button>
      </div>
      <div className="flex gap-2">
        <select className="field min-w-0 flex-1" aria-label="Date format" value={dateFmt} onChange={(e) => setDateFmt(e.target.value as typeof dateFmt)}>
          <option value="long">{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</option>
          <option value="short">{new Date().toLocaleDateString()}</option>
          <option value="iso">{new Date().toISOString().slice(0, 10)}</option>
        </select>
        <button type="button" className="btn btn-ghost" onClick={() => addText(today())}>Add date</button>
      </div>
    </>
  );
}

export default function SignPdf() {
  return (
    <EditorTool
      dropTitle="Drop a PDF to sign"
      dropHint="Draw, type or upload your signature. It never leaves this device."
      tools={['select', 'text']}
      initialStyle={{ color: '#111111', size: 12 }}
      panelTitle="Text"
      extra={(api) => <SignPanel api={api} />}
      saveLabel="Save signed PDF"
      fileSuffix="signed"
      blocked={({ objects }) => (objects.length ? null : 'Place your signature on a page first.')}
    />
  );
}
