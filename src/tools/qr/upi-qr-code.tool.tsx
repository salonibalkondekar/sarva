import { useMemo } from 'react';
import { CalcLayout, Inputs, NumInput, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { CURRENCIES, money } from '../../lib/calc/format.ts';
import { qrMatrix, qrSvg } from '../../lib/qrdraw.ts';
import { printCard, QrOptions, QrOut, useQrLook } from './qr-kit.tsx';

interface S {
  vpa: string;
  name: string;
  amount: number;
  note: string;
}

const INR = CURRENCIES.find((c) => c.code === 'INR')!;
export const VPA = /^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9.-]{1,63}$/i;

export function upiLink(s: { vpa: string; name: string; amount: number; note: string }): string {
  // UPI apps expect the @ in the ID as it is; everything else is percent-encoded.
  const e = (v: string) => encodeURIComponent(v).replace(/%40/g, '@');
  const p: string[] = [`pa=${e(s.vpa.trim())}`];
  if (s.name.trim()) p.push(`pn=${e(s.name.trim())}`);
  if (Number.isFinite(s.amount) && s.amount > 0) p.push(`am=${s.amount.toFixed(2)}`);
  p.push('cu=INR');
  if (s.note.trim()) p.push(`tn=${e(s.note.trim())}`);
  return `upi://pay?${p.join('&')}`;
}

export default function UpiQrCode() {
  const [s, set, reset] = useSaved<S>('upiqr', { vpa: '', name: '', amount: NaN, note: '' });
  const q = useQrLook();
  const vpaOk = VPA.test(s.vpa.trim());
  const content = vpaOk ? upiLink(s) : '';
  const amt = Number.isFinite(s.amount) && s.amount > 0;
  const svg = useMemo(() => {
    const m = content ? qrMatrix(content, q.look.ecc).m : undefined;
    return m ? qrSvg(m, q.look) : '';
  }, [content, q.look]);
  return (
    <CalcLayout onReset={() => (reset(), q.reset())} copy={() => content} copyLabel="Copy UPI link" panel={<QrOptions q={q} />}>
      <Inputs cols={2}>
        <TextIn label="UPI ID" value={s.vpa} onChange={(vpa) => set({ vpa })} placeholder="yourname@okbank" mono error={s.vpa.trim() && !vpaOk ? 'A UPI ID looks like name@bank' : undefined} />
        <TextIn label="Name shown to the payer" value={s.name} onChange={(name) => set({ name })} placeholder="Asha Rao" />
        <NumInput label="Amount (optional)" money={INR} value={s.amount} onChange={(amount) => set({ amount })} min={0} max={100000000} placeholder="Payer types it" />
        <TextIn label="Note (optional)" value={s.note} onChange={(note) => set({ note })} placeholder="Invoice 42" />
      </Inputs>
      {!content && !s.vpa.trim() && <p className="m-0 text-[14px] text-ink2">Enter your UPI ID to make a code any UPI app can pay.</p>}
      <QrOut
        text={content}
        look={q.look}
        name={`upi-${s.vpa.trim().replace(/[^\w-]+/g, '-')}`}
        caption={
          content ? (
            <span>
              Pays <strong>{s.name.trim() || s.vpa.trim()}</strong>
              {amt ? (
                <>
                  {' '}
                  <strong>{money(s.amount, INR, 2)}</strong>
                </>
              ) : (
                ' any amount the payer types'
              )}
              . Check the name in the payer’s app before they pay.
            </span>
          ) : undefined
        }
      >
        <button
          type="button"
          className="btn btn-ghost self-start"
          onClick={() => printCard(s.name.trim() || 'Pay with UPI', svg, [['UPI ID', s.vpa.trim()], ...(amt ? ([['Amount', money(s.amount, INR, 2)]] as [string, string][]) : []), ...(s.note.trim() ? ([['For', s.note.trim()]] as [string, string][]) : [])])}
        >
          Print a card
        </button>
      </QrOut>
    </CalcLayout>
  );
}
