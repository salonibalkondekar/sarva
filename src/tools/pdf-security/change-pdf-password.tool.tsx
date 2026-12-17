import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import { ALL, allAllowed, lock, PasswordPair, readPerms, type Perms } from './perms.tsx';

interface S {
  pw: string;
  confirm: string;
  remove: boolean;
  keep: boolean;
  perms: Perms | null;
}

export default function ChangePassword() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to change its password"
      dropHint="Open it with the current password, then set a new one or remove it."
      action="Save with new password"
      actionIcon="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4"
      initial={{ pw: '', confirm: '', remove: false, keep: true, perms: null }}
      onOpen={async (pdf, set) => set({ perms: await readPerms(pdf.doc) })}
      panel={({ s, set, pdf }) => (
        <>
          <p className="m-0 text-[13px] text-ink2">{pdf.password ? 'Opened with the current password.' : 'This PDF has no open password yet. Set one below.'}</p>
          <Check label="Remove the password" hint="The copy opens without a password." checked={s.remove} onChange={(remove) => set({ remove })} />
          {!s.remove && <PasswordPair label="New password" pw={s.pw} confirm={s.confirm} onPw={(pw) => set({ pw })} onConfirm={(confirm) => set({ confirm })} />}
          {s.perms && !allAllowed(s.perms) && <Check label="Keep the current limits" hint="Printing, copying or editing stay blocked as before." checked={s.keep} onChange={(keep) => set({ keep })} />}
        </>
      )}
      blocked={({ s }) => {
        if (s.remove) return null;
        if (!s.pw) return 'Type the new password.';
        if (s.pw !== s.confirm) return 'The two passwords are different.';
        return null;
      }}
      run={async ({ pdf, s }, progress) => {
        progress('Saving…');
        const doc = await loadPdfLib(pdf.bytes, pdf.password);
        const perms = s.keep && s.perms ? s.perms : ALL;
        if (!s.remove) lock(doc, { user: s.pw, perms });
        else if (!allAllowed(perms)) lock(doc, { perms });
        return { name: `${pdf.name} (${s.remove ? 'no password' : 'new password'}).pdf`, blob: await savePdf(doc) };
      }}
    />
  );
}
