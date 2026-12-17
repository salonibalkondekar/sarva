import { useCallback, useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check, ColorField, Slider, TextField } from '../../ui/fields.tsx';
import { drawIcon, faviconHtml, faviconSet, type IconOpts, type Shape } from './icons.ts';
import { checker, IconCanvas } from './IconView.tsx';

type Src = CanvasImageSource & { width: number; height: number };

interface Props {
  art: Src;
  opts: IconOpts;
  setOpts: (o: IconOpts) => void;
  /** Tool-specific controls, shown first in the panel. */
  extra?: ReactNode;
  header?: ReactNode;
  onFiles?: (f: File[]) => void;
  zipName: string;
  showFit?: boolean;
}

export default function FaviconWorkspace({ art, opts, setOpts, extra, header, onFiles, zipName, showFit }: Props) {
  const runner = useRunner();
  const [site, setSite] = useState({ name: 'My site', short: '', theme: '#0f766e', background: '#ffffff' });
  const [copied, setCopied] = useState(false);
  useResetOn(runner, [art, opts, site]);
  const draw = useCallback((px: number) => drawIcon(art, opts, px), [art, opts]);
  const html = faviconHtml(site);

  const save = () =>
    runner.run((progress) => faviconSet(draw, site, opts.bg, progress), { zipName, title: (f) => `Favicon set saved · ${f.length} files in a ZIP` });

  const tab = (dark: boolean) => (
    <div className={`flex items-end gap-0 rounded-t-lg px-2 pt-2 ${dark ? 'bg-[#1f2023]' : 'bg-[#dfe3e8]'}`}>
      <div className={`flex h-8 w-52 items-center gap-2 rounded-t-lg px-3 ${dark ? 'bg-[#35373c] text-[#e5e7eb]' : 'bg-white text-[#1f2937]'}`}>
        <IconCanvas draw={draw} css={16} label={`Favicon in a ${dark ? 'dark' : 'light'} tab`} />
        <span className="truncate text-xs">{site.name || 'My site'}</span>
      </div>
    </div>
  );

  return (
    <ToolLayout
      onFiles={onFiles}
      overlayText="Drop to use this image instead"
      mainLabel="Preview"
      actions={<PrimaryButton label="Download favicon set" busy={!!runner.busy} onClick={save} />}
      panelTitle="Icon"
      panel={
        <>
          {extra}
          {showFit && <Segmented label="Picture" name="fit" value={opts.fit} onChange={(fit) => setOpts({ ...opts, fit })} options={[{ value: 'fit', label: 'Show all' }, { value: 'fill', label: 'Fill square' }]} />}
          <Segmented<Shape> label="Shape" name="shape" value={opts.shape} onChange={(shape) => setOpts({ ...opts, shape })} options={[{ value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded' }, { value: 'circle', label: 'Circle' }]} />
          <Slider label="Padding" value={opts.padding} min={0} max={30} format={(v) => `${v}%`} onChange={(padding) => setOpts({ ...opts, padding })} />
          <Check label="Transparent background" checked={opts.bg === null} onChange={(on) => setOpts({ ...opts, bg: on ? null : '#0f766e' })} />
          {opts.bg !== null && <ColorField label="Background" value={opts.bg} onChange={(bg) => setOpts({ ...opts, bg })} />}
          <TextField label="Site name" value={site.name} onChange={(name) => setSite((s) => ({ ...s, name }))} />
          <ColorField label="Theme colour" value={site.theme} onChange={(theme) => setSite((s) => ({ ...s, theme }))} />
        </>
      }
      runner={runner}
    >
      {header}
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className={`flex h-[232px] w-[232px] items-center justify-center rounded-xl border border-line ${checker}`}>
          <IconCanvas draw={draw} css={192} label="Icon preview" />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="card flex flex-wrap items-end gap-5 p-4">
            {[16, 32, 48, 64, 180].map((s) => (
              <div key={s} className="flex flex-col items-center gap-1.5">
                <div className={`flex items-center justify-center rounded ${checker}`} style={{ width: Math.max(s, 24), height: Math.max(s, 24) }}>
                  <IconCanvas draw={draw} css={s} size={s} label={`${s} pixels`} className="[image-rendering:pixelated]" />
                </div>
                <span className="text-[11px] tabular-nums text-muted">{s}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2 overflow-hidden">
            {tab(false)}
            {tab(true)}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink2">HTML for your page's &lt;head&gt;</span>
          <button
            type="button"
            className="border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline"
            onClick={async () => {
              if (!(await copyText(html))) return;
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre data-snippet className="card m-0 overflow-x-auto p-3 font-mono text-xs leading-relaxed text-ink2">{html}</pre>
      </div>
    </ToolLayout>
  );
}
