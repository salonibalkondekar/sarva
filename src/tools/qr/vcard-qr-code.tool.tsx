import { CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { QrOptions, QrOut, useQrLook, vEsc } from './qr-kit.tsx';

interface S {
  first: string;
  last: string;
  org: string;
  title: string;
  mobile: string;
  work: string;
  email: string;
  site: string;
  street: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  note: string;
}

const EMPTY: S = { first: '', last: '', org: '', title: '', mobile: '', work: '', email: '', site: '', street: '', city: '', region: '', postcode: '', country: '', note: '' };

export function vcard(s: S): string {
  const name = `${s.first} ${s.last}`.trim();
  if (!name && !s.org.trim()) return '';
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(s.last.trim())};${vEsc(s.first.trim())};;;`, `FN:${vEsc(name || s.org.trim())}`];
  if (s.org.trim()) L.push(`ORG:${vEsc(s.org.trim())}`);
  if (s.title.trim()) L.push(`TITLE:${vEsc(s.title.trim())}`);
  if (s.mobile.trim()) L.push(`TEL;TYPE=CELL:${s.mobile.trim()}`);
  if (s.work.trim()) L.push(`TEL;TYPE=WORK:${s.work.trim()}`);
  if (s.email.trim()) L.push(`EMAIL:${s.email.trim()}`);
  if (s.site.trim()) L.push(`URL:${s.site.trim()}`);
  if ([s.street, s.city, s.region, s.postcode, s.country].some((x) => x.trim())) L.push(`ADR;TYPE=WORK:;;${[s.street, s.city, s.region, s.postcode, s.country].map((x) => vEsc(x.trim())).join(';')}`);
  if (s.note.trim()) L.push(`NOTE:${vEsc(s.note.trim())}`);
  L.push('END:VCARD');
  return L.join('\r\n');
}

export default function VcardQrCode() {
  const [s, set, reset] = useSaved<S>('vcardqr', { ...EMPTY, first: 'Asha', last: 'Rao', org: 'Rao Studio', mobile: '+91 98765 43210', email: 'asha@example.com' });
  const q = useQrLook();
  const content = vcard(s);
  const f = (k: keyof S, label: string, placeholder?: string) => <TextIn label={label} value={s[k]} onChange={(v) => set({ [k]: v } as Partial<S>)} placeholder={placeholder} />;
  const name = `${s.first} ${s.last}`.trim() || s.org.trim() || 'contact';
  return (
    <CalcLayout onReset={() => (reset(), set(EMPTY), q.reset())} copy={() => content} copyLabel="Copy vCard" panel={<QrOptions q={q} />}>
      <Inputs cols={3}>
        {f('first', 'First name')}
        {f('last', 'Last name')}
        {f('org', 'Company')}
        {f('title', 'Job title')}
        {f('mobile', 'Mobile', '+91 …')}
        {f('work', 'Work phone')}
        {f('email', 'Email')}
        {f('site', 'Website', 'https://')}
        {f('note', 'Note')}
      </Inputs>
      <Inputs cols={3}>
        {f('street', 'Street')}
        {f('city', 'City')}
        {f('region', 'State or region')}
        {f('postcode', 'PIN or postcode')}
        {f('country', 'Country')}
      </Inputs>
      {!content && <p className="m-0 text-[14px] text-ink2">Add a name or a company to make the card.</p>}
      <QrOut text={content} look={q.look} name={`contact-${name.replace(/[^\w-]+/g, '-')}`} caption={content ? <span>Scanning offers to save <strong>{name}</strong> to contacts.</span> : undefined}>
        <button type="button" className="btn btn-ghost self-start" onClick={() => downloadBlob(new Blob([content + '\r\n'], { type: 'text/vcard' }), `${name.replace(/[^\w-]+/g, '-')}.vcf`)}>
          Save .vcf file
        </button>
      </QrOut>
    </CalcLayout>
  );
}
