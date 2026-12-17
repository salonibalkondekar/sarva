import FileToPdf from './FileToPdf.tsx';
import { layoutPdf, type Block } from './layout.ts';
import { htmlToBlocks } from './html.ts';
import { docText } from './doc.ts';
import { defaultSetup, layoutOpts, SetupFields, type Setup } from './shared.tsx';
import { baseName } from '../../lib/format.ts';

interface Model {
  blocks: Block[];
  title?: string;
}

async function load(file: File): Promise<{ model: Model; notes?: string[] }> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    // Word 97–2003 (.doc): text only.
    const paras = docText(bytes);
    const blocks: Block[] = [];
    for (const p of paras) {
      if (p === '\f') blocks.push({ t: 'break' });
      else if (p.includes('\t') && p.split('\t').length > 2) blocks.push({ t: 'table', rows: [{ cells: p.split('\t').map((c) => ({ runs: [{ text: c }] })) }] });
      else blocks.push({ t: 'p', runs: [{ text: p }] });
    }
    return { model: { blocks }, notes: ['This is an old Word 97–2003 file (.doc): its text and paragraphs are kept, but not its pictures or formatting. Save it as .docx in Word for a full copy.'] };
  }
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new Error('This file is not a Word document (.docx or .doc).');
  const mammoth = (await import('mammoth')).default;
  const r = await mammoth.convertToHtml({ arrayBuffer: buf }, { styleMap: ['u => u', 'strike => s', "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"] });
  const conv = await htmlToBlocks(r.value);
  const notes: string[] = [];
  const unsupported = r.messages.filter((m) => /image|picture/i.test(m.message)).length;
  if (unsupported) notes.push(`${unsupported} picture${unsupported > 1 ? 's' : ''} in a format browsers cannot show (such as EMF) could not be included.`);
  if (conv.skippedImages) notes.push(`${conv.skippedImages} picture${conv.skippedImages > 1 ? 's' : ''} linked from the web were left out.`);
  return { model: { blocks: conv.blocks, title: baseName(file.name) }, notes };
}

export default function WordToPdf() {
  return (
    <FileToPdf<Model, Setup>
      dropTitle="Drop a Word document"
      dropHint="A .docx or .doc file becomes a PDF with real, selectable text."
      accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
      isFile={(f) => /\.(docx|doc|docm|dotx)$/i.test(f.name)}
      wrongFile="That is not a Word document. Choose a .docx or .doc file."
      initial={{ ...defaultSetup }}
      load={load}
      nameOf={(s) => s.name}
      panel={({ s, set, loaded }) => <SetupFields s={s} set={set} namePlaceholder={baseName(loaded.file.name)} fontSizes={[10, 11, 12, 13, 14]} />}
      build={(l, s, progress) => layoutPdf(l.model.blocks.length ? l.model.blocks : [{ t: 'p', runs: [{ text: '' }] }], { ...layoutOpts(s), title: l.model.title }, progress)}
    />
  );
}
