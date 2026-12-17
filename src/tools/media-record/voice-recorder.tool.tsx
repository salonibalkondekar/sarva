import { useEffect, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Check, Icon, icons, SelectField } from '../../ui/fields.tsx';
import Waveform from '../../ui/media/Waveform.tsx';
import { PlayButton, usePlayer } from '../../ui/media/player.tsx';
import { AudioOutputField, type AudioOut } from '../../ui/media/SingleAudioTool.tsx';
import { LevelMeter, RecTimer, permissionText, pickMime, stopStream, useDevices, useRecorder } from '../../ui/media/recorder.tsx';
import { useRunner } from '../../ui/run.tsx';
import { decodeAudio, encodeAudio, formatTime } from '../../lib/media/audio.ts';
import { zipFiles } from '../../lib/zip.ts';

interface Take {
  id: number;
  name: string;
  blob: Blob;
  buf: AudioBuffer | null;
}

let nextId = 0;
const stamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-');

export default function VoiceRecorder() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [device, setDevice] = useState('');
  const [clean, setClean] = useState({ noise: true, echo: true, gain: true });
  const [error, setError] = useState('');
  const [takes, setTakes] = useState<Take[]>([]);
  const [out, setOut] = useState<AudioOut>({ fmt: 'mp3', quality: 'good' });
  const mics = useDevices('audioinput', !!stream);
  const rec = useRecorder();
  const player = usePlayer();
  const runner = useRunner();

  const openMic = async (id = device, opts = clean) => {
    setError('');
    stopStream(stream);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, noiseSuppression: opts.noise, echoCancellation: opts.echo, autoGainControl: opts.gain, channelCount: 2 } });
      setStream(s);
    } catch (e) {
      setStream(null);
      setError(permissionText(e, 'microphone'));
    }
  };
  useEffect(() => () => stopStream(stream), [stream]);

  const record = () => stream && rec.start(stream, pickMime(false));
  const stop = async () => {
    const blob = await rec.stop();
    const take: Take = { id: (nextId += 1), name: `Recording ${stamp()}`, blob, buf: null };
    setTakes((t) => [take, ...t]);
    decodeAudio(blob).then((buf) => setTakes((t) => t.map((x) => (x.id === take.id ? { ...x, buf } : x)))).catch(() => {});
  };

  const saveOne = (t: Take) =>
    runner.run(async (progress) => {
      if (!t.buf) throw new Error('Still reading this recording. One moment.');
      return { name: `${t.name}.${out.fmt}`, blob: await encodeAudio(t.buf, out.fmt, out.quality, (x) => progress(`Saving… ${Math.round(x * 100)}%`)) };
    }, { title: () => 'Recording saved' });
  const saveAll = () =>
    runner.run(async (progress) => {
      const files = [];
      for (const [i, t] of takes.entries()) {
        if (!t.buf) continue;
        progress(`Saving ${i + 1} of ${takes.length}…`);
        files.push({ name: `${t.name}.${out.fmt}`, blob: await encodeAudio(t.buf, out.fmt, out.quality) });
      }
      return files.length === 1 ? files[0] : { name: 'recordings.zip', blob: await zipFiles(files) };
    }, { title: () => (takes.length > 1 ? 'Recordings saved as a ZIP' : 'Recording saved') });

  return (
    <ToolLayout
      mainLabel="Recorder"
      actions={takes.length > 0 ? <button type="button" className="btn btn-primary" disabled={!!runner.busy || rec.state !== 'idle'} onClick={takes.length === 1 ? () => saveOne(takes[0]) : saveAll}><Icon d={icons.download} />{takes.length === 1 ? `Save .${out.fmt}` : `Save all ${takes.length}`}</button> : undefined}
      panelTitle="Options"
      panel={
        <>
          {mics.length > 0 && <SelectField label="Microphone" value={device || mics[0]?.id || ''} onChange={(id) => { setDevice(id); if (stream) void openMic(id); }} options={mics.map((m) => ({ value: m.id, label: m.label }))} />}
          <Check label="Reduce background noise" checked={clean.noise} disabled={rec.state !== 'idle'} onChange={(noise) => { const c = { ...clean, noise }; setClean(c); if (stream) void openMic(device, c); }} />
          <Check label="Remove echo" checked={clean.echo} disabled={rec.state !== 'idle'} onChange={(echo) => { const c = { ...clean, echo }; setClean(c); if (stream) void openMic(device, c); }} />
          <Check label="Even out volume" hint="Off for music, to keep it natural" checked={clean.gain} disabled={rec.state !== 'idle'} onChange={(gain) => { const c = { ...clean, gain }; setClean(c); if (stream) void openMic(device, c); }} />
          <AudioOutputField value={out} onChange={setOut} />
        </>
      }
      runner={runner}
    >
      <section aria-label="Record" className="card flex flex-col items-center gap-4 p-6">
        {!stream ? (
          <>
            <p className="m-0 text-center text-sm text-ink2">Your voice is recorded on this device and never uploaded.</p>
            <button type="button" className="btn btn-primary" onClick={() => openMic()}><Icon d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />Turn on microphone</button>
            {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
          </>
        ) : (
          <>
            <RecTimer state={rec.state} elapsed={rec.elapsed} />
            <div className="w-full max-w-md"><LevelMeter stream={stream} label="Microphone level" /></div>
            <div className="flex flex-wrap justify-center gap-2">
              {rec.state === 'idle' ? (
                <button type="button" className="btn btn-primary" onClick={record}><span className="h-3 w-3 rounded-full bg-danger" aria-hidden="true" />Record</button>
              ) : (
                <>
                  {rec.state === 'recording' ? <button type="button" className="btn btn-ghost" onClick={rec.pause}>Pause</button> : <button type="button" className="btn btn-ghost" onClick={rec.resume}>Resume</button>}
                  <button type="button" className="btn btn-primary" onClick={stop}><span className="h-3 w-3 rounded-sm bg-on-accent" aria-hidden="true" />Stop</button>
                </>
              )}
            </div>
          </>
        )}
      </section>
      {takes.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Recordings">
          {takes.map((t) => (
            <li key={t.id} className="card flex flex-col gap-2 p-3" data-take>
              <div className="flex items-center gap-2">
                <input aria-label="Recording name" className="field h-8 min-w-0 flex-1 text-[13px] font-medium" value={t.name} onChange={(e) => setTakes((all) => all.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)))} />
                <span className="text-xs tabular-nums text-muted">{t.buf ? formatTime(t.buf.duration, true) : '…'}</span>
                <PlayButton player={player} id={`t${t.id}`} buf={t.buf} />
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Save ${t.name}`} disabled={!t.buf} onClick={() => saveOne(t)}><Icon d={icons.download} size={15} /></button>
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Delete ${t.name}`} onClick={() => setTakes((all) => all.filter((x) => x.id !== t.id))}><Icon d={icons.trash} size={14} /></button>
              </div>
              {t.buf && <Waveform buffer={t.buf} height={56} label={`Waveform of ${t.name}`} playhead={player.playing === `t${t.id}` ? player.time : null} />}
            </li>
          ))}
        </ul>
      )}
    </ToolLayout>
  );
}
