import { useEffect, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField, Slider } from '../../ui/fields.tsx';
import GeneratorTool, { type GenApi } from '../../ui/media/GeneratorTool.tsx';
import { metroLength, metronome, RATE, type Beat, type ClickSound, type MetroS } from '../../lib/media/synth.ts';

const tempoName = (b: number) => (b < 60 ? 'Largo' : b < 76 ? 'Adagio' : b < 108 ? 'Andante' : b < 120 ? 'Moderato' : b < 168 ? 'Allegro' : b < 200 ? 'Presto' : 'Prestissimo');
const beats = { current: [] as Beat[] };

/** Big tempo and a dot per beat that lights up in time with the sound. */
function Display({ api }: { api: GenApi<MetroS> }) {
  const [lit, setLit] = useState(-1);
  useEffect(() => {
    if (!api.playing) return setLit(-1);
    let raf = 0;
    const tick = () => {
      const at = api.position() * RATE;
      let cur = -1;
      for (const b of beats.current) if (b.at <= at) cur = b.beat;
      setLit(cur);
      beats.current = beats.current.filter((b) => b.at > at - RATE * 4);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [api.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const { s, set } = api;
  const nudge = (d: number) => set({ bpm: Math.min(300, Math.max(20, s.bpm + d)) });
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-ghost h-10 w-10 p-0 text-lg" aria-label="Slower" onClick={() => nudge(-1)}>−</button>
        <p className="m-0 min-w-[150px] text-center tabular-nums">
          <span className="h-display text-5xl font-semibold" data-readout>{s.bpm}</span>
          <span className="block text-sm text-muted">beats a minute · {tempoName(s.bpm)}</span>
        </p>
        <button type="button" className="btn btn-ghost h-10 w-10 p-0 text-lg" aria-label="Faster" onClick={() => nudge(1)}>+</button>
      </div>
      <div className="flex flex-wrap justify-center gap-2" role="status" aria-label={lit < 0 ? 'Stopped' : `Beat ${lit + 1}`} data-beat={lit}>
        {Array.from({ length: s.beats }, (_, i) => (
          <span key={i} className={`h-5 w-5 rounded-full border transition-colors duration-75 ${lit === i ? (i === 0 && s.accent ? 'border-accent-strong bg-accent-strong' : 'border-accent bg-accent') : 'border-line-strong'}`} />
        ))}
      </div>
    </div>
  );
}

/** Tap a few times to set the tempo. */
function TapButton({ onTempo }: { onTempo: (bpm: number) => void }) {
  const taps = useRef<number[]>([]);
  return (
    <button
      type="button"
      className="btn btn-ghost w-full"
      onClick={() => {
        const now = performance.now();
        taps.current = [...taps.current.filter((t) => now - t < 2500), now].slice(-6);
        const t = taps.current;
        if (t.length >= 2) onTempo(Math.round((60000 * (t.length - 1)) / (t[t.length - 1] - t[0])));
      }}
    >
      Tap tempo
    </button>
  );
}

export default function Metronome() {
  return (
    <GeneratorTool<MetroS>
      initial={{ bpm: 100, beats: 4, sub: 1, accent: true, sound: 'click', bars: 16 }}
      make={(get) => metronome(get, (b) => beats.current.push(b))}
      length={() => null}
      mono={() => true}
      volume={-6}
      label="Click"
      name={(s) => `Metronome ${s.bpm} bpm ${s.beats}-${s.sub}`}
      display={(api) => <Display api={api} />}
      saveLength={metroLength}
      panel={({ s, set }) => (
        <>
          <Slider label="Tempo" value={s.bpm} min={20} max={300} onChange={(bpm) => set({ bpm })} format={(v) => `${v} bpm`} />
          <TapButton onTempo={(bpm) => set({ bpm: Math.min(300, Math.max(20, bpm)) })} />
          <Segmented label="Beats in a bar" name="beats" columns={6} value={s.beats} onChange={(b) => set({ beats: b })} options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((v) => ({ value: v, label: String(v) }))} />
          <Segmented label="Clicks per beat" name="sub" value={s.sub} onChange={(sub) => set({ sub })} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 4, label: '4' }]} />
          <Segmented<ClickSound> label="Sound" name="sound" value={s.sound} onChange={(sound) => set({ sound })} options={[{ value: 'click', label: 'Click' }, { value: 'wood', label: 'Wood' }, { value: 'beep', label: 'Beep' }]} />
          <Check label="Stress the first beat" checked={s.accent} onChange={(accent) => set({ accent })} />
          <NumberField label="Bars to save" min={1} max={2000} value={s.bars} onChange={(bars) => set({ bars: Math.max(1, Math.round(bars)) })} />
        </>
      )}
    />
  );
}
