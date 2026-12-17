import { useEffect, useRef, useState } from 'react';
import { CalcLayout } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { condition, DRAWN, keyName, layout, LOCATIONS, modsText, NAV, shortcut, type KeyCap, type KeyLike } from '../../lib/dev/keyboard.ts';
import { CopyRows } from '../dev-net/common.tsx';

interface Press extends KeyLike {
  type: string;
  keyCode: number;
  repeat: boolean;
  composing: boolean;
  t: number;
}

const isMacLike = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MAX_LOG = 40;

function rows(p: Press, mac: boolean): [string, string, string][] {
  const out: [string, string, string][] = [
    ['event.key', JSON.stringify(p.key), 'key'],
    ['event.code', p.code || '(empty)', 'code'],
    ['event.keyCode', String(p.keyCode), 'keycode'],
    ['Where', LOCATIONS[p.location] ?? String(p.location), 'location'],
    ['Held with it', modsText(p, mac) || 'Nothing', 'mods'],
    ['Shortcut', shortcut(p, mac), 'shortcut'],
    ['To check for it', condition(p), 'condition'],
  ];
  const cp = [...p.key].length === 1 ? p.key.codePointAt(0)! : -1;
  if (cp >= 0) out.splice(1, 0, ['Character', `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`, 'unicode']);
  if (p.repeat) out.push(['Repeat', 'Yes, the key is being held down', 'repeat']);
  if (p.composing || p.key === 'Process') out.push(['Typing method', 'An input method (IME) is composing text', 'ime']);
  return out;
}

