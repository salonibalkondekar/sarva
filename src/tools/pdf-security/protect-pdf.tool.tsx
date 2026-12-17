import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { ALL, allAllowed, lock, PasswordPair, PermsField, type Perms } from './perms.tsx';

interface S {
  pw: string;
  confirm: string;
  useOwner: boolean;
  owner: string;
  perms: Perms;
}

export default function ProtectPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to protect it"
      dropHint="Add a password that is needed to open the file. Locked with AES-256."
      action="Protect PDF"
      actionIcon="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4"
      initial={{ pw: '', confirm: '', useOwner: false, owner: '', perms: ALL }}
      panel={({ s, set }) => (
        <>
          <PasswordPair label="Password to open" pw={s.pw} confirm={s.confirm} onPw={(pw) => set({ pw })} onConfirm={(confirm) => set({ confirm })} />
          <PermsField value={s.perms} onChange={(perms) => set({ perms })} label="After opening, people can" />
          <Check label="Use a separate owner password" hint="Needed later to lift the limits above." checked={s.useOwner} onChange={(useOwner) => set({ useOwner })} />
          {s.useOwner && <TextField label="Owner password" type="password" value={s.owner} onChange={(owner) => set({ owner })} autoComplete="new-password" />}
          {!allAllowed(s.perms) && !s.useOwner && <p className="m-0 text-xs text-muted">Without an owner password, the limits can never be lifted, even by you.</p>}
        </>
      )}
      blocked={({ s }) => {
        if (!s.pw) return 'Type a password.';
        if (s.pw !== s.confirm) return 'The two passwords are different.';
        if (s.useOwner && !s.owner) return 'Type the owner password, or untick that option.';
        if (s.useOwner && s.owner === s.pw) return 'The owner password must be different from the open password.';
        return null;
      }}
      run={async ({ pdf, s }, progress) => {
        progress('Locking…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        lock(doc, { user: s.pw, owner: s.useOwner ? s.owner : undefined, perms: s.perms });
        return { name: `${pdf.name} (protected).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}
