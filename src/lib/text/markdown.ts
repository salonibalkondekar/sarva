// Markdown to HTML with marked, plus the helpers the Markdown tools share.
import { Marked, type Token, type Tokens } from 'marked';

export interface RenderOpts {
  gfm: boolean;
  breaks: boolean;
  headingIds: boolean;
  /** What to do with HTML written inside the Markdown. */
  rawHtml: 'keep' | 'escape' | 'remove';
}

export const defaultRender: RenderOpts = { gfm: true, breaks: false, headingIds: true, rawHtml: 'keep' };

export const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** GitHub-style heading anchors: "Hello, World!" → "hello-world"; repeats get -1, -2. */
export function headingSlugger() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base =
      text
        .toLowerCase()
        .replace(/<[^>]+>/g, '')
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .trim()
        .replace(/\s/g, '-') || 'section';
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

/** The plain text of inline tokens (for headings and link text). */
export function plainOf(tokens: Token[] | undefined, fallback = ''): string {
  if (!tokens) return fallback;
  return tokens.map((t) => ('tokens' in t && t.tokens ? plainOf(t.tokens as Token[], (t as { text?: string }).text) : t.type === 'codespan' || t.type === 'text' || t.type === 'escape' ? (t as { text: string }).text : t.type === 'image' ? (t as Tokens.Image).text : '')).join('');
}

export function renderMarkdown(src: string, o: RenderOpts = defaultRender): string {
  const md = new Marked({ gfm: o.gfm, breaks: o.breaks });
  const slug = headingSlugger();
  md.use({
    renderer: {
      html({ text }: { text: string }) {
        if (o.rawHtml === 'escape') return escHtml(text);
        if (o.rawHtml === 'remove') return '';
        return false;
      },
      heading(this: { parser: { parseInline: (t: Token[]) => string } }, t: Tokens.Heading) {
        const inner = this.parser.parseInline(t.tokens);
        const id = o.headingIds ? ` id="${escHtml(slug(plainOf(t.tokens, t.text)))}"` : '';
        return `<h${t.depth}${id}>${inner}</h${t.depth}>\n`;
      },
    },
  });
  return md.parse(src, { async: false }) as string;
}

/** Removes anything that could run code: scripts, frames, event handlers and javascript: links. */
export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  doc.querySelectorAll('script, noscript, iframe, frame, object, embed, link, meta, base, form, style').forEach((e) => e.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action|formaction)$/i.test(a.name) && /^\s*(javascript|vbscript|data:text\/html)/i.test(a.value))) el.removeAttribute(a.name);
    }
  });
  return doc.body.innerHTML;
}

export const PAGE_CSS = `body{font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",sans-serif;color:#1f2328;background:#fff;max-width:760px;margin:0 auto;padding:32px 24px;word-wrap:break-word}
h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.4em 0 .6em}h1,h2{border-bottom:1px solid #d8dee4;padding-bottom:.3em}
a{color:#0969da}img{max-width:100%;height:auto}hr{border:0;border-top:1px solid #d8dee4;margin:24px 0}
pre{background:#f6f8fa;padding:12px 14px;border-radius:6px;overflow:auto;font-size:14px;line-height:1.45}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em}:not(pre)>code{background:#eff1f3;padding:.15em .35em;border-radius:4px}
table{border-collapse:collapse;margin:12px 0;display:block;overflow:auto}td,th{border:1px solid #d0d7de;padding:6px 12px;text-align:left}th{background:#f6f8fa}
blockquote{margin:12px 0;padding:0 14px;border-left:4px solid #d0d7de;color:#59636e}li+li{margin-top:.2em}
li:has(>input[type=checkbox]){list-style:none;margin-left:-1.3em}li>input[type=checkbox]{margin-right:.45em}`;

export function standaloneHtml(body: string, title: string, css = PAGE_CSS): string {
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escHtml(title)}</title>\n<style>\n${css}\n</style>\n</head>\n<body>\n${body}</body>\n</html>\n`;
}

/** First heading of a Markdown document, for file names and titles. */
export function titleOf(src: string, fallback = 'document'): string {
  const m = src.match(/^#{1,6}\s+(.+?)\s*#*\s*$/m) ?? src.match(/^(.+)\n=+\s*$/m);
  return (m?.[1] ?? fallback).replace(/[*_`[\]]/g, '').trim().slice(0, 80) || fallback;
}

export interface Heading {
  depth: number;
  text: string;
  slug: string;
  line: number;
}

export function headingsOf(src: string): Heading[] {
  const md = new Marked({ gfm: true });
  const tokens = md.lexer(src);
  const slug = headingSlugger();
  const out: Heading[] = [];
  let line = 1;
  for (const t of tokens) {
    if (t.type === 'heading') {
      const text = plainOf((t as Tokens.Heading).tokens, (t as Tokens.Heading).text).trim();
      out.push({ depth: (t as Tokens.Heading).depth, text, slug: slug(text), line });
    }
    line += (t.raw.match(/\n/g) ?? []).length;
  }
  return out;
}

export interface FoundLink {
  kind: 'link' | 'image' | 'autolink' | 'reference';
  text: string;
  url: string;
  title?: string;
  line: number;
}

/** Every link and picture in a Markdown document, with the line it is on. */
export function linksOf(src: string): FoundLink[] {
  const md = new Marked({ gfm: true });
  const tokens = md.lexer(src);
  const refs = (tokens as unknown as { links: Record<string, { href: string; title?: string }> }).links ?? {};
  const out: FoundLink[] = [];
  const lineAt = (raw: string, from: number) => {
    const at = src.indexOf(raw, from);
    return { line: at < 0 ? 0 : src.slice(0, at).split('\n').length, at };
  };
  let cursor = 0;
  const walk = (list: Token[]) => {
    for (const t of list) {
      if (t.type === 'link' || t.type === 'image') {
        const l = t as Tokens.Link;
        const { line, at } = lineAt(t.raw, cursor);
        if (at >= 0) cursor = at;
        const auto = t.type === 'link' && (t.raw.startsWith('<') || t.raw === l.href || /^https?:\/\/|^www\./i.test(t.raw));
        const isRef = t.type === 'link' && /\]\s*\[[^\]]*\]$|^\[[^\]]+\]$/.test(t.raw);
        out.push({ kind: t.type === 'image' ? 'image' : auto ? 'autolink' : isRef ? 'reference' : 'link', text: t.type === 'image' ? l.text : plainOf(l.tokens, l.text), url: l.href, title: l.title ?? undefined, line });
        if (t.type === 'link' && l.tokens) walk(l.tokens.filter((x) => x.type === 'image'));
        continue;
      }
      if (t.type === 'html' && /<a\s|<img\s/i.test(t.raw)) {
        const { line } = lineAt(t.raw, cursor);
        for (const m of t.raw.matchAll(/<(a|img)\s[^>]*?(href|src)\s*=\s*["']([^"']+)["'][^>]*>/gi)) out.push({ kind: m[1].toLowerCase() === 'img' ? 'image' : 'link', text: '', url: m[3], line });
      }
      const kids = (t as { tokens?: Token[]; items?: Token[] }).tokens ?? (t as { items?: Token[] }).items;
      if (kids) walk(kids);
      if (t.type === 'table') {
        const tt = t as Tokens.Table;
        for (const c of tt.header) walk(c.tokens);
        for (const r of tt.rows) for (const c of r) walk(c.tokens);
      }
    }
  };
  walk(tokens);
  void refs;
  return out;
}
