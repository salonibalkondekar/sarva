import { useMemo } from 'react';
import { CalcLayout, Inputs, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { qrMatrix, qrSvg } from '../../lib/qrdraw.ts';
import { printCard, QrOptions, QrOut, useQrLook, wifiEsc } from './qr-kit.tsx';

interface S {
  ssid: string;
  pass: string;
  sec: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
}

export default function WifiQrCode() {
  const [s, set, reset] = useSaved<S>('wifiqr', { ssid: '', pass: '', sec: 'WPA', hidden: false });
  const q = useQrLook();
  const passError = s.sec === 'WPA' && s.pass && (s.pass.length < 8 || s.pass.length > 63) ? 'WPA passwords are 8 to 63 characters' : s.sec === 'WEP' && s.pass && ![5, 13, 10, 26].includes(s.pass.length) ? 'WEP keys are 5 or 13 characters (or 10 or 26 hex digits)' : undefined;
  const content = s.ssid ? `WIFI:T:${s.sec};S:${wifiEsc(s.ssid)};${s.sec !== 'nopass' ? `P:${wifiEsc(s.pass)};` : ''}${s.hidden ? 'H:true;' : ''};` : '';
  const svg = useMemo(() => {
    const m = content ? qrMatrix(content, q.look.ecc).m : undefined;
    return m ? qrSvg(m, q.look) : '';
  }, [content, q.look]);
  return (
    <CalcLayout onReset={() => (reset(), q.reset())} copy={() => content} copyLabel="Copy contents" panel={<QrOptions q={q} />}>
      <Inputs cols={2}>
        <TextIn label="Network name (SSID)" value={s.ssid} onChange={(ssid) => set({ ssid })} placeholder="Home WiFi" />
        {s.sec !== 'nopass' && <TextIn label="Password" value={s.pass} onChange={(pass) => set({ pass })} error={passError} mono />}
        <Segmented label="Security" name="wifi-sec" value={s.sec} onChange={(sec) => set({ sec })} options={[{ value: 'WPA', label: 'WPA/WPA2/WPA3' }, { value: 'WEP', label: 'WEP' }, { value: 'nopass', label: 'None' }]} />
        <div className="flex items-end pb-2">
          <Check label="Hidden network" checked={s.hidden} onChange={(hidden) => set({ hidden })} />
        </div>
      </Inputs>
      <QrOut text={content} look={q.look} name={`wifi-${s.ssid.replace(/[^\w-]+/g, '-') || 'network'}`} caption={s.ssid ? <span>Point a phone camera at it to join <strong>{s.ssid}</strong>.</span> : undefined}>
        <button type="button" className="btn btn-ghost self-start" onClick={() => printCard(s.ssid, svg, [['Network', s.ssid], ...(s.sec !== 'nopass' ? ([['Password', s.pass]] as [string, string][]) : [])])}>
          Print a card
        </button>
      </QrOut>
    </CalcLayout>
  );
}
