import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, SelectField } from '../../ui/fields.tsx';
import { permissionText, stopStream, useCountdown, useDevices } from '../../ui/media/recorder.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { zipFiles } from '../../lib/zip.ts';

type Fmt = 'png' | 'jpg';
interface Shot { id: number; name: string; blob: Blob; url: string }
interface S { camera: string; mirror: boolean; countdown: number; burst: number; fmt: Fmt; grid: boolean; quality: 720 | 1080 }

let nextId = 0;

export default function WebcamPhoto() {
  const [s, setS] = useState<S>({ camera: '', mirror: true, countdown: 0, burst: 1, fmt: 'jpg', grid: false, quality: 1080 });
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const cams = useDevices('videoinput', !!stream);
  const count = useCountdown();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));

  useEffect(() => () => stopStream(stream), [stream]);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  useEffect(() => () => shots.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (o = s) => {
    setError('');
    stopStream(stream);
    try {
      setStream(await navigator.mediaDevices.getUserMedia({
        video: { deviceId: o.camera ? { exact: o.camera } : undefined, width: { ideal: o.quality === 1080 ? 1920 : 1280 }, height: { ideal: o.quality } },
        audio: false,
      }));
    } catch (e) {
      setError(permissionText(e, 'camera'));
    }
  };

  /** One frame from the live picture; mirrored only if the preview is, so the photo matches what was seen. */
  const grab = async (): Promise<Blob> => {
    const v = video.current!;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const g = c.getContext('2d')!;
    if (s.mirror) {
      g.translate(c.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(v, 0, 0);
    return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('Could not take the photo'))), s.fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92));
  };

  const take = async () => {
    setBusy(true);
    await count.run(s.countdown);
    const made: Shot[] = [];
    for (let i = 0; i < s.burst; i++) {
      if (i) await new Promise((r) => setTimeout(r, 400));
      const blob = await grab();
      setFlash(true);
      setTimeout(() => setFlash(false), 120);
      const id = (nextId += 1);
      made.push({ id, name: `Photo ${id}.${s.fmt}`, blob, url: URL.createObjectURL(blob) });
    }
    setShots((all) => [...made.reverse(), ...all]);
    setBusy(false);
  };

  const saveAll = async () =>
    shots.length === 1
      ? downloadBlob(shots[0].blob, shots[0].name)
      : downloadBlob(await zipFiles(shots.map((x) => ({ name: x.name, blob: x.blob }))), 'photos.zip');

  return (
    <ToolLayout
      mainLabel="Camera"
      actions={shots.length ? <button type="button" className="btn btn-primary" onClick={saveAll}><Icon d={icons.download} />{shots.length === 1 ? `Save .${s.fmt}` : `Save all ${shots.length}`}</button> : undefined}
      panelTitle="Options"
      panel={
        <>
          {cams.length > 0 && <SelectField label="Camera" value={s.camera || cams[0].id} onChange={(camera) => { const o = { ...s, camera }; setS(o); void open(o); }} options={cams.map((c) => ({ value: c.id, label: c.label }))} />}
          <Segmented label="Quality" name="quality" value={s.quality} onChange={(quality) => { const o = { ...s, quality }; setS(o); if (stream) void open(o); }} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }]} />
          <Segmented label="Format" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }]} />
          <Segmented label="Count down" name="countdown" value={s.countdown} onChange={(countdown) => set({ countdown })} options={[{ value: 0, label: 'None' }, { value: 3, label: '3 s' }, { value: 5, label: '5 s' }, { value: 10, label: '10 s' }]} />
          <Segmented label="Photos per click" name="burst" value={s.burst} onChange={(burst) => set({ burst })} options={[{ value: 1, label: '1' }, { value: 3, label: '3' }, { value: 5, label: '5' }]} />
          <Check label="Mirror" hint="Like a mirror; photos match the preview" checked={s.mirror} onChange={(mirror) => set({ mirror })} />
          <Check label="Show grid" hint="Rule-of-thirds lines, not saved" checked={s.grid} onChange={(grid) => set({ grid })} />
        </>
      }
    >
      <section aria-label="Camera" className="card flex flex-col gap-3 p-3">
        <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl bg-black">
          {stream ? (
            <video ref={video} autoPlay muted playsInline aria-label="Live preview" className="max-h-[55vh] w-full object-contain" style={s.mirror ? { transform: 'scaleX(-1)' } : undefined} />
          ) : (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <p className="m-0 text-sm text-white/80">The camera is only used on this page. Nothing is uploaded.</p>
              <button type="button" className="btn btn-primary" onClick={() => open()}>Turn on camera</button>
            </div>
          )}
          {stream && s.grid && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
              {Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/30" />)}
            </div>
          )}
          {count.n > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-7xl font-bold text-white" aria-live="assertive">{count.n}</span>}
          {flash && <span className="absolute inset-0 bg-white/70" aria-hidden="true" />}
        </div>
        {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
        <div className="flex justify-center">
          <button type="button" className="btn btn-primary" disabled={!stream || busy} onClick={take}><Icon d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z" />{s.burst > 1 ? `Take ${s.burst} photos` : 'Take photo'}</button>
        </div>
      </section>
      {shots.length > 0 && (
        <ul className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }} aria-label="Photos">
          {shots.map((x) => (
            <li key={x.id} className="card flex flex-col gap-1.5 p-2" data-shot>
              <img src={x.url} alt={x.name} className="aspect-video w-full rounded-lg bg-black object-contain" />
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{x.name}</span>
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Save ${x.name}`} onClick={() => downloadBlob(x.blob, x.name)}><Icon d={icons.download} size={15} /></button>
                <button type="button" className="icon-quiet h-8 w-8" aria-label={`Delete ${x.name}`} onClick={() => { URL.revokeObjectURL(x.url); setShots((all) => all.filter((y) => y.id !== x.id)); }}><Icon d={icons.trash} size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ToolLayout>
  );
}
