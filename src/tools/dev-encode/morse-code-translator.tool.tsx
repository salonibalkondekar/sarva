import { useEffect, useRef, useState } from 'react';
import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, Slider } from '../../ui/fields.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { fromMorse, looksLikeMorse, timeline, toMorse, toWav } from '../../lib/dev/morse.ts';

interface S {
  dir: 'auto' | 'enc' | 'dec';
  marks: 'ascii' | 'dots';
  wpm: number;
  fwpm: number;
  hz: number;
}

const convert = (t: string, s: S) => {
  const dec = s.dir === 'dec' || (s.dir === 'auto' && looksLikeMorse(t));
  if (dec) {
    const r = fromMorse(t);
    return { dec, code: t, text: r.text, info: r.unknown.length ? `Not Morse: ${r.unknown.slice(0, 5).join('  ')} (shown as ?)` : 'Read as Morse' };
  }
  const r = toMorse(t);
  const code = s.marks === 'dots' ? r.code.replace(/\./g, '·').replace(/-/g, '−') : r.code;
  return { dec, code: r.code, text: code, info: r.missing.length ? `No Morse for ${r.missing.slice(0, 8).join(' ')} (left out)` : undefined };
};

function Player({ code, s }: { code: string; s: S }) {
  const [playing, setPlaying] = useState(false);
  const [lit, setLit] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timers = useRef<number[]>([]);
  const stop = () => {
    audio.current?.pause();
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPlaying(false);
    setLit(false);
  };
  useEffect(() => stop, []);
  useEffect(stop, [code]);
  const steps = () => timeline(code, s.wpm, Math.min(s.fwpm, s.wpm));
  const play = () => {
    stop();
    const st = steps();
    const url = URL.createObjectURL(toWav(st, s.hz));
    const a = new Audio(url);
    audio.current = a;
    a.onended = () => {
      URL.revokeObjectURL(url);
      stop();
    };
    a.play().then(() => {
      let t = 0;
      for (const x of st) {
        timers.current.push(window.setTimeout(() => setLit(x.on), t));
        t += x.ms;
      }
      timers.current.push(window.setTimeout(() => setLit(false), t));
    });
    setPlaying(true);
  };
  const empty = !code.trim();
  return (
    <div className="card flex items-center gap-3 px-4 py-3" data-listen>
      <span className="mr-auto text-sm font-medium text-ink">Listen</span>
      <span aria-hidden="true" data-lamp={lit ? 'on' : 'off'} className={`h-4 w-4 rounded-full border border-line-strong transition-colors duration-75 ${lit ? 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]' : 'bg-surface2'}`} />
      <button type="button" className="btn" disabled={empty} onClick={playing ? stop : play}>
        <Icon d={playing ? 'M6 6h12v12H6z' : 'M7 5l12 7-12 7z'} />
        {playing ? 'Stop' : 'Play'}
      </button>
      <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={empty} onClick={() => downloadBlob(toWav(steps(), s.hz), 'morse.wav')}>
        <Icon d="M12 4v12M7 11l5 5 5-5M5 20h14" />
        Save .wav
      </button>
    </div>
  );
}

export default function MorseCodeTranslator() {
  return (
    <TextTool<S>
      initial={{ dir: 'auto', marks: 'ascii', wpm: 20, fwpm: 20, hz: 600 }}
      mono
      placeholder="Type text to turn into Morse, or paste Morse (.- / -...) to read it…"
      output={(t, s) => {
        if (!t.trim()) return '';
        const r = convert(t, s);
        return { text: r.text, info: r.info };
      }}
      saveName="morse.txt"
      view={({ deferred, s }) => <Player code={deferred.trim() ? convert(deferred, s).code.replace(/·/g, '.').replace(/−/g, '-') : ''} s={s} />}
      panel={({ s, set }) => (
        <>
          <Segmented label="Direction" name="mo-dir" value={s.dir} onChange={(dir) => set({ dir })} options={[{ value: 'auto', label: 'Auto' }, { value: 'enc', label: 'To Morse' }, { value: 'dec', label: 'To text' }]} />
          <Segmented label="Write dots as" name="mo-marks" value={s.marks} onChange={(marks) => set({ marks })} options={[{ value: 'ascii', label: '. and -' }, { value: 'dots', label: '· and −' }]} />
          <Slider label="Speed" value={s.wpm} onChange={(wpm) => set({ wpm })} min={5} max={40} format={(v) => `${v} wpm`} />
          <Slider label="Gaps at" value={Math.min(s.fwpm, s.wpm)} onChange={(fwpm) => set({ fwpm })} min={5} max={s.wpm} format={(v) => `${v} wpm`} />
          <Slider label="Tone" value={s.hz} onChange={(hz) => set({ hz })} min={300} max={1000} step={10} format={(v) => `${v} Hz`} />
        </>
      )}
    />
  );
}
