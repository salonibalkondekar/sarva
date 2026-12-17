import { CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { QrOptions, QrOut, useQrLook } from './qr-kit.tsx';

type What = 'text' | 'email' | 'phone' | 'sms';
interface S {
  what: What;
  text: string;
  email: string;
  subject: string;
  body: string;
  phone: string;
  message: string;
}

export default function QrCodeGenerator() {
  const [s, set, reset] = useSaved<S>('qrgen', { what: 'text', text: 'https://salonib.com/sarva', email: '', subject: '', body: '', phone: '', message: '' });
  const q = useQrLook();
  const tel = s.phone.replace(/[^\d+]/g, '');
  const enc = encodeURIComponent;
  const content =
    s.what === 'text'
      ? s.text
      : s.what === 'email'
        ? s.email.trim()
          ? `mailto:${s.email.trim()}${[s.subject && `subject=${enc(s.subject)}`, s.body && `body=${enc(s.body)}`].filter(Boolean).length ? `?${[s.subject && `subject=${enc(s.subject)}`, s.body && `body=${enc(s.body)}`].filter(Boolean).join('&')}` : ''}`
          : ''
        : s.what === 'phone'
          ? tel
            ? `tel:${tel}`
            : ''
          : tel
            ? `SMSTO:${tel}:${s.message}`
            : '';
  const isLink = s.what === 'text' && /^https?:\/\/\S+$/i.test(s.text.trim());
  return (
    <CalcLayout onReset={() => (reset(), q.reset())} copy={() => content} copyLabel="Copy contents" panel={<QrOptions q={q} />}>
      <Segmented label="Make a code for" hideLabel name="qr-what" value={s.what} onChange={(what) => set({ what })} options={[{ value: 'text', label: 'Text or link' }, { value: 'email', label: 'Email' }, { value: 'phone', label: 'Phone call' }, { value: 'sms', label: 'Text message' }]} />
      <Inputs cols={2}>
        {s.what === 'text' && <TextIn label="Your text or link" area rows={3} value={s.text} onChange={(text) => set({ text })} placeholder="https://… or any text" />}
        {s.what === 'email' && (
          <>
            <TextIn label="Email address" value={s.email} onChange={(email) => set({ email })} placeholder="name@example.com" error={s.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email.trim()) ? 'That doesn’t look like an email address' : undefined} />
            <TextIn label="Subject" value={s.subject} onChange={(subject) => set({ subject })} />
            <TextIn label="Message" area rows={2} value={s.body} onChange={(body) => set({ body })} />
          </>
        )}
        {(s.what === 'phone' || s.what === 'sms') && <TextIn label="Phone number" value={s.phone} onChange={(phone) => set({ phone })} placeholder="+91 98765 43210" hint="Include the country code so it works anywhere" />}
        {s.what === 'sms' && <TextIn label="Message" area rows={2} value={s.message} onChange={(message) => set({ message })} />}
      </Inputs>
      <QrOut text={content} look={q.look} name="qr-code" caption={isLink ? <span>Opens <strong>{s.text.trim()}</strong></span> : undefined} />
    </CalcLayout>
  );
}
