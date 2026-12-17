import TextTool from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { INVISIBLE, removeEmptyLines, removeExtraSpaces, straightenQuotes, stripHtml, trimLines, dedupeLines } from '../../lib/text/transform.ts';

interface S {
  html: boolean;
  invisible: boolean;
  quotes: boolean;
  spaces: boolean;
  trim: boolean;
  empty: boolean;
  collapse: boolean;
  dupes: boolean;
  joinLines: boolean;
  accents: boolean;
  emoji: boolean;
  punctuation: boolean;
  numbers: boolean;
  lower: boolean;
}

const OPS: { key: keyof S; label: string; hint?: string }[] = [
  { key: 'html', label: 'Remove HTML tags', hint: 'Keeps the readable text' },
  { key: 'invisible', label: 'Remove invisible characters', hint: 'Zero-width, control and direction marks' },
  { key: 'quotes', label: 'Straighten quotes and dashes', hint: '“ ” ‘ ’ – — … to plain ones' },
  { key: 'spaces', label: 'Collapse repeated spaces' },
  { key: 'trim', label: 'Trim spaces at line ends' },
  { key: 'collapse', label: 'At most one empty line in a row' },
  { key: 'empty', label: 'Remove all empty lines' },
  { key: 'joinLines', label: 'Join broken lines', hint: 'Unwrap text copied from PDFs and emails' },
  { key: 'dupes', label: 'Remove duplicate lines' },
  { key: 'accents', label: 'Remove accents', hint: 'é → e, ñ → n' },
  { key: 'emoji', label: 'Remove emoji' },
  { key: 'punctuation', label: 'Remove punctuation' },
  { key: 'numbers', label: 'Remove numbers' },
  { key: 'lower', label: 'Make everything lowercase' },
];

export function clean(t: string, s: S): string {
  let x = t.replace(/\r\n?/g, '\n');
  if (s.html && /<[a-z!/][^>]*>/i.test(x)) x = stripHtml(x, { keepBreaks: true, links: false, images: false, bullets: true });
  if (s.invisible) for (const inv of INVISIBLE) if (inv.name !== 'Non-breaking space' && inv.name !== 'Other wide or thin space') x = x.replace(inv.re, '');
  if (s.quotes) x = straightenQuotes(x, { quotes: true, dashes: true, ellipsis: true, spaces: true, other: false });
  if (s.accents) x = x.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  if (s.emoji) x = x.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, '');
  if (s.punctuation) x = x.replace(/[\p{P}]/gu, '');
  if (s.numbers) x = x.replace(/\p{N}/gu, '');
  if (s.joinLines) x = x.replace(/([^\n])\n(?=[^\n\s•\-*\d])/g, (m, a: string) => (a === '-' ? '' : `${a} `)).replace(/(\w)- (\w)/g, '$1$2');
  if (s.spaces) x = removeExtraSpaces(x, { keepIndent: false, tabs: true, punctuation: false, nbsp: true, trim: false });
  if (s.trim) x = trimLines(x, { start: true, end: true, whole: true, tabs: true });
  if (s.dupes) x = dedupeLines(x, { ignoreCase: false, trim: true, keep: 'first', keepEmpty: true }).text;
  if (s.empty) x = removeEmptyLines(x, { whitespaceOnly: true, mode: 'all' }).text;
  else if (s.collapse) x = removeEmptyLines(x, { whitespaceOnly: true, mode: 'collapse' }).text;
  if (s.lower) x = x.toLocaleLowerCase();
  return x;
}

export default function TextCleaner() {
  return (
    <TextTool<S>
      initial={{ html: true, invisible: true, quotes: false, spaces: true, trim: true, empty: false, collapse: true, dupes: false, joinLines: false, accents: false, emoji: false, punctuation: false, numbers: false, lower: false }}
      output={(t, s) => {
        const out = clean(t, s);
        const diff = t.length - out.length;
        return { text: out, info: t ? (diff > 0 ? `${diff.toLocaleString()} characters removed` : 'Nothing to clean') : undefined };
      }}
      saveName="clean-text.txt"
      panelTitle="Clean up"
      panel={({ s, set }) => (
        <div className="flex flex-col gap-2.5">
          {OPS.map((o) => (
            <Check key={o.key} label={o.label} hint={o.hint} checked={s[o.key]} onChange={(v) => set({ [o.key]: v } as Partial<S>)} />
          ))}
        </div>
      )}
    />
  );
}
