import { useEffect, useMemo, useState } from 'react';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { baseName, safeFileName } from '../../lib/format.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { layoutPdf } from './layout.ts';
import { htmlToBlocks } from './html.ts';
import { defaultSetup, layoutOpts, PreviewPages, readText, SafePreview, SetupFields, usePdfPreview, type Setup } from './shared.tsx';

interface Props {
  /** What the editor holds. */
  kind: 'markdown' | 'html';
  /** Turns the editor's text into HTML. */
  toHtml: (src: string) => string;
  accept: string;
  isFile: (f: File) => boolean;
  placeholder: string;
}

/** Editor on the left, preview on the right: Markdown to PDF and HTML to PDF. */
export default function MarkupTool({ kind, toHtml, accept, isFile, placeholder }: Props) {
  const [src, setSrc] = useState('');
  const [view, setView] = useState<'preview' | 'pages'>('preview');
  const [s, setS] = useState<Setup>({ ...defaultSetup });
  const [notice, setNotice] = useState('');
  const [fileBase, setFileBase] = useState('');
  const set = (p: Partial<Setup>) => setS((prev) => ({ ...prev, ...p }));
  const runner = useRunner();
  useResetOn(runner, [src, s]);
  const label = kind === 'markdown' ? 'Markdown' : 'HTML';

  async function addFiles(list: File[]) {
    const f = list.find(isFile);
    setNotice(f ? '' : `That is not a${kind === 'html' ? 'n HTML' : ' Markdown'} file.`);
    if (!f) return;
    setSrc(await readText(f));
    setFileBase(baseName(f.name));
  }
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) addFiles(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const html = useMemo(() => toHtml(src), [src, toHtml]);
  const fallback = fileBase || (kind === 'markdown' ? 'document' : 'page');

  const build = async (progress?: (m: string) => void) => {
    const conv = await htmlToBlocks(html);
    const name = safeFileName(s.name, fileBase || conv.title || fallback);
    const blob = await layoutPdf(conv.blocks.length ? conv.blocks : [{ t: 'p', runs: [{ text: '' }] }], { ...layoutOpts(s), title: name }, progress);
    return { blob, name, skipped: conv.skippedImages };
  };
  const preview = usePdfPreview(view === 'pages' && src.trim() ? async () => (await build()).blob : null, [view, html, s]);

  const create = () => {
    if (!src.trim()) {
      runner.setError(`Type or paste some ${label} first, or open a file.`);
      return;
    }
    let skipped = 0;
    runner.run(
      async (progress) => {
        const r = await build(progress);
        skipped = r.skipped;
        return { name: `${r.name}.pdf`, blob: r.blob };
      },
      { note: () => (skipped ? `${skipped} picture${skipped > 1 ? 's' : ''} from the web left out. Sarva does not fetch anything from the internet.` : undefined) },
    );
  };

  const intake = useFileIntake(addFiles, false);
  return (
    <ToolLayout
      onFiles={addFiles}
      overlayText={`Drop a ${label} file`}
      mainLabel={label}
      actions={
        <>
          <AddButton label={`Open ${kind === 'markdown' ? '.md' : '.html'} file`} onClick={intake.open} />
          <PrimaryButton label="Create PDF" busy={!!runner.busy} onClick={create} />
        </>
      }
      panelTitle="Page setup"
      panel={<SetupFields s={s} set={set} namePlaceholder={fallback} fontSizes={[10, 11, 12, 13, 14]} />}
      runner={runner}
    >
      <FileInput intake={intake} accept={accept} multiple={false} />
      {notice && <p role="alert" className="m-0 text-sm font-medium text-danger">{notice}</p>}
      <div className="grid flex-1 gap-3 xl:grid-cols-2">
        <textarea
          aria-label={label}
          className="field min-h-[460px] resize-none p-4 font-mono text-[13px] leading-relaxed"
          placeholder={placeholder}
          value={src}
          spellCheck={kind === 'markdown'}
          onChange={(e) => setSrc(e.target.value)}
        />
        <div className="flex min-h-[460px] min-w-0 flex-col gap-2">
          <div className="w-56">
            <Segmented label="Show" name="view" value={view} onChange={setView} options={[{ value: 'preview', label: 'Preview' }, { value: 'pages', label: 'PDF pages' }]} />
          </div>
          {view === 'preview' ? (
            src.trim() ? <SafePreview html={html} title="Preview" className="flex-1" /> : <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line text-sm text-muted">The preview appears here as you type.</div>
          ) : src.trim() ? (
            <PreviewPages {...preview} />
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line text-sm text-muted">The pages appear here as you type.</div>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
