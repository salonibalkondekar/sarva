import EditorTool from './EditorTool.tsx';

export default function PdfStudio() {
  return (
    <EditorTool
      dropTitle="Drop a PDF to open it in the studio"
      dropHint="Edit, mark up and rearrange pages, all in one place."
      tools={['select', 'text', 'image', 'highlight', 'underline', 'strike', 'pen', 'rect', 'ellipse', 'line', 'arrow', 'whiteout', 'note']}
      pageOps
      initialStyle={{ color: '#111111' }}
    />
  );
}
