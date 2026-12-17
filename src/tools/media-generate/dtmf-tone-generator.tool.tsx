import { NumberField, TextField } from '../../ui/fields.tsx';
import GeneratorTool from '../../ui/media/GeneratorTool.tsx';
import { cleanDigits, DTMF, dtmf, dtmfLength, KEYPAD, RATE, type DtmfS } from '../../lib/media/synth.ts';

const SUB: Record<string, string> = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', 0: '+' };

export default function DtmfToneGenerator() {
  return (
    <GeneratorTool<DtmfS>
      initial={{ digits: '0123456789', toneMs: 150, gapMs: 80 }}
      make={dtmf}
      length={dtmfLength}
      mono={() => true}
      label="Keypad tone wave"
      disabled={(s) => !dtmfLength(s)}
      name={(s) => `Tones ${cleanDigits(s.digits).replace(/[*#,]/g, (c) => ({ '*': 'star', '#': 'hash', ',': '_' })[c]!).slice(0, 40) || 'empty'}`}
      readout={(s) => <p className="m-0 h-display break-all text-2xl font-semibold tracking-wider" data-readout>{cleanDigits(s.digits) || '–'}</p>}
      panel={({ s, set }) => (
        <>
          <TextField label="Number to dial" value={s.digits} onChange={(digits) => set({ digits })} hint="0–9, *, #, A–D. A comma adds a half-second pause." />
          <NumberField label="Tone length" unit="ms" min={40} max={2000} step={10} value={s.toneMs} onChange={(toneMs) => set({ toneMs })} />
          <NumberField label="Gap" unit="ms" min={0} max={2000} step={10} value={s.gapMs} onChange={(gapMs) => set({ gapMs })} />
        </>
      )}
      stage={({ s, set, blip }) => (
        <section aria-label="Keypad" className="card mx-auto grid w-full max-w-[340px] grid-cols-4 gap-2 p-3">
          {KEYPAD.join('').split('').map((k) => (
            <button
              key={k}
              type="button"
              className="btn btn-ghost flex h-14 flex-col gap-0 text-lg font-semibold"
              aria-label={`Key ${k}`}
              onClick={() => {
                set({ digits: s.digits + k });
                const [a, b] = DTMF[k];
                let j = 0;
                const len = s.toneMs / 1000;
                const edge = RATE * 0.004;
                blip(([l, r], n) => {
                  for (let i = 0; i < n; i++, j++) {
                    const env = Math.min(1, j / edge, (len * RATE - j) / edge);
                    l[i] = r[i] = (Math.sin((2 * Math.PI * a * j) / RATE) + Math.sin((2 * Math.PI * b * j) / RATE)) * 0.45 * Math.max(0, env);
                  }
                }, len);
              }}
            >
              {k}
              <span className="text-[10px] font-normal leading-none text-muted">{SUB[k] ?? ' '}</span>
            </button>
          ))}
          <button type="button" className="btn btn-ghost col-span-2 h-9 text-sm" onClick={() => set({ digits: s.digits.slice(0, -1) })}>Delete last</button>
          <button type="button" className="btn btn-ghost col-span-2 h-9 text-sm" onClick={() => set({ digits: '' })}>Clear</button>
        </section>
      )}
    />
  );
}
