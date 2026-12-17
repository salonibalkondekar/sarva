import DiffTool from '../../ui/text/DiffTool.tsx';
import MdFrame from '../../ui/text/MdFrame.tsx';
import { renderMarkdown } from '../../lib/text/markdown.ts';

export default function MarkdownDiff() {
  return <DiffTool markdown labelA="Original" labelB="Changed" renderPreview={(md) => (md.trim() ? <MdFrame html={renderMarkdown(md)} className="min-h-[360px]" /> : <p className="m-0 p-4 text-sm text-muted">Nothing yet.</p>)} />;
}
