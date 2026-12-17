import { useId, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Icon } from '../../ui/fields.tsx';
import { typedStrength } from '../../lib/security/crypt.ts';
import { pickFrom } from '../../lib/security/random.ts';

export type Mode = 'password' | 'key';

export interface LockState {
  mode: Mode;
  pass: string;
  repeat: string;
  keys: string;
}
export const emptyLock: LockState = { mode: 'password', pass: '', repeat: '', keys: '' };

const eye = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
const eyeOff = 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2';

/** Public keys (age1…) or secret keys (AGE-SECRET-KEY-1…) found in pasted text or a keys file; comments are skipped. */
export function keysIn(text: string, kind: 'public' | 'secret'): string[] {
  const re = kind === 'public' ? /\bage1[0-9a-z]{20,}\b/g : /\bAGE-(?:PLUGIN-[A-Z0-9-]+-|SECRET-KEY-(?:PQ-)?1)[0-9A-Z]{20,}\b/g;
  return [...new Set(text.match(re) ?? [])];
}

/** What's wrong with the lock fields, or null when they're ready. */
export function lockProblem(s: LockState, purpose: 'lock' | 'unlock'): string | null {
  if (s.mode === 'password') {
    if (!s.pass) return purpose === 'lock' ? 'Type a password, or let Sarva make one.' : 'Type the password.';
    if (purpose === 'lock' && s.pass !== s.repeat) return 'The two passwords don’t match.';
    return null;
  }
  const n = keysIn(s.keys, purpose === 'lock' ? 'public' : 'secret').length;
  if (!n) return purpose === 'lock' ? 'Paste at least one public key. It starts with age1.' : 'Paste your secret key. It starts with AGE-SECRET-KEY-1.';
  return null;
}

export function lockWith(s: LockState, purpose: 'lock' | 'unlock') {
  if (s.mode === 'password') return purpose === 'lock' ? { passphrase: s.pass } : { passphrase: s.pass };
  return purpose === 'lock' ? { recipients: keysIn(s.keys, 'public') } : { identities: keysIn(s.keys, 'secret') };
}

async function makePassphrase(): Promise<string> {
  const words = (await import('../../lib/security/eff-words.ts')).default;
  return Array.from({ length: 6 }, () => pickFrom(words)).join('-');
}

const TONE = ['text-danger', 'text-warn', 'text-ink2', 'text-accent-strong'];

export function LockFields({ s, set, purpose, keyOnly }: { s: LockState; set: (p: Partial<LockState>) => void; purpose: 'lock' | 'unlock'; keyOnly?: boolean }) {
  const [show, setShow] = useState(false);
  const [made, setMade] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const passId = useId();
  const st = s.pass ? typedStrength(s.pass) : null;
  const lock = purpose === 'lock';
  const keyCount = keysIn(s.keys, lock ? 'public' : 'secret').length;
  return (
    <>
      {!keyOnly && (
        <Segmented
          label={lock ? 'Lock with' : 'Open with'}
          name="mode"
          value={s.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'password', label: 'Password' },
            { value: 'key', label: lock ? 'Their age key' : 'My age key' },
          ]}
        />
      )}
      {s.mode === 'password' ? (
        <>
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            <label htmlFor={passId}>Password</label>
            <span className="relative flex">
              <input
                id={passId}
                className="field w-full pr-10 font-mono"
                type={show ? 'text' : 'password'}
                value={s.pass}
                autoComplete={lock ? 'new-password' : 'current-password'}
                spellCheck={false}
                onChange={(e) => {
                  setMade(false);
                  set({ pass: e.target.value });
                }}
              />
              <button type="button" className="icon-quiet absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>
                <Icon d={show ? eyeOff : eye} size={15} />
              </button>
            </span>
          </div>
          {lock && (
            <>
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                Repeat password
                <input className={`field font-mono ${s.repeat && s.repeat !== s.pass ? 'border-danger' : ''}`} type={show ? 'text' : 'password'} value={s.repeat} autoComplete="new-password" spellCheck={false} onChange={(e) => set({ repeat: e.target.value })} />
              </label>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="btn btn-ghost h-8 px-2.5 text-xs"
                  onClick={async () => {
                    const p = await makePassphrase();
                    set({ pass: p, repeat: p });
                    setShow(true);
                    setMade(true);
                  }}
                >
                  Make one for me
                </button>
                {st && <span className={`text-xs font-semibold ${made ? TONE[3] : TONE[st.level]}`} data-pass-strength>{made ? 'Strong · 77 bits' : st.word}</span>}
              </div>
              {made && <p className="m-0 rounded-lg bg-warn-soft p-2.5 text-xs text-warn">Write this password down or keep it in a password manager. Without it, nobody can open the file, not even Sarva.</p>}
            </>
          )}
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            {lock ? 'Their public keys, one per line' : 'Your secret key'}
            <textarea
              className="field resize-y py-2 font-mono text-[12px] leading-relaxed"
              rows={lock ? 4 : 3}
              value={s.keys}
              spellCheck={false}
              placeholder={lock ? 'age1…' : 'AGE-SECRET-KEY-1…'}
              onChange={(e) => set({ keys: e.target.value })}
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => fileRef.current?.click()}>
              Load key file
            </button>
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              aria-label="Key file"
              accept=".txt,.key,.pub,text/plain"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) set({ keys: (s.keys ? s.keys + '\n' : '') + (await f.slice(0, 1_000_000).text()) });
                e.target.value = '';
              }}
            />
            {s.keys && <span className="text-xs text-muted" data-key-count>{keyCount ? `${keyCount} key${keyCount === 1 ? '' : 's'} found` : 'No key found yet'}</span>}
          </div>
        </>
      )}
    </>
  );
}
