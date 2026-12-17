import ExtractTool, { baseInitial, type Base } from './ExtractTool.tsx';
import { Check } from '../../ui/fields.tsx';
import { findEmails } from './extract.ts';

interface S extends Base {
  lower: boolean;
  byDomain: boolean;
}

export default function ExtractEmails() {
  return (
    <ExtractTool<S>
      initial={{ ...baseInitial, lower: true, byDomain: false }}
      extract={(t, s) => findEmails(t, s)}
      noun={['email address', 'email addresses']}
      header="Email"
      saveBase="emails"
      panel={({ s, set }) => (
        <>
          <Check label="Lowercase" hint="So Ann@Mail.com and ann@mail.com count once" checked={s.lower} onChange={(lower) => set({ lower })} />
          <Check label="Group by domain" checked={s.byDomain} onChange={(byDomain) => set({ byDomain })} />
        </>
      )}
    />
  );
}