function Board({ mac, held, tested }: { mac: boolean; held: Set<string>; tested: Set<string> }) {
  const cap = ([code, label, w = 1]: KeyCap, i: number) =>
    code ? (
      <div
        key={code + i}
        data-key={code}
        data-held={held.has(code) ? '1' : undefined}
        data-tested={tested.has(code) ? '1' : undefined}
        className={`flex h-8 min-w-0 items-center justify-center overflow-hidden rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors ${held.has(code) ? 'border-accent-strong bg-accent-strong text-white' : tested.has(code) ? 'border-accent-strong/40 bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2'}`}
        style={{ flex: `${w} ${w} 0` }}
      >
        {label}
      </div>
    ) : (
      <div key={'gap' + i} style={{ flex: '1 1 0' }} />
    );
  return (
    <section className="card flex gap-3 overflow-x-auto p-3" aria-hidden="true" data-board>
      <div className="flex min-w-[560px] flex-[15] flex-col gap-1">
        {layout(mac).map((r, i) => (
          <div key={i} className="flex gap-1">
            {r.map(cap)}
          </div>
        ))}
      </div>
      <div className="hidden w-[110px] flex-none flex-col gap-1 lg:flex">
        {NAV.map((r, i) => (
          <div key={i} className="flex h-8 gap-1">
            {r.map(cap)}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function KeyboardInspector() {
  const [mac, setMac] = useState(isMacLike);
  const [block, setBlock] = useState(true);
  const [ups, setUps] = useState(true);
  const [last, setLast] = useState<Press | null>(null);
  const [log, setLog] = useState<Press[]>([]);
  const [held, setHeld] = useState<Set<string>>(new Set());
  const [tested, setTested] = useState<Set<string>>(new Set());
  const opts = useRef({ block, ups });
  opts.current = { block, ups };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inForm = (e.target as Element | null)?.closest?.('input, button, select, textarea, label, a, [role="radio"]');
      // never trap Tab, so the keyboard can always leave the page
      if (opts.current.block && e.type === 'keydown' && e.key !== 'Tab' && !(inForm && (e.key === ' ' || e.key === 'Enter'))) e.preventDefault();
      const p: Press = { type: e.type, key: e.key, code: e.code, keyCode: e.keyCode, location: e.location, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey, repeat: e.repeat, composing: e.isComposing, t: e.timeStamp };
      if (e.type === 'keydown') {
        setLast(p);
        setHeld((h) => new Set(h).add(e.code));
        setTested((t) => (t.has(e.code) ? t : new Set(t).add(e.code)));
      } else {
        setHeld((h) => {
          // a Mac swallows other keys' keyup while ⌘ is down, so letting go of ⌘ clears them all
          if (e.key === 'Meta') return new Set();
          const n = new Set(h);
          n.delete(e.code);
          return n;
        });
      }
      if (e.type === 'keydown' || opts.current.ups) setLog((l) => [p, ...l].slice(0, MAX_LOG));
    };
    const clearHeld = () => setHeld(new Set());
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', onKey, true);
    addEventListener('blur', clearHeld);
    return () => {
      removeEventListener('keydown', onKey, true);
      removeEventListener('keyup', onKey, true);
      removeEventListener('blur', clearHeld);
    };
  }, []);

  const clear = () => {
    setLast(null);
    setLog([]);
    setHeld(new Set());
    setTested(new Set());
  };
  const offBoard = [...tested].filter((c) => c && !DRAWN.has(c));

  return (
    <CalcLayout
      wide
      onReset={clear}
      copy={last ? () => rows(last, mac).map(([k, v]) => `${k}: ${v}`).join('\n') : undefined}
      copyLabel="Copy details"
      panel={
        <>
          <Segmented label="Key names" name="kb-names" value={mac ? 'mac' : 'pc'} options={[{ value: 'mac', label: 'Mac' }, { value: 'pc', label: 'Windows' }]} onChange={(v) => setMac(v === 'mac')} />
          <Check label="Block browser shortcuts" checked={block} onChange={setBlock} />
          <Check label="Log key releases" checked={ups} onChange={setUps} />
        </>
      }
    >
      <section className="card flex min-h-[132px] flex-col items-center justify-center gap-1 p-4 text-center" data-last aria-live="polite">
        {last ? (
          <>
            <p className="h-display m-0 text-[clamp(2rem,5vw,3.4rem)] leading-none font-semibold break-all" data-shown>
              {keyName(last.key)}
            </p>
            <p className="m-0 font-mono text-[13px] text-ink2" data-sub>
              {`${last.code || 'no code'} · keyCode ${last.keyCode}${held.size > 1 ? ` · ${held.size} keys held` : ''}`}
            </p>
          </>
        ) : (
          <p className="m-0 text-[17px] text-ink2">Press any key</p>
        )}
      </section>
      <Board mac={mac} held={held} tested={tested} />
      {offBoard.length > 0 && (
        <p className="m-0 px-1 text-[12.5px] text-ink2" data-offboard>
          {`Also pressed: ${offBoard.join(', ')}`}
        </p>
      )}
      {last && <CopyRows rows={rows(last, mac)} />}
      {log.length > 0 && (
        <section className="card overflow-hidden" data-log>
          <div className="flex items-center border-b border-line px-3.5 py-2">
            <h2 className="m-0 mr-auto text-[13px] font-semibold">Events</h2>
            <button type="button" className="icon-quiet h-7 w-auto px-2 text-xs font-medium" onClick={() => setLog([])}>
              Clear
            </button>
          </div>
          <div className="max-h-[260px] overflow-auto">
            <table className="w-full border-collapse font-mono text-[12.5px]">
              <thead className="sticky top-0 bg-surface2 font-sans">
                <tr>
                  {['Event', 'key', 'code', 'keyCode', 'Held with it', 'Gap'].map((h) => (
                    <th key={h} className="px-3 py-1.5 text-left font-semibold whitespace-nowrap text-ink2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {log.map((p, i) => (
                  <tr key={`${p.t}${p.type}${i}`} className="border-t border-line" data-event={p.type}>
                    <td className="px-3 py-1 whitespace-nowrap text-ink2">{p.type === 'keydown' ? (p.repeat ? 'down (held)' : 'down') : 'up'}</td>
                    <td className="px-3 py-1 whitespace-nowrap">{JSON.stringify(p.key)}</td>
                    <td className="px-3 py-1 whitespace-nowrap">{p.code}</td>
                    <td className="px-3 py-1 whitespace-nowrap">{p.keyCode}</td>
                    <td className="px-3 py-1 whitespace-nowrap font-sans text-ink2">{modsText(p, mac)}</td>
                    <td className="px-3 py-1 text-right whitespace-nowrap text-ink2 tabular-nums">{log[i + 1] ? `${Math.round(p.t - log[i + 1].t)} ms` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </CalcLayout>
  );
}
