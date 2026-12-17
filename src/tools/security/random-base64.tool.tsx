import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import GenTool from './gen.tsx';
import { randomBytes, toBase64 } from '../../lib/security/random.ts';

interface S {
  count: number;
  bytes: number;
  url: boolean;
  pad: boolean;
  wrap: number;
}

function make(s: S): string {
  const v = toBase64(randomBytes(s.bytes), { url: s.url, pad: s.pad });
  return s.wrap ? v.match(new RegExp(`.{1,${s.wrap}}`, 'g'))!.join('\n') : v;
}

export default function RandomBase64() {
  return (
    <GenTool<S>
      id="random-base64"
      initial={{ count: 1, bytes: 32, url: false, pad: true, wrap: 0 }}
      make={make}
      bits={(s) => s.bytes * 8}
      saveName="random-base64.txt"
      long
      panel={({ s, set }) => (
        <>
          <Slider label="Random bytes" value={s.bytes} min={1} max={1024} onChange={(bytes) => set({ bytes })} format={(v) => `${v} bytes · ${v * 8} bits`} />
          <div className="flex flex-wrap gap-1.5">
            {[16, 24, 32, 48, 64].map((b) => (
              <button key={b} type="button" className="btn btn-ghost h-8 px-2.5 text-xs" aria-pressed={s.bytes === b} onClick={() => set({ bytes: b })}>{b}</button>
            ))}
          </div>
          <Segmented label="Alphabet" name="url" value={s.url ? 'url' : 'std'} onChange={(v) => set({ url: v === 'url' })} options={[{ value: 'std', label: 'Standard + /' }, { value: 'url', label: 'URL-safe - _' }]} />
          <Check label="Pad with =" checked={s.pad} onChange={(pad) => set({ pad })} />
          <Segmented label="Break lines every" name="wrap" columns={3} value={s.wrap} onChange={(wrap) => set({ wrap })} options={[{ value: 0, label: 'Never' }, { value: 64, label: '64' }, { value: 76, label: '76' }]} />
        </>
      )}
    />
  );
}
