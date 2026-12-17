import SingleAudioTool from '../../ui/media/SingleAudioTool.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import { processBuffer } from '../../lib/media/dsp-client.ts';
import { peak } from '../../lib/media/dsp.ts';
import { channelsOf, gainToDb } from '../../lib/media/audio.ts';

interface S {
  db: number;
  avoid: boolean;
}

const pct = (db: number) => `${db > 0 ? '+' : ''}${db} dB (${Math.round(10 ** (db / 20) * 100)}%)`;

export default function ChangeAudioVolume() {
  return (
    <SingleAudioTool<S>
      dropTitle="Drop a sound to make it louder or quieter"
      initial={{ db: 6, avoid: true }}
      outName={(b, s) => `${b} (${s.db > 0 ? 'louder' : 'quieter'})`}
      process={async (buf, s) => {
        const out = await processBuffer('gain', buf, s.db, s.avoid);
        const p = gainToDb(peak(channelsOf(out)));
        return { buf: out, info: `loudest point ${Number.isFinite(p) ? p.toFixed(1) : '–'} dB${p > -0.05 ? ' · clipping' : ''}` };
      }}
      panel={({ s, set, buf }) => {
        const head = -gainToDb(peak(channelsOf(buf)));
        return (
          <>
            <Slider label="Volume" value={s.db} min={-30} max={30} step={0.5} format={pct} onChange={(db) => set({ db })} />
            <p className="m-0 text-xs text-muted">Room before clipping: {Number.isFinite(head) ? `${head.toFixed(1)} dB` : 'silent file'}</p>
            <Check label="Avoid clipping" hint="Turns only the loudest moments down smoothly" checked={s.avoid} onChange={(avoid) => set({ avoid })} />
          </>
        );
      }}
    />
  );
}
