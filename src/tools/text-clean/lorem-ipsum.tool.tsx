import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, NumberField } from '../../ui/fields.tsx';

interface S {
  unit: 'paragraphs' | 'sentences' | 'words' | 'list';
  count: number;
  classic: boolean;
  format: 'text' | 'html' | 'markdown';
  round: number;
}

// Words from the traditional placeholder text (Cicero, de Finibus, 45 BC).
const WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo pharetra eros bibendum elit nec luctus magna felis sollicitudin mauris integer imperdiet lectus quis justo vivamus fermentum mi nunc vel risus suspendisse potenti morbi accumsan ipsum velit nam nec tellus a odio tincidunt auctor praesent mattis vulputate maximus donec porta sapien sem viverra fringilla'.split(' ');
const OPENING = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';

function rng(seed: number) {
  let a = seed * 2654435761 + 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWords(r: () => number, n: number): string[] {
  return Array.from({ length: n }, () => WORDS[Math.floor(r() * WORDS.length)]);
}

function sentence(r: () => number): string {
  const ws = makeWords(r, 6 + Math.floor(r() * 10));
  if (ws.length > 7 && r() < 0.5) ws[2 + Math.floor(r() * (ws.length - 4))] += ',';
  const s = ws.join(' ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}

function paragraph(r: () => number): string {
  return Array.from({ length: 4 + Math.floor(r() * 4) }, () => sentence(r)).join(' ');
}

export function lorem(s: S): string {
  const r = rng(s.round + 1);
  const n = Math.max(1, Math.min(s.unit === 'words' ? 5000 : 200, s.count));
  const classic = (t: string) => (s.classic ? OPENING + (t ? `. ${t}` : '.') : t);
  if (s.unit === 'words') {
    const ws = makeWords(r, n);
    if (s.classic) ws.splice(0, Math.min(n, 8), ...OPENING.replace(',', '').toLowerCase().split(' ').slice(0, Math.min(n, 8)));
    const t = ws.join(' ');
    const out = t[0].toUpperCase() + t.slice(1);
    return s.format === 'html' ? `<p>${out}</p>` : out;
  }
  if (s.unit === 'sentences') {
    const ss = Array.from({ length: n }, () => sentence(r));
    if (s.classic) ss[0] = `${OPENING}.`;
    const out = ss.join(' ');
    return s.format === 'html' ? `<p>${out}</p>` : out;
  }
  if (s.unit === 'list') {
    const items = Array.from({ length: n }, () => sentence(r).replace(/\.$/, ''));
    if (s.classic) items[0] = OPENING;
    if (s.format === 'html') return `<ul>\n${items.map((i) => `  <li>${i}</li>`).join('\n')}\n</ul>`;
    return items.map((i) => (s.format === 'markdown' ? `- ${i}` : `• ${i}`)).join('\n');
  }
  const ps = Array.from({ length: n }, () => paragraph(r));
  if (s.classic) ps[0] = classic(ps[0]);
  if (s.format === 'html') return ps.map((p) => `<p>${p}</p>`).join('\n\n');
  return ps.join('\n\n');
}

export default function LoremIpsum() {
  return (
    <TextTool<S>
      noInput
      initial={{ unit: 'paragraphs', count: 3, classic: true, format: 'text', round: 0 }}
      output={(_t, s) => lorem(s)}
      resultLabel="Placeholder text"
      saveName={(s) => (s.format === 'html' ? 'lorem-ipsum.html' : s.format === 'markdown' ? 'lorem-ipsum.md' : 'lorem-ipsum.txt')}
      actions={({ s, set }) => (
        <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => set({ round: s.round + 1 })}>
          <Icon d={icons.rotate} />
          New text
        </button>
      )}
      panel={({ s, set }) => (
        <>
          <Segmented label="Make" name="unit" value={s.unit} onChange={(unit) => set({ unit, count: unit === 'words' ? 50 : unit === 'sentences' ? 5 : 3 })} columns={2} options={[{ value: 'paragraphs', label: 'Paragraphs' }, { value: 'sentences', label: 'Sentences' }, { value: 'words', label: 'Words' }, { value: 'list', label: 'List items' }]} />
          <NumberField label="How many" value={s.count} min={1} max={s.unit === 'words' ? 5000 : 200} onChange={(count) => set({ count })} />
          <Segmented label="Format" name="format" value={s.format} onChange={(format) => set({ format })} options={[{ value: 'text', label: 'Plain' }, { value: 'html', label: 'HTML' }, { value: 'markdown', label: 'Markdown' }]} />
          <Check label='Start with "Lorem ipsum dolor sit amet"' checked={s.classic} onChange={(classic) => set({ classic })} />
        </>
      )}
    />
  );
}
