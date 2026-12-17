import { useEffect, useMemo, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, Slider } from '../../ui/fields.tsx';
import { Pane } from '../../ui/text/kit.tsx';
import { ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { colorize, guessLang, LANGS, THEMES, type Colored } from '../../lib/dev/highlight.ts';
import { BACKGROUNDS, drawCode, parseLines } from '../../lib/dev/codeimage.ts';
import { CodeEditor } from './common.tsx';

interface S {
  code: string;
  lang: string;
  theme: string;
  background: string;
  padding: '0' | '32' | '64' | '96';
  window: 'mac' | 'win' | 'none';
  title: string;
  lineNumbers: boolean;
  marked: string;
  fontSize: number;
  scale: '1' | '2' | '3';
}

const START: S = {
  code: "function greet(name: string): string {\n  const hour = new Date().getHours();\n  const part = hour < 12 ? 'morning' : 'afternoon';\n  return `Good ${part}, ${name}!`;\n}\n\nconsole.log(greet('Asha'));\n",
  lang: 'auto',
  theme: 'github-dark',
  background: 'lagoon',
  padding: '64',
  window: 'mac',
  title: 'greet.ts',
  lineNumbers: false,
  marked: '',
  fontSize: 15,
  scale: '2',
};

const fieldCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink outline-none focus:border-accent-strong';

export default function CodeToImage() {
  const [s, set, reset] = useSaved<S>('dev-code-image', START);
  const [colored, setColored] = useState<Colored | null>(null);
  const [pickLang, setPickLang] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const code = s.code.replace(/\t/g, '    ').replace(/\s+$/, '');
  const lang = s.lang === 'auto' ? guessLang(code) : s.lang;
  const langName = LANGS.find((l) => l.id === lang)?.name ?? lang;

  useEffect(() => {
    let live = true;
    colorize(code, lang, s.theme).then((c) => live && setColored(c));
    return () => {
      live = false;
    };
  }, [code, lang, s.theme]);

  const opts = useMemo(() => ({ fontSize: s.fontSize, padding: Number(s.padding), background: s.background, window: s.window, title: s.title, lineNumbers: s.lineNumbers, marked: parseLines(s.marked, code.split('\n').length), scale: Number(s.scale) }), [s, code]);
  useEffect(() => {
    if (colored && canvas.current) setSize(drawCode(canvas.current, colored, opts));
  }, [colored, opts]);

  const blob = () => new Promise<Blob>((ok, no) => canvas.current!.toBlob((b) => (b ? ok(b) : no(new Error('Could not make the image.'))), 'image/png'));
  const name = (s.title.trim() || 'code').replace(/[^\w.-]+/g, '-').replace(/\.\w+$/, '') + '.png';
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard refused; the download still works */
    }
  };

  return (
    <ToolLayout
      mainLabel="Code image"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={copy} disabled={!colored}>
            <Icon d={copied ? icons.check : 'M8 8h12v12H8zM4 16V4h12'} />
            {copied ? 'Copied' : 'Copy image'}
          </button>
          <button type="button" className="btn btn-primary" disabled={!colored} onClick={async () => downloadBlob(await blob(), name)}>
            <Icon d={icons.download} />
            Save PNG
          </button>
        </>
      }
      panelTitle="Look"
      panel={
        <>
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Theme</legend>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Theme">
              {THEMES.map((t) => (
                <button key={t.id} type="button" aria-pressed={s.theme === t.id} className={`h-8 truncate rounded-lg border px-2 text-[12.5px] font-medium ${s.theme === t.id ? 'border-accent-strong ring-2 ring-accent' : 'border-line-strong'} ${t.dark ? 'bg-[#1d2128] text-[#e6e6e6]' : 'bg-[#fafafa] text-[#333]'}`} onClick={() => set({ theme: t.id })}>
                  {t.name}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Background</legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Background">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={b.name}
                  aria-label={b.name}
                  aria-pressed={s.background === b.id}
                  className={`h-8 w-8 rounded-full border border-line-strong ${s.background === b.id ? 'ring-2 ring-accent-strong ring-offset-2 ring-offset-surface' : ''}`}
                  style={{ background: b.stops.length ? `linear-gradient(135deg, ${b.stops.join(', ')})` : 'repeating-conic-gradient(#d6d6d6 0 25%, #fff 0 50%) 0 0 / 10px 10px' }}
                  onClick={() => set({ background: b.id })}
                />
              ))}
            </div>
          </fieldset>
          <Segmented label="Space around" name="ci-pad" value={s.padding} onChange={(padding) => set({ padding })} options={[{ value: '0', label: 'None' }, { value: '32', label: 'S' }, { value: '64', label: 'M' }, { value: '96', label: 'L' }]} />
          <Segmented label="Window" name="ci-win" value={s.window} onChange={(w) => set({ window: w })} options={[{ value: 'mac', label: 'macOS' }, { value: 'win', label: 'Windows' }, { value: 'none', label: 'None' }]} />
          {s.window !== 'none' && (
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Title
              <input className={fieldCls} value={s.title} placeholder="file name" spellCheck={false} onChange={(e) => set({ title: e.target.value })} />
            </label>
          )}
          <Slider label="Text size" value={s.fontSize} onChange={(fontSize) => set({ fontSize })} min={11} max={26} format={(v) => `${v} px`} />
          <Check label="Line numbers" checked={s.lineNumbers} onChange={(lineNumbers) => set({ lineNumbers })} />
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Mark lines
            <input className={`${fieldCls} font-mono`} value={s.marked} placeholder="2-4, 7" spellCheck={false} onChange={(e) => set({ marked: e.target.value })} />
          </label>
          <Segmented label="Sharpness" name="ci-scale" value={s.scale} onChange={(scale) => set({ scale })} options={[{ value: '1', label: '1×' }, { value: '2', label: '2×' }, { value: '3', label: '3×' }]} />
        </>
      }
    >
      <Pane
        title="Code"
        info={`${code.split('\n').length} lines`}
        right={
          <button type="button" aria-expanded={pickLang} className="rounded-md px-2 py-0.5 text-[12.5px] text-ink2 hover:bg-surface2 hover:text-ink" onClick={() => setPickLang(!pickLang)} data-lang={lang}>
            {langName}
            {s.lang === 'auto' ? ' (guessed)' : ''} ▾
          </button>
        }
        className="max-h-[300px] min-h-[170px]"
      >
        {pickLang && (
          <div className="flex flex-wrap gap-1 border-b border-line bg-surface2 p-2" role="group" aria-label="Language">
            {[{ id: 'auto', name: 'Guess' }, ...LANGS].map((l) => (
              <button key={l.id} type="button" aria-pressed={s.lang === l.id} className={`h-7 rounded-full border px-2.5 text-[12.5px] whitespace-nowrap ${s.lang === l.id ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => (set({ lang: l.id }), setPickLang(false))}>
                {l.name}
              </button>
            ))}
          </div>
        )}
        <CodeEditor value={s.code} label="Code" onChange={(c) => set({ code: c })} />
      </Pane>
      <div className="card flex min-h-[240px] flex-1 flex-col items-center justify-center gap-2 overflow-auto p-4" style={{ background: 'repeating-conic-gradient(var(--surface2, #eee) 0 25%, transparent 0 50%) 0 0 / 16px 16px' }}>
        <canvas ref={canvas} className="h-auto max-w-full" style={{ width: size.width ? `${size.width}px` : undefined }} data-image aria-label="Image preview" role="img" />
        {size.width > 0 && (
          <span className="text-xs text-muted" data-size>
            {Math.round(size.width * Number(s.scale))} × {Math.round(size.height * Number(s.scale))} px
          </span>
        )}
      </div>
    </ToolLayout>
  );
}
