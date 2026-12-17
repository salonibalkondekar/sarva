import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, Slider } from '../../ui/fields.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import Waveform from '../../ui/media/Waveform.tsx';
import { PlayButton, usePlayer } from '../../ui/media/player.tsx';
import { AudioOutputField, formatFromName, type AudioOut } from '../../ui/media/SingleAudioTool.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { AUDIO_ACCEPT, channelsOf, decodeAudio, encodeAudio, formatTime, joinBuffers, makeBuffer, resample } from '../../lib/media/audio.ts';
import { loudness } from '../../lib/media/dsp.ts';

interface Item {
  id: number;
  file: File;
  buf?: AudioBuffer;
  error?: string;
}

interface S {
  between: 'none' | 'gap' | 'blend';
  gap: number;
  blend: number;
  even: boolean;
}

let nextId = 0;

async function build(items: Item[], s: S): Promise<AudioBuffer> {
  const bufs = items.map((i) => i.buf!).filter(Boolean);
  const rate = Math.max(...bufs.map((b) => b.sampleRate));
  const ch = Math.min(2, Math.max(...bufs.map((b) => b.numberOfChannels)));
  let same = await Promise.all(bufs.map((b) => resample(b, rate, ch)));
  if (s.even && same.length > 1) {
    const levels = same.map((b) => loudness(channelsOf(b), rate).integrated);
    const finite = levels.filter(Number.isFinite);
    const target = finite.length ? Math.min(...finite.map((l) => l)) + (Math.max(...finite) - Math.min(...finite)) / 2 : 0;
    same = same.map((b, i) => {
      if (!Number.isFinite(levels[i])) return b;
      const k = 10 ** ((target - levels[i]) / 20);
      return makeBuffer(channelsOf(b).map((c) => c.map((v) => Math.max(-1, Math.min(1, v * k)))), rate);
    });
  }
  return joinBuffers(same, s.between === 'gap' ? s.gap : 0, s.between === 'blend' ? Math.min(s.blend, ...same.map((b) => b.duration / 2)) : 0);
}

export default function AudioJoiner() {
  const [items, setItems] = useState<Item[]>([]);
  const [s, setS] = useState<S>({ between: 'none', gap: 1, blend: 2, even: false });
  const [out, setOut] = useState<AudioOut>({ fmt: 'mp3', quality: 'good' });
  const [joined, setJoined] = useState<AudioBuffer | null>(null);
  const player = usePlayer();
  const runner = useRunner();
  const set = (p: Partial<S>) => setS((prev) => ({ ...prev, ...p }));
  const update = (id: number, p: Partial<Item>) => setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...p } : x)));
  useResetOn(runner, [s, out, items]);

  const add = (files: File[]) => {
    const fresh = files.map((file) => ({ id: (nextId += 1), file }));
    setItems((prev) => {
      if (!prev.length && fresh[0]) setOut((o) => ({ ...o, fmt: formatFromName(fresh[0].file.name) }));
      return [...prev, ...fresh];
    });
    for (const it of fresh) decodeAudio(it.file).then((buf) => update(it.id, { buf })).catch((e) => update(it.id, { error: e instanceof Error ? e.message : 'Could not be read.' }));
  };
  const intake = useFileIntake(add, items.length > 0);
  useEffect(() => {
    takeHandoff().then((f) => f.length && add(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = items.filter((i) => i.buf);
  const seq = useRef(0);
  useEffect(() => {
    if (ready.length < 1) {
      setJoined(null);
      return;
    }
    const id = (seq.current += 1);
    const t = setTimeout(() => build(ready, s).then((b) => id === seq.current && setJoined(b)), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, s]);

  if (!items.length) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Dropzone variant="hero" title="Drop sounds to join into one" hint="Two or more files. MP3, WAV, M4A, OGG, FLAC or videos." accept={AUDIO_ACCEPT} onFiles={add} />
      </div>
    );
  }

  const move = (i: number, d: number) => setItems((prev) => {
    const a = prev.slice();
    const j = i + d;
    if (j < 0 || j >= a.length) return prev;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  });

  const save = () => {
    if (ready.length < 2) {
      runner.setError(items.length < 2 ? 'Add at least two sounds to join.' : 'Still reading your files. One moment.');
      return;
    }
    player.stop();
    runner.run(
      async (progress) => {
        const b = joined ?? (await build(ready, s));
        const blob = await encodeAudio(b, out.fmt, out.quality, (x) => progress(`Saving… ${Math.round(x * 100)}%`));
        return { name: `joined.${out.fmt}`, blob };
      },
      { title: () => 'Joined sound saved', note: () => `${ready.length} parts · ${formatTime(joined?.duration ?? 0)}` },
    );
  };

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add sounds"
      mainLabel="Sounds"
      actions={
        <>
          <AddButton label="Add sounds" onClick={intake.open} />
          <PrimaryButton label={`Join & save .${out.fmt}`} busy={!!runner.busy} onClick={save} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Between parts" name="between" value={s.between} onChange={(between) => set({ between })} options={[{ value: 'none', label: 'Nothing' }, { value: 'gap', label: 'Silence' }, { value: 'blend', label: 'Blend' }]} />
          {s.between === 'gap' && <Slider label="Silence" value={s.gap} min={0.1} max={10} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(gap) => set({ gap })} />}
          {s.between === 'blend' && <Slider label="Blend over" value={s.blend} min={0.2} max={10} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(blend) => set({ blend })} />}
          <Check label="Even out volumes" hint="So no part is much louder than the others" checked={s.even} onChange={(even) => set({ even })} />
          <AudioOutputField value={out} onChange={setOut} />
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={AUDIO_ACCEPT} />
      <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Sounds in order">
        {items.map((it, i) => (
          <li key={it.id} data-item={it.file.name} className="card flex items-center gap-2 px-3 py-2">
            <span className="w-5 flex-none text-center text-xs font-semibold text-muted">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[13px] font-medium" title={it.file.name}>{it.file.name}</p>
              <p className="m-0 text-xs text-muted">{it.error ? <span className="text-danger">{it.error}</span> : it.buf ? `${formatTime(it.buf.duration)} · ${formatBytes(it.file.size)}` : 'Reading…'}</p>
            </div>
            <PlayButton player={player} id={`i${it.id}`} buf={it.buf ?? null} label="Play" />
            <button type="button" className="icon-quiet h-8 w-8" aria-label={`Move ${it.file.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon d="M12 19V5M6 11l6-6 6 6" size={14} /></button>
            <button type="button" className="icon-quiet h-8 w-8" aria-label={`Move ${it.file.name} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon d="M12 5v14M6 13l6 6 6-6" size={14} /></button>
            <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${it.file.name}`} onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}><Icon d={icons.trash} size={14} /></button>
          </li>
        ))}
      </ol>
      <section aria-label="Joined" className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold">Joined</span>
          <span className="mr-auto text-xs text-muted" data-info>{joined ? `${formatTime(joined.duration, true)} · ${ready.length} part${ready.length === 1 ? '' : 's'}` : ''}</span>
          <PlayButton player={player} id="joined" buf={joined} label="Play all" />
        </div>
        {joined ? <Waveform buffer={joined} height={110} label="Waveform of the joined sound" playhead={player.playing === 'joined' ? player.time : null} onSeek={(t) => player.playing === 'joined' && player.seek(t)} /> : <div className="h-[110px] rounded-lg bg-surface2" />}
      </section>
    </ToolLayout>
  );
}
