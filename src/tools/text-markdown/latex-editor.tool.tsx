import 'katex/dist/katex.min.css';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { areaCls, CopyBtn, Pane, saveText, useStoredText, useTextFiles } from '../../ui/text/kit.tsx';
import { LATEX_CSS, LATEX_TEMPLATE, latexToHtml } from '../../lib/text/latex.ts';
import { standaloneHtml } from '../../lib/text/markdown.ts';
import { safeFileName } from '../../lib/format.ts';

type Mode = 'write' | 'split' | 'preview';

const SNIPPETS: { label: string; tex: string; title: string }[] = [
  { label: 'a/b', tex: '\\frac{a}{b}', title: 'Fraction' },
  { label: '√', tex: '\\sqrt{x}', title: 'Square root' },
  { label: 'xⁿ', tex: 'x^{n}', title: 'Power' },
  { label: 'xᵢ', tex: 'x_{i}', title: 'Subscript' },
  { label: 'Σ', tex: '\\sum_{i=1}^{n}', title: 'Sum' },
  { label: '∫', tex: '\\int_{a}^{b} f(x)\\,dx', title: 'Integral' },
  { label: 'lim', tex: '\\lim_{x \\to \\infty}', title: 'Limit' },
  { label: '[ ]', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', title: 'Matrix' },
  { label: 'α', tex: '\\alpha', title: 'Alpha' },
  { label: 'π', tex: '\\pi', title: 'Pi' },
  { label: '≤', tex: '\\le', title: 'Less or equal' },
  { label: '→', tex: '\\to', title: 'Arrow' },
];

const BLOCKS: { label: string; tex: string }[] = [
  { label: 'Inline maths', tex: '$x^2$' },
  { label: 'Equation', tex: '\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n' },
  { label: 'Section', tex: '\n\\section{Title}\n' },
  { label: 'List', tex: '\n\\begin{itemize}\n  \\item First\n  \\item Second\n\\end{itemize}\n' },
  { label: 'Table', tex: '\n\\begin{tabular}{|l|r|}\n\\hline\nName & Value \\\\\n\\hline\nA & 1 \\\\\n\\hline\n\\end{tabular}\n' },
  { label: 'Bold', tex: '\\textbf{bold}' },
];

export default function LatexEditor() {
  const [text, setText] = useStoredText('sarva:tex');
  const [mode, setMode] = useState<Mode>('split');
  const ref = useRef<HTMLTextAreaElement>(null);
  const files = useTextFiles((t) => setText(t));
  const deferred = useDeferredValue(text);
  const result = useMemo(() => latexToHtml(deferred), [deferred]);
  const name = safeFileName(result.title || 'document', 'document');

  function insert(tex: string) {
    const ta = ref.current;
    if (!ta) {
      setText(text + tex);
      return;
    }
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const sel = value.slice(a, b);
    // Put the selection into the first {…} of the snippet when there is one.
    const filled = sel && /\{[^}]*\}/.test(tex) ? tex.replace(/\{[^}]*\}/, `{${sel}}`) : tex;
    setText(value.slice(0, a) + filled + value.slice(b));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(a + filled.length, a + filled.length);
    });
  }

  /** A web page with MathML maths: opens offline in any modern browser, no fonts needed. */
  const page = () => standaloneHtml(`<article class="tex">\n${latexToHtml(text, { mathml: true }).html}\n</article>\n`, result.title || 'Document', `body{margin:0;background:#fff}math{font-size:1.1em}math[display=block]{display:block;margin:.4em 0}${LATEX_CSS}`);

  function print() {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    f.srcdoc = page();
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
  }

  const editor = (
    <Pane
      title="LaTeX"
      className="flex-1"
      info={text ? `${text.split('\n').length} lines` : undefined}
      right={
        text ? (
          <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => setText('')}>
            <Icon d={icons.x} size={14} />
            Clear
          </button>
        ) : (
          <button type="button" className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium" onClick={() => setText(LATEX_TEMPLATE)}>
            <Icon d={icons.file} size={14} />
            Start from an example
          </button>
        )
      }
    >
      <div className="flex flex-wrap gap-0.5 border-b border-line px-2 py-1" role="toolbar" aria-label="Insert maths">
        {SNIPPETS.map((sn) => (
          <button key={sn.title} type="button" className="icon-quiet h-8 min-w-8 px-1.5 font-serif text-[14px]" title={sn.title} aria-label={sn.title} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(sn.tex)}>
            {sn.label}
          </button>
        ))}
      </div>
      <textarea ref={ref} aria-label="LaTeX" className={`${areaCls} font-mono text-[13.5px]`} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} placeholder={'Write LaTeX here, e.g. $E = mc^2$\n\nor a whole document with \\begin{document} … \\end{document}.\nDrop a .tex file to open it.'} />
    </Pane>
  );

  const preview = (
    <Pane title="Preview" className="flex-1" info={result.problems.length ? `${result.problems.length} problem${result.problems.length === 1 ? '' : 's'}` : undefined}>
      <div className="min-h-[300px] flex-1 overflow-auto bg-white">
        {text.trim() ? <div className="tex" data-testid="tex-preview" dangerouslySetInnerHTML={{ __html: result.html }} /> : <p className="m-0 p-4 text-sm text-muted">The typeset document shows here as you type.</p>}
      </div>
    </Pane>
  );

  return (
    <ToolLayout
      onFiles={files.handle}
      overlayText="Drop a .tex file"
      mainLabel="Editor"
      actions={
        <>
          <AddButton label="Open .tex" onClick={files.intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!text.trim()} onClick={print}>
            <Icon d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z" />
            Print or PDF
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!text.trim()} onClick={() => saveText(page(), `${name}.html`, 'text/html')}>
            <Icon d={icons.download} />
            Save .html
          </button>
          <button type="button" className="btn btn-primary" disabled={!text} onClick={() => saveText(text, `${name}.tex`, 'application/x-tex')}>
            <Icon d={icons.download} />
            Save .tex
          </button>
        </>
      }
      panelTitle="Write"
      panel={
        <>
          <Segmented label="Show" name="mode" value={mode} onChange={setMode} options={[{ value: 'write', label: 'Write' }, { value: 'split', label: 'Both' }, { value: 'preview', label: 'Preview' }]} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink2">Insert</span>
            <div className="grid grid-cols-2 gap-1.5">
              {BLOCKS.map((b) => (
                <button key={b.label} type="button" className="btn btn-ghost h-8 min-h-8 px-2 text-[13px]" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(b.tex)}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <CopyBtn label="Copy as HTML" disabled={!text.trim()} text={() => latexToHtml(text, { mathml: true }).html} />
          {result.problems.length > 0 && (
            <div className="flex flex-col gap-1" role="status" aria-label="Problems">
              <span className="text-[13px] font-medium text-ink2">Problems</span>
              <ul className="m-0 flex max-h-48 list-none flex-col gap-1 overflow-auto p-0 text-xs">
                {result.problems.slice(0, 30).map((p) => (
                  <li key={p} className={`rounded-md px-2 py-1 ${p.startsWith('Maths') || p.startsWith('Unknown ref') || p.includes('has no') ? 'bg-danger-soft text-danger' : 'bg-surface2 text-ink2'}`}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="m-0 text-xs text-muted">Typesets articles as you type: sections, lists, tables, footnotes, references and all maths. Packages like TikZ are not drawn.</p>
        </>
      }
    >
      {files.input}
      {files.notice && <p role="status" className="m-0 text-sm text-ink2">{files.notice}</p>}
      <div className={`grid min-h-[480px] flex-1 gap-3 ${mode === 'split' ? 'xl:grid-cols-2' : ''}`}>
        {mode !== 'preview' && editor}
        {mode !== 'write' && preview}
      </div>
      <style>{LATEX_CSS.replace(/\.tex\{/, '.tex{padding:24px 28px;max-width:none;')}</style>
    </ToolLayout>
  );
}
