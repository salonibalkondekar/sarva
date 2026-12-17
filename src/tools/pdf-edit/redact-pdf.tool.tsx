import { useState } from 'react';
import EditorTool from './EditorTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, PanelTitle } from '../../ui/fields.tsx';
import type { EditorApi } from './editor/Editor.tsx';
import { findBoxes, PRESETS, saveRedacted, type PresetKey } from './redact.ts';

let opts = { dpi: 200, keepMeta: false };

function RedactPanel({ api }: { api: EditorApi }) {
  const [terms, setTerms] = useState('');
  const [presets, setPresets] = useState<PresetKey[]>([]);
  const [whole, setWhole] = useState(false);
  const [dpi, setDpi] = useState(opts.dpi);
  const [keepMeta, setKeepMeta] = useState(opts.keepMeta);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  opts = { dpi, keepMeta };
  const count = api.objects.filter((o) => o.type === 'redact').length;
  const pagesHit = new Set(api.objects.filter((o) => o.type === 'redact').map((o) => o.page)).size;

  async function search() {
    setBusy(true);
    setMsg('');
    try {
      const found = await findBoxes(api.sources[0], api.pages, terms.split(/\n|,/), presets, whole);
      api.addObjects(found);
      setMsg(found.length ? `Marked ${found.length} match${found.length === 1 ? '' : 'es'}. Check them on the pages.` : 'No matches found. Scanned pages have no text to search; draw boxes over them instead.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PanelTitle>Find and mark</PanelTitle>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Words or phrases
        <textarea className="field resize-y py-2" rows={2} value={terms} placeholder="One per line, or separated by commas" onChange={(e) => setTerms(e.target.value)} />
      </label>
      <Check label="Whole words only" checked={whole} onChange={setWhole} />
      <div className="flex flex-col gap-1.5">
        {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
          <Check key={k} label={PRESETS[k].label} checked={presets.includes(k)} onChange={(on) => setPresets((p) => (on ? [...p, k] : p.filter((x) => x !== k)))} />
        ))}
      </div>
      <button type="button" className="btn btn-ghost self-start" disabled={busy || (!terms.trim() && !presets.length)} onClick={search}>{busy ? 'Searching…' : 'Mark matches'}</button>
      {msg && <p role="status" className="m-0 text-[13px] text-ink2">{msg}</p>}

      <PanelTitle>Output</PanelTitle>
      <p className="m-0 rounded-lg bg-surface2 p-2.5 text-[13px] leading-snug text-ink">
        Pages with redactions are turned into pictures, so the hidden text is really gone. Their other text can no longer be selected. Pages without redactions stay as they are.
      </p>
      <Segmented label="Picture quality" name="dpi" value={dpi} onChange={setDpi} options={[{ value: 150, label: '150 dpi' }, { value: 200, label: '200 dpi' }, { value: 300, label: '300 dpi' }]} />
      <Check label="Keep title and author" hint="Other document details are always removed." checked={keepMeta} onChange={setKeepMeta} />
      <p className="m-0 text-[13px] text-ink2">{count ? `${count} area${count === 1 ? '' : 's'} on ${pagesHit} page${pagesHit === 1 ? '' : 's'}` : 'Drag over anything to black it out, or search above.'}</p>
      {count > 0 && <button type="button" className="self-start border-0 bg-transparent p-0 text-[13px] font-medium text-danger underline" onClick={() => api.removeObjects((o) => o.type === 'redact')}>Clear all marks</button>}
    </>
  );
}

export default function RedactPdf() {
  return (
    <EditorTool
      dropTitle="Drop a PDF to redact"
      dropHint="Black out names, numbers and anything private. The text underneath is removed, not just hidden."
      tools={['select', 'redact']}
      panelTitle="Marks"
      extra={(api) => <RedactPanel api={api} />}
      saveLabel="Redact and save"
      blocked={({ objects }) => (objects.some((o) => o.type === 'redact') ? null : 'Mark at least one area to redact.')}
      save={async ({ sources, pages, objects }, progress) => ({
        name: `${sources[0].name} (redacted).pdf`,
        blob: await saveRedacted(sources[0], pages, objects, opts.dpi, opts.keepMeta, progress),
      })}
    />
  );
}
