import { useRef, useState, type KeyboardEvent } from 'react';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { areaCls, CopyBtn, Pane, quickCounts, useStoredText, useTextFiles } from '../../ui/text/kit.tsx';
import { STYLES, toPlain } from '../../lib/text/fancy.ts';
import { keepBreaks } from '../../lib/social/text.ts';

type Kind = 'bold' | 'italic' | 'boldItalic' | 'mono' | 'strike' | 'underline';
const STYLE_ID: Record<'sans' | 'serif', Record<Kind, string>> = {
  sans: { bold: 'sansBold', italic: 'sansItalic', boldItalic: 'sansBoldItalic', mono: 'mono', strike: 'strike', underline: 'underline' },
  serif: { bold: 'bold', italic: 'italic', boldItalic: 'boldItalic', mono: 'mono', strike: 'strike', underline: 'underline' },
};
const BUTTONS: { kind: Kind; label: string; face: string; key?: string }[] = [
  { kind: 'bold', label: 'Bold', face: '𝗕', key: 'b' },
  { kind: 'italic', label: 'Italic', face: '𝘐', key: 'i' },
  { kind: 'boldItalic', label: 'Bold italic', face: '𝘽𝙄' },
  { kind: 'mono', label: 'Typewriter', face: '𝙼' },
  { kind: 'strike', label: 'Strikethrough', face: 'S̶' },
  { kind: 'underline', label: 'Underline', face: 'U̲', key: 'u' },
];
const PLAIN = { keepAccents: true, unflip: false, keepEmoji: true };
const make = (id: string, t: string) => STYLES.find((s) => s.id === id)!.make(t);

/** Styles a piece of text, or takes the style off if it already has it. */
export function styleText(sel: string, kind: Kind | 'plain' | 'bullets', letters: 'sans' | 'serif'): string {
  if (kind === 'plain') return toPlain(sel, PLAIN);
  if (kind === 'bullets') {
    const lines = sel.split('\n');
    const all = lines.filter((l) => l.trim()).every((l) => l.startsWith('• '));
    return lines.map((l) => (!l.trim() ? l : all ? l.slice(2) : `• ${l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '')}`)).join('\n');
  }
  const plain = toPlain(sel, PLAIN);
  const styled = make(STYLE_ID[letters][kind], plain);
  return sel === styled ? plain : styled;
}

export default function CaptionFormatter() {
  const [text, setText] = useStoredText('sarva:social');
  const [letters, setLetters] = useState<'sans' | 'serif'>('sans');
  const [keep, setKeep] = useState(true);
  const [note, setNote] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const files = useTextFiles((t) => setText(t));

  const apply = (kind: Kind | 'plain' | 'bullets') => {
    const el = area.current;
    if (!el) return;
    let { selectionStart: a, selectionEnd: b } = el;
    if (a === b) {
      if (kind !== 'bullets' && kind !== 'plain') {
        setNote('Select the words to style first.');
        el.focus();
        return;
      }
      // Lists and plain work on the whole caption when nothing is picked.
      if (kind === 'plain') {
        a = 0;
        b = text.length;
      } else {
        a = text.lastIndexOf('\n', a - 1) + 1;
        const e = text.indexOf('\n', b);
        b = e < 0 ? text.length : e;
      }
    }
    if (kind === 'bullets') {
      a = text.lastIndexOf('\n', a - 1) + 1;
      const e = text.indexOf('\n', b - 1 < a ? a : b - (text[b - 1] === '\n' ? 1 : 0));
      b = e < 0 ? text.length : e;
    }
    const out = styleText(text.slice(a, b), kind, letters);
    setText(text.slice(0, a) + out + text.slice(b));
    setNote('');
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a, a + out.length);
    });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.metaKey || e.ctrlKey)) return;
    const b = BUTTONS.find((x) => x.key === e.key.toLowerCase());
    if (b) {
      e.preventDefault();
      apply(b.kind);
    }
  };

  const ready = () => (keep ? keepBreaks(text, { filler: 'braille', maxBlank: 0, spread: false, bullets: false }) : text);
  const tool = 'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[15px] text-ink2 hover:bg-surface2 hover:text-ink';

  return (
    <ToolLayout
      onFiles={files.handle}
      overlayText="Drop a text file"
      mainLabel="Caption"
      actions={
        <>
          <AddButton label="Open file" onClick={files.intake.open} />
          <CopyBtn primary label="Copy caption" disabled={!text.trim()} text={ready} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Letters" name="cf-letters" value={letters} onChange={setLetters} options={[{ value: 'sans', label: 'Sans' }, { value: 'serif', label: 'Serif' }]} />
          <Check label="Keep empty lines when posted" checked={keep} onChange={setKeep} />
        </>
      }
    >
      {files.input}
      <Pane
        title="Caption"
        info={text ? quickCounts(text) : undefined}
        className="min-h-[420px] flex-1"
        right={
          <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Style" data-toolbar>
            {BUTTONS.map((b) => (
              <button key={b.kind} type="button" className={tool} aria-label={b.label} title={b.key ? `${b.label} (Ctrl or ⌘ + ${b.key.toUpperCase()})` : b.label} onMouseDown={(e) => e.preventDefault()} onClick={() => apply(b.kind)}>
                {b.face}
              </button>
            ))}
            <span className="mx-1 h-5 w-px bg-line" />
            <button type="button" className={`${tool} text-[12.5px] font-medium`} aria-label="List" title="Put • before each line" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('bullets')}>
              • List
            </button>
            <button type="button" className={`${tool} text-[12.5px] font-medium`} aria-label="Plain" title="Take styles off" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('plain')}>
              Plain
            </button>
          </div>
        }
      >
        <textarea ref={area} aria-label="Caption" className={`${areaCls} text-[15px]`} placeholder="Write your caption, select some words, then pick a style…" value={text} spellCheck onKeyDown={onKey} onChange={(e) => setText(e.target.value)} />
      </Pane>
      {note && (
        <p className="m-0 text-[12.5px] text-ink2" role="status">
          {note}
        </p>
      )}
    </ToolLayout>
  );
}
