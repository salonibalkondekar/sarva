import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner } from '../../ui/run.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { toolHref } from '../../lib/paths.ts';
import { putHandoff } from '../../lib/handoff.ts';
import { cameraName, hiddenPreview, privacyRisks, readMeta, show, type Groups } from './meta.ts';

function pick(g: Groups, ...keys: string[]): unknown {
  for (const grp of Object.values(g)) for (const k of keys) if (grp[k] !== undefined) return grp[k];
  return undefined;
}

const TONE = { danger: 'bg-danger-soft text-danger', warn: 'bg-warn-soft text-warn', info: 'bg-surface2 text-ink2' };
const LEVEL = { danger: 'Location', warn: 'Identity', info: 'Detail' };

export default function ImageMetadata({ slug }: { slug?: string }) {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  const runner = useRunner();
  const [groups, setGroups] = useState<Groups | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const remover = slug === 'exif-viewer' ? 'exif-remover' : 'remove-image-metadata';

  useEffect(() => {
    setGroups(null);
    setPreview(null);
    if (!item || item.state !== 'ready') return;
    let live = true;
    let url: string | null = null;
    readMeta(item.file).then((g) => live && setGroups(g));
    hiddenPreview(item.file).then((u) => {
      url = u;
      if (live) setPreview(u);
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item]);
  const removeThem = async () => {
    if (!item) return;
    const to = toolHref(remover);
    await putHandoff([item.file], new URL(to, location.href).pathname);
    location.href = to;
  };

  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop an image to see its hidden details" hint="Camera, lens, settings, dates, location and more." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }

  const g = groups ?? {};
  const lat = pick(g, 'latitude') as number | undefined;
  const lon = pick(g, 'longitude') as number | undefined;
  const camera = cameraName(pick(g, 'Make'), pick(g, 'Model'));
  const lens = pick(g, 'LensModel', 'Lens');
  const exposure = pick(g, 'ExposureTime') as number | undefined;
  const settings = [
    pick(g, 'FNumber') ? `ƒ/${show(pick(g, 'FNumber'))}` : '',
    exposure ? (exposure < 1 ? `1/${Math.round(1 / exposure)} s` : `${exposure} s`) : '',
    pick(g, 'ISO') ? `ISO ${show(pick(g, 'ISO'))}` : '',
    pick(g, 'FocalLength') ? `${show(pick(g, 'FocalLength'))} mm` : '',
  ].filter(Boolean).join(' · ');
  const taken = pick(g, 'DateTimeOriginal', 'CreateDate', 'DateCreated');
  const json = JSON.stringify(groups ?? {}, (_k, v) => (v instanceof Date ? v.toISOString() : v), 2);
  const q = filter.trim().toLowerCase();
  const count = Object.values(g).reduce((n, x) => n + Object.keys(x).length, 0);
  const risks = groups ? privacyRisks(g, !!preview) : [];

  const summary: [string, string][] = [
    ['Camera', camera],
    ['Lens', lens ? show(lens) : ''],
    ['Settings', settings],
    ['Taken', taken ? show(taken) : ''],
    ['Location', lat !== undefined && lon !== undefined ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : ''],
    ['Software', show(pick(g, 'Software', 'CreatorTool') ?? '')],
  ].filter(([, v]) => v && v !== 'undefined') as [string, string][];

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to check this image instead"
      mainLabel="Details"
      actions={
        <PrimaryButton
          label={copied ? 'Copied' : 'Copy as JSON'}
          icon="M8 4h10v14H8zM5 8v12h10"
          disabled={!groups}
          onClick={async () => {
            if (!(await copyText(json))) return;
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        />
      }
      panelTitle="Summary"
      panel={
        <>
          {item.thumb && <img src={item.thumb} alt="" className="max-h-40 self-start rounded-lg" />}
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-muted">Format</dt><dd className="m-0">{IN_LABEL[item.format]}</dd>
            <dt className="text-muted">Size</dt><dd className="m-0">{item.width}×{item.height} px · {formatBytes(item.file.size)}</dd>
            {summary.map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="m-0 break-words" data-summary={k}>{v}</dd></div>
            ))}
          </dl>
          {lat !== undefined && lon !== undefined && (
            <>
              <p className="m-0 rounded-lg bg-danger-soft p-2.5 text-[13px] text-danger">This photo shows where it was taken. Anyone you send it to can see this.</p>
              <a className="text-[13px] font-medium text-accent-strong" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`} target="_blank" rel="noopener noreferrer">Open in OpenStreetMap (leaves Sarva) ↗</a>
            </>
          )}
          {count > 0 && <button type="button" className="self-start border-0 bg-transparent p-0 text-[13px] font-medium text-accent-strong underline-offset-2 hover:underline" onClick={removeThem}>Remove these details →</button>}
          <button type="button" className="btn btn-ghost" disabled={!groups} onClick={() => runner.run(async () => ({ name: `${baseName(item.file.name)} (metadata).json`, blob: new Blob([json], { type: 'application/json' }) }), { title: () => 'Saved' })}>Save as .json</button>
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{item.file.name}</strong>
          {groups ? `${count} detail${count === 1 ? '' : 's'} found` : 'Reading…'}
        </p>
        <input className="field w-48" type="search" placeholder="Filter" aria-label="Filter details" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button type="button" className="btn btn-ghost" onClick={imgs.clear}>Change image</button>
      </div>
      {groups && (
        <section className="card overflow-hidden" data-privacy>
          <div className="flex items-center gap-3 border-b border-line px-3 py-2">
            <h2 className="m-0 text-[13px] font-semibold">What this photo gives away</h2>
            {risks.length > 0 && (
              <button type="button" className="btn btn-primary ml-auto h-8 px-3 text-xs" onClick={removeThem}>
                Remove them
              </button>
            )}
          </div>
          {risks.length ? (
            <div className="flex gap-3 p-3">
              <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-1.5 p-0">
                {risks.map((r) => (
                  <li key={r.what} className="flex items-start gap-2.5 text-[13px]" data-risk={r.level}>
                    <span className={`mt-px flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[r.level]}`}>{LEVEL[r.level]}</span>
                    <span className="min-w-0"><span className="font-semibold">{r.what}</span> <span className="text-ink2">· {r.detail}</span></span>
                  </li>
                ))}
              </ul>
              {preview && (
                <figure className="m-0 flex flex-none flex-col items-center gap-1">
                  <img src={preview} alt="The hidden preview stored inside the file" className="max-h-24 max-w-32 rounded border border-line" data-preview />
                  <figcaption className="text-[11px] text-muted">Hidden preview</figcaption>
                </figure>
              )}
            </div>
          ) : (
            <p className="m-0 p-3 text-[13px] text-accent-strong" data-clean>Nothing personal found: no location, names, serial numbers or hidden preview.</p>
          )}
        </section>
      )}
      {groups && count === 0 && <p className="card m-0 p-4 text-sm text-ink2" data-empty>No hidden details in this file. It has no EXIF, GPS, XMP or IPTC data.</p>}
      {Object.entries(g).map(([name, rows]) => {
        const list = Object.entries(rows).filter(([k, v]) => !q || k.toLowerCase().includes(q) || show(v).toLowerCase().includes(q));
        if (!list.length) return null;
        return (
          <section key={name} className="card overflow-hidden" data-group={name}>
            <h2 className="m-0 border-b border-line bg-surface2 px-3 py-2 text-[13px] font-semibold">{name} <span className="font-normal text-muted">· {list.length}</span></h2>
            <table className="w-full border-collapse text-[13px]">
              <tbody>
                {list.map(([k, v]) => (
                  <tr key={k} className="border-b border-line last:border-0">
                    <th scope="row" className="w-2/5 px-3 py-1.5 text-left align-top font-medium text-ink2">{k}</th>
                    <td className="break-all px-3 py-1.5 align-top">{show(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </ToolLayout>
  );
}
