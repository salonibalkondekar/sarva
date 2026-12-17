import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readPerms, type Perms } from './perms.tsx';

interface S {
  state: 'checking' | 'none' | 'password' | 'limits';
  perms: Perms | null;
}

const NAMES: [keyof Perms, string][] = [['print', 'printing'], ['copy', 'copying'], ['edit', 'editing'], ['annotate', 'comments'], ['forms', 'form filling'], ['assemble', 'page changes']];

export default function UnlockPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a locked PDF"
      dropHint="Type its password once and save a copy that opens without it. Limits on printing or copying are lifted too."
      action="Unlock PDF"
      actionIcon="M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2"
      initial={{ state: 'checking', perms: null }}
      onOpen={async (pdf, set) => {
        let encrypted = false;
        try {
          await PDFDocument.load(pdf.bytes, { updateMetadata: false });
        } catch {
          encrypted = true;
        }
        const perms = await readPerms(pdf.doc);
        set({ perms, state: !encrypted ? 'none' : pdf.password ? 'password' : 'limits' });
      }}
      panelTitle="Lock"
      panel={({ s }) => {
        const blocked = s.perms ? NAMES.filter(([k]) => !s.perms![k]).map(([, n]) => n) : [];
        return (
          <p className="m-0 text-[13px] text-ink2" data-lock-state={s.state}>
            {s.state === 'checking' && 'Checking…'}
            {s.state === 'none' && 'This PDF is not locked. There is nothing to remove.'}
            {s.state === 'password' && `Opened with your password. The copy will open without one${blocked.length ? `, and allow ${blocked.join(', ')}` : ''}.`}
            {s.state === 'limits' && `This PDF opens freely but blocks ${blocked.join(', ') || 'some actions'}. The copy will have no limits.`}
          </p>
        );
      }}
      blocked={({ s }) => (s.state === 'none' ? 'This PDF is not locked.' : null)}
      run={async ({ pdf }, progress) => {
        progress('Unlocking…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        return { name: `${pdf.name} (unlocked).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}
