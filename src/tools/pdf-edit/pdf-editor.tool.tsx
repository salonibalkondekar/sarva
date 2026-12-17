import EditorTool from './EditorTool.tsx';

export default function PdfEditor() {
  return (
    <EditorTool
      dropTitle="Drop a PDF to edit"
      dropHint="Add text, pictures and shapes, or cover things up. The original text stays as it is."
      tools={['select', 'text', 'image', 'rect', 'ellipse', 'line', 'arrow', 'whiteout']}
      initialStyle={{ color: '#111111' }}
    />
  );
}
