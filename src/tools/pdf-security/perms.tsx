import type { PDFDocument } from '@cantoo/pdf-lib';
import { Check } from '../../ui/fields.tsx';
import { pdfjs, type PdfJsDoc } from '../../lib/pdfjs.ts';

export interface Perms {
  print: boolean;
  copy: boolean;
  edit: boolean;
  annotate: boolean;
  forms: boolean;
  assemble: boolean;
}

export const ALL: Perms = { print: true, copy: true, edit: true, annotate: true, forms: true, assemble: true };

const LABELS: [keyof Perms, string][] = [
  ['print', 'Print'],
  ['copy', 'Copy text and pictures'],
  ['edit', 'Change the content'],
  ['annotate', 'Add comments'],
  ['forms', 'Fill in forms'],
  ['assemble', 'Insert, remove or turn pages'],
];

export function PermsField({ value, onChange, label = 'People can' }: { value: Perms; onChange: (p: Perms) => void; label?: string }) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">{label}</legend>
      {LABELS.map(([k, l]) => (
        <Check key={k} label={l} checked={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} />
      ))}
    </fieldset>
  );
}

export const allAllowed = (p: Perms) => Object.values(p).every(Boolean);

/** Reads what an open document allows, or null when it has no limits. */
export async function readPerms(doc: PdfJsDoc): Promise<Perms | null> {
  const flags = await doc.getPermissions();
  if (!flags) return null;
  const F = pdfjs.PermissionFlag;
  const set = new Set<number>(flags as Iterable<number>);
  const has = (f: number) => set.has(f);
  return {
    print: has(F.PRINT) || has(F.PRINT_HIGH_QUALITY),
    copy: has(F.COPY),
    edit: has(F.MODIFY_CONTENTS),
    annotate: has(F.MODIFY_ANNOTATIONS),
    forms: has(F.FILL_INTERACTIVE_FORMS),
    assemble: has(F.ASSEMBLE),
  };
}

export function randomPassword(): string {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a));
}

/** Locks a document with AES-256. */
export function lock(doc: PDFDocument, opts: { user?: string; owner?: string; perms: Perms }) {
  const p = opts.perms;
  const owner = opts.owner || (allAllowed(p) ? opts.user : undefined) || randomPassword();
  doc.encrypt({
    userPassword: opts.user ?? '',
    ownerPassword: owner,
    algorithm: 'AES-256',
    permissions: {
      printing: p.print ? 'highResolution' : false,
      copying: p.copy,
      modifying: p.edit,
      annotating: p.annotate,
      fillingForms: p.forms,
      contentAccessibility: true,
      documentAssembly: p.assemble,
    },
  });
}

/** A rough guide to how hard a password is to guess. */
export function strength(pw: string): { label: string; tone: string } | null {
  if (!pw) return null;
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (pw.length >= 16) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length < 6) score = 0;
  if (score <= 1) return { label: 'Weak: easy to guess', tone: 'text-danger' };
  if (score <= 3) return { label: 'Fair', tone: 'text-ink2' };
  return { label: 'Strong', tone: 'text-accent-strong' };
}

export function PasswordPair({ pw, confirm, onPw, onConfirm, label = 'Password' }: { pw: string; confirm: string; onPw: (v: string) => void; onConfirm: (v: string) => void; label?: string }) {
  const st = strength(pw);
  const mismatch = confirm.length > 0 && confirm !== pw;
  return (
    <>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        {label}
        <input className="field" type="password" autoComplete="new-password" value={pw} onChange={(e) => onPw(e.target.value)} />
        {st && <span className={`text-xs font-normal ${st.tone}`}>{st.label}</span>}
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Type it again
        <input className={`field ${mismatch ? 'border-danger' : ''}`} type="password" autoComplete="new-password" value={confirm} onChange={(e) => onConfirm(e.target.value)} />
        {mismatch && <span className="text-xs font-normal text-danger">The two passwords are different.</span>}
      </label>
    </>
  );
}
