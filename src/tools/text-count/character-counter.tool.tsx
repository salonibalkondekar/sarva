import TextTool, { Card, CopyBtn, fmt, Stats, Table } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { charCount, counts } from '../../lib/text/stats.ts';
import { Bar } from './common.tsx';
import { xLength } from '../../lib/social/text.ts';

interface S {
  countSpaces: boolean;
}

// Common limits people write to. Counted the way each place counts.
const LIMITS: { name: string; max: number; kind?: 'x' | 'sms' }[] = [
  { name: 'Post on X', max: 280, kind: 'x' },
  { name: 'Text message (SMS)', max: 160, kind: 'sms' },
  { name: 'Page title (search results)', max: 60 },
  { name: 'Meta description', max: 160 },
  { name: 'Instagram caption', max: 2200 },
  { name: 'LinkedIn post', max: 3000 },
  { name: 'YouTube title', max: 100 },
  { name: 'Bluesky post', max: 300 },
];

const GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
const GSM_EXT = /[\^{}\\[~\]|€]/g;

function sms(text: string) {
  if (GSM.test(text)) {
    const len = text.length + (text.match(GSM_EXT) ?? []).length;
    return { len, parts: len <= 160 ? 1 : Math.ceil(len / 153), coding: 'GSM' as const, per: len <= 160 ? 160 : 153 };
  }
  const len = [...text].reduce((n, ch) => n + (ch.codePointAt(0)! > 0xffff ? 2 : 1), 0);
  return { len, parts: len <= 70 ? 1 : Math.ceil(len / 67), coding: 'Unicode' as const, per: len <= 70 ? 70 : 67 };
}

export default function CharacterCounter() {
  return (
    <TextTool<S>
      initial={{ countSpaces: true }}
      primary={({ deferred }) => {
        const c = counts(deferred);
        return <CopyBtn primary label="Copy counts" disabled={!deferred} text={() => `Characters: ${c.characters}\nWithout spaces: ${c.charactersNoSpaces}\nLetters: ${c.letters}\nDigits: ${c.digits}\nSpaces: ${c.spaces}\nPunctuation and symbols: ${c.punctuation}\nWords: ${c.words}\nBytes (UTF-8): ${c.bytes}`} />;
      }}
      panel={({ s, set }) => <Check label="Count spaces in limits" hint="Most sites do" checked={s.countSpaces} onChange={(countSpaces) => set({ countSpaces })} />}
      view={({ deferred, s }) => {
        const c = counts(deferred);
        const base = s.countSpaces ? c.characters : c.charactersNoSpaces;
        const m = sms(deferred);
        return (
          <>
            <Stats
              items={[
                { label: 'Characters', value: fmt(c.characters) },
                { label: 'Without spaces', value: fmt(c.charactersNoSpaces) },
                { label: 'Letters', value: fmt(c.letters) },
                { label: 'Digits', value: fmt(c.digits) },
                { label: 'Spaces and breaks', value: fmt(c.spaces) },
                { label: 'Punctuation', value: fmt(c.punctuation), hint: 'and symbols' },
                { label: 'Words', value: fmt(c.words) },
                { label: 'Bytes', value: fmt(c.bytes), hint: 'saved as UTF-8' },
              ]}
            />
            <Card title="Limits">
              <ul className="m-0 flex list-none flex-col p-0" aria-label="Character limits">
                {LIMITS.map((l) => {
                  const used = l.kind === 'x' ? xLength(s.countSpaces ? deferred : deferred.replace(/\s/g, '')) : l.kind === 'sms' ? m.len : base;
                  const over = l.kind !== 'sms' && used > l.max;
                  return (
                    <li key={l.name} className="flex flex-col gap-1.5 border-b border-line px-4 py-2 text-sm last:border-b-0" data-limit={l.name}>
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span>{l.name}</span>
                        <span className={`tabular-nums text-xs ${over ? 'font-semibold text-danger' : 'text-muted'}`}>
                          {l.kind === 'sms' ? `${fmt(m.len)} · ${m.parts} message${m.parts === 1 ? '' : 's'} (${m.coding})` : `${fmt(used)} / ${fmt(l.max)}${over ? ` · ${fmt(used - l.max)} over` : ''}`}
                        </span>
                      </span>
                      <Bar value={l.kind === 'sms' ? Math.min(m.len, m.per) : used} max={l.kind === 'sms' ? m.per : l.max} danger={over} />
                    </li>
                  );
                })}
              </ul>
            </Card>
            <CharTable text={deferred} />
          </>
        );
      }}
    />
  );
}

function CharTable({ text }: { text: string }) {
  const freq = new Map<string, number>();
  for (const ch of text) if (!/\s/.test(ch)) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  const rows = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20);
  const total = charCount(text.replace(/\s/g, ''));
  return (
    <Card title="Most used characters">
      <Table label="Character frequency" head={['Character', 'Code', 'Count', 'Share']} align={['l', 'l', 'r', 'r']} rows={rows.length ? rows.map(([ch, n]) => [<span className="font-mono">{ch}</span>, <span className="font-mono text-xs text-muted">U+{ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}</span>, fmt(n), `${fmt((n / Math.max(1, total)) * 100, 1)}%`]) : [['No text yet', '', '', '']]} />
    </Card>
  );
}
