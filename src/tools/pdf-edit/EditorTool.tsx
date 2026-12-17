import type { ComponentProps } from 'react';
import { useSinglePdf } from '../../ui/pdf/useSinglePdf.tsx';
import Editor from './editor/Editor.tsx';

type EditorProps = Omit<ComponentProps<typeof Editor>, 'pdf' | 'onReplace' | 'onClose'>;

/** Opens one PDF, then shows the page editor. */
export default function EditorTool({ dropTitle, dropHint, ...rest }: EditorProps & { dropTitle: string; dropHint?: string }) {
  const single = useSinglePdf();
  if (!single.pdf) return <>{single.empty(dropTitle, dropHint)}</>;
  return <Editor key={single.pdf.id} pdf={single.pdf} onReplace={single.addFiles} onClose={single.clear} {...rest} />;
}
