import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons, TextField } from '../../ui/fields.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { checkCode, groupCode, newSecret, otpUri, parseOtp, totp, type OtpAccount } from '../../lib/security/totp.ts';
import { qrSvg, readQr } from '../../lib/qr.ts';
import { refreshIcon } from './gen.tsx';

type Row = OtpAccount & { id: number };
let nextId = 1;

function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Ring({ left, period }: { left: number; period: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const frac = left / period;
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="4" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={left <= 5 ? 'var(--warn)' : 'var(--accent)'} strokeWidth="4" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} strokeLinecap="round" transform="rotate(-90 20 20)" />
      <text x="20" y="24.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{Math.ceil(left)}</text>
    </svg>
  );
}

function CodeCard({ a, now, onRemove }: { a: Row; now: number; onRemove: () => void }) {
  const code = totp(a, now);
  const next = totp(a, now, 1);
  const left = a.period - ((now / 1000) % a.period);
  const name = a.issuer && a.account ? `${a.issuer} · ${a.account}` : a.issuer || a.account || 'Account';
  return (
    <div className="card flex items-center gap-4 px-4 py-3" data-account={name}>
      <Ring left={left} period={a.period} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13px] font-medium text-ink2">{name}</span>
        <span className="h-display text-3xl font-semibold tabular-nums tracking-wide" data-code>{groupCode(code)}</span>
        <span className="text-xs text-muted">
          Next <span className="tabular-nums" data-next>{groupCode(next)}</span>
          {a.algo !== 'SHA1' || a.period !== 30 ? ` · ${a.algo.replace('SHA', 'SHA-')}, every ${a.period}s` : ''}
        </span>
      </div>
      <CopyBtn label="Copy" text={() => totp(a, Date.now())} />
      <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${name}`} onClick={onRemove}>
        <Icon d={icons.x} size={15} />
      </button>
    </div>
  );
}

const qrIcon = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2';

export default function TotpGenerator() {
  const now = useNow();
  const [mode, setMode] = useState<'codes' | 'new'>('codes');
  const [rows, setRows] = useState<Row[]>([]);
  const [input, setInput] = useState('');
  const [name, setName] = useState('');
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period, setPeriod] = useState(30);
  const [algo, setAlgo] = useState<OtpAccount['algo']>('SHA1');
  const [error, setError] = useState('');
  const picRef = useRef<HTMLInputElement>(null);

  // A new secret, for setting up 2FA on your own app or site.
  const [fresh, setFresh] = useState<OtpAccount>(() => ({ secret: newSecret(), issuer: 'My App', account: 'me@example.com', digits: 6, period: 30, algo: 'SHA1' }));
  const [svg, setSvg] = useState('');
  const [trial, setTrial] = useState('');
  useEffect(() => {
    qrSvg(otpUri(fresh)).then(setSvg);
  }, [fresh]);

  const add = (text: string) => {
    setError('');
    try {
      const a = parseOtp(text);
      const isLink = /^otpauth:/i.test(text.trim());
      const row: Row = { ...a, id: nextId++, account: isLink ? a.account : name.trim() || a.account, digits: isLink ? a.digits : digits, period: isLink ? a.period : period, algo: isLink ? a.algo : algo };
      setRows((r) => [...r, row]);
      setInput('');
      setName('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That isn’t a secret key Sarva can read.');
    }
  };
  const fromPicture = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith('image/'));
    if (!f) return;
    setError('');
    const text = await readQr(f).catch(() => null);
    if (!text) setError('No QR code found in that picture.');
    else if (!/^otpauth:\/\//i.test(text)) setError('That QR code isn’t a 2FA code (it doesn’t start with otpauth://).');
    else {
      setMode('codes');
      add(text);
    }
  };
  // Pasting a screenshot of a QR code works too.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.some((f) => f.type.startsWith('image/'))) {
        e.preventDefault();
        fromPicture(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const verdict = trial.replace(/\s/g, '').length >= fresh.digits ? checkCode(fresh, trial, now) : undefined;

  return (
    <ToolLayout
      mainLabel="Codes"
      onFiles={fromPicture}
      overlayText="Drop a QR picture"
      actions={
        mode === 'codes' ? (
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => picRef.current?.click()}>
            <Icon d={qrIcon} />
            Read a QR picture
          </button>
        ) : (
          <>
            <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => setFresh((f) => ({ ...f, secret: newSecret() }))}>
              <Icon d={refreshIcon} />
              New secret
            </button>
            <CopyBtn primary label="Copy link" text={() => otpUri(fresh)} />
          </>
        )
      }
      panelTitle="2FA"
      panel={
        <>
          <Segmented label="I want to" name="mode" value={mode} onChange={setMode} options={[{ value: 'codes', label: 'Get codes' }, { value: 'new', label: 'Set up 2FA' }]} />
          {mode === 'codes' ? (
            <>
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                Secret key or otpauth:// link
                <input className="field font-mono text-[12px]" value={input} spellCheck={false} autoComplete="off" placeholder="JBSW Y3DP EHPK 3PXP" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && input.trim() && add(input)} />
              </label>
              {!/^otpauth:/i.test(input.trim()) && (
                <>
                  <TextField label="Name" value={name} placeholder="e.g. Email" onChange={setName} />
                  <Segmented label="Digits" name="digits" value={digits} onChange={setDigits} options={[{ value: 6, label: '6' }, { value: 8, label: '8' }]} />
                  <Segmented label="New code every" name="period" value={period} onChange={setPeriod} options={[{ value: 30, label: '30 s' }, { value: 60, label: '60 s' }]} />
                  <Segmented label="Algorithm" name="algo" value={algo} onChange={setAlgo} options={[{ value: 'SHA1', label: 'SHA-1' }, { value: 'SHA256', label: 'SHA-256' }, { value: 'SHA512', label: 'SHA-512' }]} />
                </>
              )}
              <button type="button" className="btn btn-primary self-start" disabled={!input.trim()} onClick={() => add(input)}>
                <Icon d={icons.plus} />
                Add
              </button>
              {error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
              <p className="m-0 text-xs text-muted">Nothing is saved. The codes are gone when you close this tab.</p>
            </>
          ) : (
            <>
              <TextField label="App or site name" value={fresh.issuer} onChange={(issuer) => setFresh((f) => ({ ...f, issuer }))} />
              <TextField label="Account" value={fresh.account} onChange={(account) => setFresh((f) => ({ ...f, account }))} />
              <Segmented label="Digits" name="fdigits" value={fresh.digits} onChange={(d) => setFresh((f) => ({ ...f, digits: d }))} options={[{ value: 6, label: '6' }, { value: 8, label: '8' }]} />
              <Segmented label="New code every" name="fperiod" value={fresh.period} onChange={(p) => setFresh((f) => ({ ...f, period: p }))} options={[{ value: 30, label: '30 s' }, { value: 60, label: '60 s' }]} />
              <Segmented label="Algorithm" name="falgo" value={fresh.algo} onChange={(a) => setFresh((f) => ({ ...f, algo: a }))} options={[{ value: 'SHA1', label: 'SHA-1' }, { value: 'SHA256', label: 'SHA-256' }, { value: 'SHA512', label: 'SHA-512' }]} />
              {fresh.algo !== 'SHA1' || fresh.digits !== 6 || fresh.period !== 30 ? <p className="m-0 text-xs text-warn">Some apps only support SHA-1, 6 digits, every 30 s.</p> : null}
            </>
          )}
          <input ref={picRef} type="file" className="sr-only" aria-label="QR picture" accept="image/*" onChange={(e) => { fromPicture([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </>
      }
    >
      {mode === 'codes' ? (
        rows.length ? (
          <div className="flex flex-col gap-3" data-codes>
            {rows.map((r) => (
              <CodeCard key={r.id} a={r} now={now} onRemove={() => setRows((x) => x.filter((y) => y.id !== r.id))} />
            ))}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line-strong p-8 text-center">
            <Icon d={qrIcon} size={36} />
            <p className="h-display m-0 text-xl font-semibold">Add a secret key, or drop a QR picture</p>
            <p className="m-0 text-sm text-muted">A screenshot of the setup QR code works. You can also paste one.</p>
          </div>
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="card flex items-center justify-center bg-white p-4" data-qr dangerouslySetInnerHTML={{ __html: svg.replace('<svg ', '<svg style="width:100%;height:auto;max-width:288px" aria-label="QR code to scan with an authenticator app" role="img" ') }} />
          <div className="flex min-w-0 flex-col gap-3">
            <div className="card flex flex-col gap-1 px-4 py-3">
              <span className="text-xs font-medium text-muted">Secret key</span>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-lg" data-secret>{fresh.secret.match(/.{1,4}/g)!.join(' ')}</code>
                <CopyBtn small label="Copy" text={() => fresh.secret} />
              </div>
            </div>
            <div className="card flex flex-col gap-1 px-4 py-3">
              <span className="text-xs font-medium text-muted">Link inside the QR code</span>
              <code className="break-all font-mono text-[12px] text-ink2" data-uri>{otpUri(fresh)}</code>
            </div>
            <div className="card flex flex-col gap-2 px-4 py-3">
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                Scan it with your phone, then type the code it shows
                <input className="field max-w-[200px] font-mono text-lg tracking-widest" inputMode="numeric" value={trial} onChange={(e) => setTrial(e.target.value)} placeholder={'0'.repeat(fresh.digits)} />
              </label>
              {verdict !== undefined && (
                <p className={`m-0 text-sm font-medium ${verdict === null ? 'text-danger' : 'text-accent-strong'}`} data-verdict>
                  {verdict === null ? 'That code doesn’t match. Check the phone’s clock is right.' : verdict === 0 ? 'It matches. The setup works.' : `It matches, but your phone’s clock is ${verdict < 0 ? 'behind' : 'ahead'} by about ${fresh.period} seconds.`}
                </p>
              )}
              <p className="m-0 text-xs text-muted">Current code: <span className="tabular-nums" data-current>{groupCode(totp(fresh, now))}</span></p>
            </div>
          </div>
        </div>
      )}
    </ToolLayout>
  );
}
