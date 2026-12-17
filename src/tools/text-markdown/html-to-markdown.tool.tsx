import TurndownService from 'turndown';
import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';

interface S {
  heading: 'atx' | 'setext';
  bullet: '-' | '*' | '+';
  code: 'fenced' | 'indented';
  em: '_' | '*';
  links: 'inlined' | 'referenced';
  tables: boolean;
  images: boolean;
}

const cell = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();

function convert(html: string, s: S): string {
  if (!html.trim()) return '';
  const td = new TurndownService({ headingStyle: s.heading, bulletListMarker: s.bullet, codeBlockStyle: s.code, fence: '```', emDelimiter: s.em, strongDelimiter: '**', linkStyle: s.links, hr: '---' });
  td.remove(['script', 'style', 'noscript', 'head', 'title', 'meta', 'link', 'iframe', 'form', 'button', 'input', 'select', 'textarea'] as never);
  td.addRule('strike', { filter: ['del', 's', 'strike'] as never, replacement: (c) => `~~${c}~~` });
  td.addRule('tasks', { filter: (n) => n.nodeName === 'INPUT' && (n as HTMLInputElement).type === 'checkbox', replacement: (_c, n) => ((n as HTMLInputElement).checked ? '[x] ' : '[ ] ') });
  // One space after the bullet, nested lists indented to match.
  td.addRule('listItem', {
    filter: 'li',
    replacement: (content, node, opts) => {
      const parent = node.parentNode as HTMLElement;
      let prefix = `${opts.bulletListMarker} `;
      if (parent?.nodeName === 'OL') prefix = `${Number(parent.getAttribute('start') ?? 1) + Array.prototype.indexOf.call(parent.children, node)}. `;
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n/gm, `\n${' '.repeat(prefix.length)}`);
      return prefix + body + (node.nextSibling && !/\n$/.test(body) ? '\n' : '');
    },
  });
  // Fenced code keeps its language: <pre><code class="language-js">
  td.addRule('fencedLang', {
    filter: (n) => s.code === 'fenced' && n.nodeName === 'PRE' && n.firstChild?.nodeName === 'CODE',
    replacement: (_c, n) => {
      const code = n.firstChild as HTMLElement;
      const lang = (code.className.match(/(?:language|lang)-(\S+)/) ?? [])[1] ?? '';
      const body = (code.textContent ?? '').replace(/\n$/, '');
      return `\n\n\`\`\`${lang}\n${body}\n\`\`\`\n\n`;
    },
  });
  if (!s.images) td.addRule('noImages', { filter: 'img', replacement: (_c, n) => ((n as HTMLImageElement).alt ? (n as HTMLImageElement).alt : '') });
  if (s.tables) {
    td.addRule('table', {
      filter: 'table',
      replacement: (_c, n) => {
        const rows = Array.from((n as HTMLTableElement).rows).map((r) => Array.from(r.cells).map(cell));
        if (!rows.length) return '';
        const width = Math.max(...rows.map((r) => r.length));
        const pad = (r: string[]) => [...r, ...Array(width - r.length).fill('')];
        const [head, ...body] = rows.map(pad);
        return `\n\n| ${head.join(' | ')} |\n| ${head.map(() => '---').join(' | ')} |\n${body.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n\n`;
      },
    });
  }
  // Read only the page body when a whole document is pasted.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return td.turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export default function HtmlToMarkdown() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:html"
      inputLabel="HTML"
      resultLabel="Markdown"
      placeholder="Paste HTML here, or drop an .html file…"
      initial={{ heading: 'atx', bullet: '-', code: 'fenced', em: '_', links: 'inlined', tables: true, images: true }}
      output={convert}
      saveName="document.md"
      saveType="text/markdown"
      panel={({ s, set }) => (
        <>
          <Segmented label="Headings" name="heading" value={s.heading} onChange={(heading) => set({ heading })} options={[{ value: 'atx', label: '# Title' }, { value: 'setext', label: 'Underlined' }]} />
          <Segmented label="Bullets" name="bullet" value={s.bullet} onChange={(bullet) => set({ bullet })} options={[{ value: '-', label: '-' }, { value: '*', label: '*' }, { value: '+', label: '+' }]} />
          <Segmented label="Italic" name="em" value={s.em} onChange={(em) => set({ em })} options={[{ value: '_', label: '_text_' }, { value: '*', label: '*text*' }]} />
          <Segmented label="Code blocks" name="code" value={s.code} onChange={(code) => set({ code })} options={[{ value: 'fenced', label: '``` fenced' }, { value: 'indented', label: 'Indented' }]} />
          <Segmented label="Links" name="links" value={s.links} onChange={(links) => set({ links })} options={[{ value: 'inlined', label: 'In the text' }, { value: 'referenced', label: 'At the end' }]} />
          <Check label="Tables as Markdown tables" checked={s.tables} onChange={(tables) => set({ tables })} />
          <Check label="Keep pictures" checked={s.images} onChange={(images) => set({ images })} />
        </>
      )}
    />
  );
}
