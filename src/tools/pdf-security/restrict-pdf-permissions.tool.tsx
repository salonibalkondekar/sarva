import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { allAllowed, lock, PasswordPair, PermsField, type Perms } from './perms.tsx';

interface S {
  owner: string;
  confirm: string;
  perms: Perms;
}

export default function RestrictPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to limit what people can do"
      dropHint="It still opens without a password, but printing, copying or editing can be blocked."
      action="Apply limits"
      actionIcon="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4"
      initial={{ owner: '', confirm: '', perms: { print: true, copy: false, edit: false, annotate: false, forms: true, assemble: false } }}
      panel={({ s, set }) => (
        <>
          <PermsField value={s.perms} onChange={(perms) => set({ perms })} />
          <PasswordPair label="Owner password" pw={s.owner} confirm={s.confirm} onPw={(owner) => set({ owner })} onConfirm={(confirm) => set({ confirm })} />
          <p className="m-0 text-xs text-muted">Needed to lift the limits later. Readers that ignore PDF limits can still copy, so do not rely on this for secrets.</p>
        </>
      )}
      blocked={({ s }) => {
        if (allAllowed(s.perms)) return 'Untick at least one thing to block.';
        if (!s.owner) return 'Type an owner password.';
        if (s.owner !== s.confirm) return 'The two passwords are different.';
        return null;
      }}
      run={async ({ pdf, s }, progress) => {
        progress('Applying limits…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        lock(doc, { owner: s.owner, perms: s.perms });
        return { name: `${pdf.name} (restricted).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}
