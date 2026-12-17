import EditorTool from './EditorTool.tsx';

export default function PdfAnnotator() {
  return (
    <EditorTool
      dropTitle="Drop a PDF to mark up"
      dropHint="Highlight, underline, draw, point with arrows and leave comments."
      tools={['select', 'highlight', 'underline', 'strike', 'pen', 'arrow', 'rect', 'ellipse', 'note', 'text']}
      fileSuffix="annotated"
    />
  );
}
