import { useEffect, useState } from 'react';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { baseName, formatBytes, safeFileName } from '../../lib/format.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { layoutPdf, type Block } from './layout.ts';
import { defaultSetup, layoutOpts, readText, SetupFields, type Setup } from './shared.tsx';

interface TextFile {
  id: number;
  name: string;
  size: number;
  text: string;
}

const isText = (f: File) => f.type.startsWith('text/') || /\.(txt|text|log|csv|tsv|md|json|xml|ya?ml|ini|cfg|conf|srt|vtt|js|ts|py|java|c|cpp|h|cs|go|rs|rb|php|sh|sql|css|html?)$/i.test(f.name);
let nextId = 0;

export default function TextToPdf() {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<TextFile[]>([]);
  const [s, setS] = useState<Setup & { font: 'sans' | 'mono'; lineNumbers: boolean; each: boolean }>({ ...defaultSetup, font: 'sans', lineNumbers: false, each: false });
  const [notice, setNotice] = useState('');
  const set = (p: Partial<typeof s>) => setS((prev) => ({ ...prev, ...p }));
  const runner = useRunner();
  useResetOn(runner, [text, files, s]);

  async function addFiles(list: File[]) {
    const good = list.filter(isText);
    setNotice(list.length > good.length ? `Skipped ${list.length - good.length} file${list.length - good.length > 1 ? 's' : ''} that ${list.length - good.length > 1 ? 'are' : 'is'} not plain text.` : '');
    if (!good.length) return;
    const read = await Promise.all(good.map(async (f) => ({ id: (nextId += 1), name: f.name, size: f.size, text: await readText(f) })));
    if (read.length === 1 && !files.length) {
      setText(read[0].text);
      if (!s.name) set({ name: baseName(read[0].name) });
    } else setFiles((prev) => [...prev, ...read]);
  }

  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) addFiles(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const intake = useFileIntake(addFiles, false);
  const fallback = files.length ? baseName(files[0].name) : 'text';

  const create = () => {
    const sources = files.length ? files : [{ id: 0, name: `${safeFileName(s.name, 'text')}.txt`, size: 0, text }];
    if (!sources.some((f) => f.text.trim())) {
      runner.setError('Type or paste some text first, or open a text file.');
      return;
    }
    const blockOf = (f: TextFile): Block => ({ t: 'pre', text: f.text, mono: s.font === 'mono', lineNumbers: s.lineNumbers });
    const opts = layoutOpts(s, { font: s.font, lineHeight: s.font === 'mono' ? 1.3 : 1.4 });
    runner.run(
      async (progress) => {
        if (files.length && s.each) {
          const out = [];
          for (const [k, f] of files.entries()) {
            progress(`Making PDF ${k + 1} of ${files.length}…`);
            out.push({ name: `${baseName(f.name)}.pdf`, blob: await layoutPdf([blockOf(f)], { ...opts, title: baseName(f.name) }) });
          }
          return out;
        }
        const blocks: Block[] = [];
        sources.forEach((f, k) => {
          if (k) blocks.push({ t: 'break' });
          blocks.push(blockOf(f));
        });
        const name = safeFileName(s.name, fallback);
        return { name: `${name}.pdf`, blob: await layoutPdf(blocks, { ...opts, title: name }, progress) };
      },
      { zipName: `${fallback}.zip` },
    );
  };

  return (
    <ToolLayout
      onFiles={addFiles}
      overlayText="Drop text files"
      mainLabel="Text"
      actions={
        <>
          <AddButton label="Open text file" onClick={intake.open} />
          <PrimaryButton label="Create PDF" busy={!!runner.busy} onClick={create} />
        </>
      }
      panelTitle="Page setup"
      panel={
        <>
          <Segmented label="Font" name="font" value={s.font} onChange={(font) => set({ font })} options={[{ value: 'sans', label: 'Sans' }, { value: 'mono', label: 'Monospace' }]} />
          <SetupFields s={s} set={set} namePlaceholder={fallback} />
          <Check label="Line numbers" checked={s.lineNumbers} onChange={(lineNumbers) => set({ lineNumbers })} />
          {files.length > 1 && <Segmented label="Save as" name="each" value={s.each ? 'each' : 'one'} onChange={(v) => set({ each: v === 'each' })} options={[{ value: 'one', label: 'One PDF' }, { value: 'each', label: 'A PDF per file' }]} />}
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept=".txt,.text,.log,.csv,.md,text/*" />
      {notice && <p role="status" className="m-0 text-sm text-ink2">{notice}</p>}
      {files.length ? (
        <>
          <div className="flex items-center gap-3">
            <p className="m-0 mr-auto text-sm text-ink2"><strong className="text-ink">{files.length} text file{files.length > 1 ? 's' : ''}</strong> · each starts on a new page</p>
            <button type="button" className="btn btn-ghost" onClick={() => setFiles([])}>Remove all</button>
          </div>
          <ol className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
            {files.map((f, i) => (
              <li key={f.id} className="flex items-center gap-2.5 px-3 py-2">
                <span className="w-5 text-center text-sm tabular-nums text-muted">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span data-name className="truncate text-sm font-medium">{f.name}</span>
                  <span className="truncate text-xs text-muted">{formatBytes(f.size)} · {f.text.split('\n').length} lines · {f.text.slice(0, 80)}</span>
                </span>
                <button type="button" className="icon-quiet" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => setFiles((p) => { const n = [...p]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}><Icon d={icons.up} /></button>
                <button type="button" className="icon-quiet" aria-label={`Remove ${f.name}`} onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))}><Icon d={icons.trash} /></button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <textarea
          aria-label="Text"
          className={`field min-h-[460px] flex-1 resize-none p-4 leading-relaxed ${s.font === 'mono' ? 'font-mono text-[13px]' : 'text-[15px]'}`}
          placeholder="Type or paste text here, or drop .txt files…"
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
        />
      )}
    </ToolLayout>
  );
}
