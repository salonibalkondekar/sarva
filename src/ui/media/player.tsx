import { useEffect, useRef, useState } from 'react';
import { Icon } from '../fields.tsx';
import { formatTime } from '../../lib/media/audio.ts';

let shared: AudioContext | null = null;
const ctx = () => (shared ??= new AudioContext());

export interface Player {
  /** Which sound is playing ('' when stopped). */
  playing: string;
  /** Play position in seconds of the sound last played. */
  time: number;
  play: (key: string, buf: AudioBuffer, from?: number, to?: number) => void;
  stop: () => void;
  seek: (sec: number) => void;
}

/** Plays AudioBuffers straight from memory, one at a time. */
export function usePlayer(): Player {
  const [playing, setPlaying] = useState('');
  const [time, setTime] = useState(0);
  const src = useRef<AudioBufferSourceNode | null>(null);
  const raf = useRef(0);
  const last = useRef<{ key: string; buf: AudioBuffer; to?: number } | null>(null);

  const stop = () => {
    cancelAnimationFrame(raf.current);
    if (src.current) {
      src.current.onended = null;
      try {
        src.current.stop();
      } catch {
        /* already stopped */
      }
      src.current = null;
    }
    setPlaying('');
  };

  const play = (key: string, buf: AudioBuffer, from = 0, to?: number) => {
    stop();
    const c = ctx();
    void c.resume();
    const node = c.createBufferSource();
    node.buffer = buf;
    node.connect(c.destination);
    const start = Math.max(0, Math.min(from, buf.duration - 0.01));
    const end = to ?? buf.duration;
    node.start(0, start, Math.max(0.01, end - start));
    const t0 = c.currentTime - start;
    node.onended = () => {
      cancelAnimationFrame(raf.current);
      setPlaying('');
      src.current = null;
    };
    src.current = node;
    last.current = { key, buf, to };
    setPlaying(key);
    const tick = () => {
      setTime(Math.min(end, c.currentTime - t0));
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const seek = (sec: number) => {
    setTime(sec);
    if (playing && last.current) play(last.current.key, last.current.buf, sec, last.current.to);
  };

  useEffect(() => stop, []);
  return { playing, time, play, stop, seek };
}

export function PlayButton({ player, id, buf, label = 'Play', from, to, onPlay }: { player: Player; id: string; buf: AudioBuffer | null; label?: string; from?: number; to?: number; onPlay?: () => void }) {
  const on = player.playing === id;
  return (
    <button
      type="button"
      className="icon-quiet h-8 w-auto flex-none gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-medium"
      disabled={!buf}
      aria-pressed={on}
      onClick={() => {
        if (on) player.stop();
        else if (buf) {
          onPlay?.();
          player.play(id, buf, from ?? 0, to);
        }
      }}
    >
      <Icon d={on ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M7 4l13 8-13 8z'} size={14} />
      {on ? 'Stop' : label}
    </button>
  );
}

export const Time = ({ sec, ms }: { sec: number; ms?: boolean }) => <span className="tabular-nums">{formatTime(sec, ms)}</span>;
