import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, SelectField } from '../../ui/fields.tsx';
import { LevelMeter, RecTimer, permissionText, pickMime, stopStream, useCountdown, useDevices, useRecorder } from '../../ui/media/recorder.tsx';
import { useRunner } from '../../ui/run.tsx';
import { convertVideo } from '../../lib/media/video.ts';
import { formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

interface Take {
  id: number;
  name: string;
  blob: Blob;
  url: string;
  ext: 'mp4' | 'webm';
}

interface S {
  camera: string;
  mic: string;
  quality: 720 | 1080;
  mirror: boolean;
  screenSound: boolean;
  micToo: boolean;
  countdown: number;
}

let nextId = 0;
const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-');

/** Recording made by the browser, re-packed so players can seek in it and see its length. */
async function tidy(blob: Blob): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
  try {
    const r = await convertVideo(blob, { container: ext });
    return { blob: r.blob, ext };
  } catch {
    return { blob, ext };
  }
}

/** Screen or camera recorder. */
export default function VideoRecorder({ mode }: { mode: 'camera' | 'screen' }) {
  const cam = mode === 'camera';
  const [s, setS] = useState<S>({ camera: '', mic: '', quality: 1080, mirror: true, screenSound: true, micToo: false, countdown: cam ? 0 : 3 });
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [takes, setTakes] = useState<Take[]>([]);
  const [working, setWorking] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const extra = useRef<{ streams: MediaStream[]; ctx?: AudioContext }>({ streams: [] });
  const cams = useDevices('videoinput', !!stream);
  const mics = useDevices('audioinput', !!stream);
  const rec = useRecorder();
  const count = useCountdown();
  const runner = useRunner();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));

  const close = () => {
    stopStream(stream);
    extra.current.streams.forEach(stopStream);
    void extra.current.ctx?.close();
    extra.current = { streams: [] };
    setStream(null);
  };
  useEffect(() => () => close(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  const openCamera = async (o = s) => {
    setError('');
    close();
    try {
      const st = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: o.camera ? { exact: o.camera } : undefined, width: { ideal: o.quality === 1080 ? 1920 : 1280 }, height: { ideal: o.quality } },
        audio: o.mic === 'none' ? false : { deviceId: o.mic ? { exact: o.mic } : undefined },
      });
      setStream(st);
    } catch (e) {
      setError(permissionText(e, 'camera'));
    }
  };

  /** Screen picture plus the screen's sound and/or the microphone, mixed into one track. */
  const openScreen = async (): Promise<MediaStream | null> => {
    setError('');
    close();
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: s.screenSound });
      const tracks: MediaStreamTrack[] = [...display.getVideoTracks()];
      const sources: MediaStream[] = [];
      if (display.getAudioTracks().length) sources.push(new MediaStream(display.getAudioTracks()));
      if (s.micToo) {
        const m = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: s.mic && s.mic !== 'none' ? { exact: s.mic } : undefined } });
        extra.current.streams.push(m);
        sources.push(m);
      }
      if (sources.length === 1) tracks.push(...sources[0].getAudioTracks());
      else if (sources.length > 1) {
        const ctx = new AudioContext();
        const dest = ctx.createMediaStreamDestination();
        sources.forEach((src) => ctx.createMediaStreamSource(src).connect(dest));
        extra.current.ctx = ctx;
        tracks.push(...dest.stream.getAudioTracks());
      }
      extra.current.streams.push(display);
      const st = new MediaStream(tracks);
      // The browser's own "Stop sharing" button ends the recording.
      display.getVideoTracks()[0].addEventListener('ended', () => void stopRec());
      setStream(st);
      return st;
    } catch (e) {
      setError(permissionText(e, 'screen'));
      return null;
    }
  };

  const startRec = async () => {
    const st = cam ? stream : await openScreen();
    if (!st) return;
    await count.run(s.countdown);
    rec.start(st, pickMime(true));
  };
  const stopRec = async () => {
    const raw = await rec.stop();
    if (!cam) close();
    setWorking('Finishing the recording…');
    const t = await tidy(raw);
    setWorking('');
    setTakes((all) => [{ id: (nextId += 1), name: `${cam ? 'Webcam' : 'Screen'} ${stamp()}`, blob: t.blob, url: URL.createObjectURL(t.blob), ext: t.ext }, ...all]);
  };
  useEffect(() => () => takes.forEach((t) => URL.revokeObjectURL(t.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const asMp4 = (t: Take) =>
    runner.run(async (progress) => {
      const r = await convertVideo(t.blob, { container: 'mp4', forceTranscode: true }, (x) => progress(`Making MP4… ${Math.round(x * 100)}%`));
      return { name: `${t.name}.mp4`, blob: r.blob };
    }, { title: () => 'MP4 saved' });

  const live = rec.state !== 'idle';
  return (
    <ToolLayout
      mainLabel="Recorder"
      actions={takes[0] ? <button type="button" className="btn btn-primary" onClick={() => downloadBlob(takes[0].blob, `${takes[0].name}.${takes[0].ext}`)}><Icon d={icons.download} />Save .{takes[0].ext}</button> : undefined}
      panelTitle="Options"
      panel={
        <>
          {cam ? (
            <>
              {cams.length > 0 && <SelectField label="Camera" value={s.camera || cams[0].id} onChange={(camera) => { const o = { ...s, camera }; setS(o); if (stream && !live) void openCamera(o); }} options={cams.map((c) => ({ value: c.id, label: c.label }))} />}
              <SelectField label="Microphone" value={s.mic || mics[0]?.id || 'none'} onChange={(mic) => { const o = { ...s, mic }; setS(o); if (stream && !live) void openCamera(o); }} options={[...mics.map((m) => ({ value: m.id, label: m.label })), { value: 'none', label: 'No sound' }]} />
              <Segmented label="Quality" name="quality" value={s.quality} disabled={live} onChange={(quality) => { const o = { ...s, quality }; setS(o); if (stream) void openCamera(o); }} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }]} />
              <Check label="Mirror the preview" hint="The recording is saved the right way round" checked={s.mirror} onChange={(mirror) => set({ mirror })} />
            </>
          ) : (
            <>
              <Check label="Record the screen's sound" hint="Tab or system sound, where the browser allows it" checked={s.screenSound} disabled={live} onChange={(screenSound) => set({ screenSound })} />
              <Check label="Add my microphone" hint="For talking over the screen" checked={s.micToo} disabled={live} onChange={(micToo) => set({ micToo })} />
              {s.micToo && mics.length > 0 && <SelectField label="Microphone" value={s.mic || mics[0].id} onChange={(mic) => set({ mic })} options={mics.map((m) => ({ value: m.id, label: m.label }))} />}
            </>
          )}
          <Segmented label="Count down" name="countdown" value={s.countdown} disabled={live} onChange={(countdown) => set({ countdown })} options={[{ value: 0, label: 'None' }, { value: 3, label: '3 s' }, { value: 5, label: '5 s' }]} />
        </>
      }
      runner={runner}
    >
      <section aria-label="Record" className="card flex flex-col gap-3 p-3">
        <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl bg-black">
          {stream ? (
            <video ref={video} autoPlay muted playsInline aria-label="Live preview" className="max-h-[50vh] w-full object-contain" style={cam && s.mirror ? { transform: 'scaleX(-1)' } : undefined} />
          ) : (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <p className="m-0 text-sm text-white/80">{cam ? 'The camera is only used on this page. Nothing is uploaded.' : 'You choose a screen, window or tab in the next step. Nothing is uploaded.'}</p>
              {cam && <button type="button" className="btn btn-primary" onClick={() => openCamera()}>Turn on camera</button>}
            </div>
          )}
          {count.n > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-7xl font-bold text-white" aria-live="assertive">{count.n}</span>}
        </div>
        {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <RecTimer state={rec.state} elapsed={rec.elapsed} />
          <div className="min-w-[140px] flex-1">{stream && stream.getAudioTracks().length > 0 && <LevelMeter stream={stream} label="Sound level" />}</div>
          {!live ? (
            <button type="button" className="btn btn-primary" disabled={(cam && !stream) || count.n > 0 || !!working} onClick={startRec}><span className="h-3 w-3 rounded-full bg-danger" aria-hidden="true" />{cam ? 'Record' : 'Choose screen & record'}</button>
          ) : (
            <>
              {rec.state === 'recording' ? <button type="button" className="btn btn-ghost" onClick={rec.pause}>Pause</button> : <button type="button" className="btn btn-ghost" onClick={rec.resume}>Resume</button>}
              <button type="button" className="btn btn-primary" onClick={stopRec}><span className="h-3 w-3 rounded-sm bg-on-accent" aria-hidden="true" />Stop</button>
            </>
          )}
        </div>
        {working && <p role="status" className="m-0 text-sm text-ink2">{working}</p>}
      </section>
      {takes.length > 0 && (
        <ul className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }} aria-label="Recordings">
          {takes.map((t) => (
            <li key={t.id} className="card flex flex-col gap-2 p-2.5" data-take>
              <video src={t.url} controls playsInline aria-label={t.name} className="aspect-video w-full rounded-lg bg-black object-contain" />
              <div className="flex items-center gap-1">
                <p className="m-0 min-w-0 flex-1 truncate text-[13px] font-medium" title={t.name}>{t.name}<span className="block text-xs font-normal text-muted">{t.ext.toUpperCase()} · {formatBytes(t.blob.size)}</span></p>
                {t.ext === 'webm' && <button type="button" className="btn btn-ghost h-8 px-2 text-xs" onClick={() => asMp4(t)}>MP4</button>}
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Save ${t.name}`} onClick={() => downloadBlob(t.blob, `${t.name}.${t.ext}`)}><Icon d={icons.download} size={15} /></button>
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Delete ${t.name}`} onClick={() => { URL.revokeObjectURL(t.url); setTakes((all) => all.filter((x) => x.id !== t.id)); }}><Icon d={icons.trash} size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ToolLayout>
  );
}
