import { useEffect, useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { icons } from '../../ui/fields.tsx';
import { CopyBtn, Pane, SaveBtn, areaCls } from '../../ui/text/kit.tsx';
import { lockText, unlockText } from '../../lib/security/crypt.ts';
import { LockFields, emptyLock, lockProblem, lockWith, type LockState } from './lockui.tsx';

/** Lock text into an age text block, or unlock one. Nothing is stored: the text is gone when the tab closes. */
export default function CryptText({ purpose }: { purpose: 'lock' | 'unlock' }) {
  const lock = purpose === 'lock';
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [compact, setCompact] = useState(false);
  const [ls, setLs] = useState<LockState>(emptyLock);
  const set = (p: Partial<LockState>) => setLs((x) => ({ ...x, ...p }));
  useEffect(() => {
    setOutput('');
    setError('');
  }, [input, ls, compact]);

  const problem = !input.trim() ? (lock ? 'Type the text to lock.' : 'Paste the locked text.') : lockProblem(ls, purpose);
  const go = async () => {
    setBusy(true);
    setError('');
    try {
      setOutput(lock ? await lockText(input, lockWith(ls, 'lock'), compact) : await unlockText(input, lockWith(ls, 'unlock')));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      mainLabel="Text"
      actions={
        <>
          <SaveBtn text={() => output + '\n'} name={lock ? 'locked.txt' : 'unlocked.txt'} label="Save .txt" disabled={!output} />
          {output ? <CopyBtn primary label={lock ? 'Copy locked text' : 'Copy text'} text={() => output} /> : <PrimaryButton label={lock ? 'Lock text' : 'Unlock text'} icon={lock ? icons.lock : icons.unlock} busy={busy} disabled={!!problem} onClick={go} />}
        </>
      }
      panelTitle={lock ? 'Lock' : 'Unlock'}
      panel={
        <>
          <LockFields s={ls} set={set} purpose={purpose} />
          {lock && <Segmented label="Write as" name="compact" value={compact ? 'line' : 'block'} onChange={(v) => setCompact(v === 'line')} options={[{ value: 'block', label: 'Text block' }, { value: 'line', label: 'One line' }]} />}
          {output && (
            <button type="button" className="btn btn-ghost self-start" onClick={go} disabled={busy}>
              {lock ? 'Lock again' : 'Unlock again'}
            </button>
          )}
          {busy && <p role="status" className="m-0 text-[13px] text-ink2">{lock ? 'Locking…' : 'Unlocking…'}</p>}
        </>
      }
    >
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2" style={{ gridTemplateRows: 'minmax(300px, 1fr)' }}>
        <Pane title={lock ? 'Text' : 'Locked text'} className="flex-1">
          <textarea
            aria-label={lock ? 'Text' : 'Locked text'}
            className={`${areaCls} ${lock ? 'text-[15px]' : 'font-mono text-[12px]'}`}
            placeholder={lock ? 'Type or paste the text to lock…' : 'Paste the locked text, from -----BEGIN to END-----…'}
            value={input}
            spellCheck={false}
            onChange={(e) => setInput(e.target.value)}
          />
        </Pane>
        <Pane title={lock ? 'Locked text' : 'Text'} info={output ? `${output.length.toLocaleString('en')} characters` : undefined} right={output ? <CopyBtn small text={() => output} /> : null} className="flex-1">
          {error ? (
            <p role="alert" className="m-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>
          ) : (
            <textarea aria-label="Result" readOnly className={`${areaCls} ${lock ? 'font-mono text-[12px]' : 'text-[15px]'}`} placeholder={lock ? 'The locked text shows here. Anyone with the password can open it with Sarva or the free age app.' : 'The text shows here.'} value={output} spellCheck={false} />
          )}
        </Pane>
      </div>
    </ToolLayout>
  );
}
