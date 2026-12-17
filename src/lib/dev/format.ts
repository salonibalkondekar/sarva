// Formatting and minifying SQL, XML, HTML and CSS.

// ---- Prettier, loaded only when used

type Prettier = typeof import('prettier/standalone');
let pretty: Promise<{ p: Prettier; plugins: unknown[] }> | null = null;
export function loadPrettier() {
  pretty ??= Promise.all([import('prettier/standalone'), import('prettier/plugins/html'), import('prettier/plugins/postcss'), import('prettier/plugins/babel'), import('prettier/plugins/estree')]).then(([p, ...plugins]) => ({ p: p as unknown as Prettier, plugins }));
  return pretty;
}

/** Prettier's error message, without the code frame, with the line and column. */
export function prettierError(e: unknown): string {
  const err = e as { message?: string; loc?: { start?: { line: number; column: number } } };
  const msg = (err.message ?? 'This couldn’t be read.').split('\n')[0].replace(/\s*\(\d+:\d+\)\s*$/, '');
  const at = err.loc?.start;
  return at ? `Line ${at.line}, column ${at.column}: ${msg}` : msg;
}

// ---- SQL

type Tok = { t: 'str' | 'word' | 'punct' | 'space' | 'comment'; v: string };

/** Splits SQL into strings, quoted names, comments, words and punctuation. */
export function sqlTokens(sql: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    const two = sql.slice(i, i + 2);
    if (two === '--' || (c === '#' && /^#\s/.test(sql.slice(i, i + 2)))) {
      const e = sql.indexOf('\n', i);
      const end = e < 0 ? n : e;
      out.push({ t: 'comment', v: sql.slice(i, end) });
      i = end;
    } else if (two === '/*') {
      const e = sql.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      out.push({ t: 'comment', v: sql.slice(i, end) });
      i = end;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '\\' && c === "'") j += 2;
        else if (sql[j] === c && sql[j + 1] === c) j += 2;
        else if (sql[j] === c) break;
        else j++;
      }
      out.push({ t: 'str', v: sql.slice(i, j + 1) });
      i = j + 1;
    } else if (c === '[' && /^\[[^\]\n]*\]/.test(sql.slice(i))) {
      const e = sql.indexOf(']', i);
      out.push({ t: 'str', v: sql.slice(i, e + 1) });
      i = e + 1;
    } else if (c === '$' && /^\$(\w*)\$/.test(sql.slice(i))) {
      const tag = /^\$(\w*)\$/.exec(sql.slice(i))![0];
      const e = sql.indexOf(tag, i + tag.length);
      const end = e < 0 ? n : e + tag.length;
      out.push({ t: 'str', v: sql.slice(i, end) });
      i = end;
    } else if (/\s/.test(c)) {
      let j = i;
      while (j < n && /\s/.test(sql[j])) j++;
      out.push({ t: 'space', v: sql.slice(i, j) });
      i = j;
    } else if (/[\w$@:.\u0080-￿]/.test(c)) {
      let j = i;
      while (j < n && /[\w$@:.\u0080-￿]/.test(sql[j])) j++;
      out.push({ t: 'word', v: sql.slice(i, j) });
      i = j;
    } else {
      out.push({ t: 'punct', v: c });
      i++;
    }
  }
  return out;
}

/** SQL on as few characters as it safely goes: comments out, spaces only where needed. */
export function minifySql(sql: string, keepHints: boolean): string {
  const toks = sqlTokens(sql).filter((t) => t.t !== 'comment' || (keepHints && /^\/\*[!+]/.test(t.v)));
  let out = '';
  let gap = false;
  for (const t of toks) {
    if (t.t === 'space') {
      gap = true;
      continue;
    }
    const prev = out[out.length - 1] ?? '';
    const first = t.v[0];
    const wordy = (ch: string) => /[\w$@:.'"`\]\u0080-￿]/.test(ch);
    // A space is needed between two words, and where joining would make a comment or a new operator.
    const need = gap && out && ((wordy(prev) && wordy(first)) || (prev === '-' && first === '-') || (prev === '/' && first === '*') || (prev === '*' && first === '/') || /[<>!=|&+\-*/%^~]/.test(prev + first) && /^[<>!=|&+\-*/%^~]{2}$/.test(prev + first));
    if (need) out += ' ';
    out += t.t === 'comment' ? `${t.v} ` : t.v;
    gap = false;
  }
  return out.trim();
}

// ---- XML

export interface XmlProblem {
  line: number;
  col: number;
  text: string;
}

/** Parses XML; on failure gives the browser's message with its line and column. */
export function parseXml(text: string): { doc: Document } | { problem: XmlProblem } {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (!err) return { doc };
  const raw = err.textContent ?? '';
  const m = /line (\d+) at column (\d+):\s*(.*)/i.exec(raw) ?? /(\d+):(\d+):\s*(.*)/.exec(raw);
  const msg = (m?.[3] ?? raw).split('\n')[0].replace(/^error\s*/i, '').trim();
  return { problem: { line: m ? Number(m[1]) : 1, col: m ? Number(m[2]) : 1, text: msg.charAt(0).toUpperCase() + msg.slice(1) } };
}

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');

export interface XmlOpts {
  indent: string;
  /** Put each attribute on its own line when there are more than this many (0 = never). */
  attrsOver: number;
  /** <a></a> becomes <a/>. */
  selfClose: boolean;
  comments: boolean;
}

/** Lays out XML; text that mixes words and tags is left exactly as it was. */
export function formatXml(text: string, o: XmlOpts): string {
  const r = parseXml(text);
  if ('problem' in r) throw r.problem;
  const decl = /^\s*(<\?xml[^?]*\?>)/.exec(text)?.[1];
  const compact = o.indent === '';
  const nl = compact ? '' : '\n';
  const ser = new XMLSerializer();
  const lines: string[] = [];
  if (decl) lines.push(decl);
  // Exactly as written (attributes in order, namespace declarations only where they were).
  const inline = (node: Node): string => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const a = [...el.attributes].map((x) => ` ${x.name}="${escAttr(x.value)}"`).join('');
      return el.childNodes.length ? `<${el.tagName}${a}>${[...el.childNodes].map(inline).join('')}</${el.tagName}>` : `<${el.tagName}${a}${o.selfClose ? '/>' : `></${el.tagName}>`}`;
    }
    if (node.nodeType === Node.TEXT_NODE) return escText(node.textContent!);
    if (node.nodeType === Node.CDATA_SECTION_NODE) return `<![CDATA[${node.textContent}]]>`;
    if (node.nodeType === Node.COMMENT_NODE) return o.comments ? `<!--${node.textContent}-->` : '';
    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) return `<?${(node as ProcessingInstruction).target} ${(node as ProcessingInstruction).data}?>`;
    return '';
  };
  const attrs = (el: Element, pad: string) => {
    const list = [...el.attributes].map((a) => `${a.name}="${escAttr(a.value)}"`);
    if (!list.length) return '';
    if (!compact && o.attrsOver && list.length > o.attrsOver) return `\n${list.map((a) => `${pad}${o.indent}${a}`).join('\n')}\n${pad}`;
    return ` ${list.join(' ')}`;
  };
  const walk = (node: Node, depth: number) => {
    const pad = compact ? '' : o.indent.repeat(depth);
    switch (node.nodeType) {
      case Node.ELEMENT_NODE: {
        const el = node as Element;
        const kids = [...el.childNodes].filter((k) => !(k.nodeType === Node.TEXT_NODE && !k.textContent!.trim()) && (o.comments || k.nodeType !== Node.COMMENT_NODE));
        const open = `<${el.tagName}${attrs(el, pad)}`;
        const preserve = el.getAttribute('xml:space') === 'preserve';
        const mixed = kids.some((k) => k.nodeType === Node.TEXT_NODE || k.nodeType === Node.CDATA_SECTION_NODE) && kids.some((k) => k.nodeType === Node.ELEMENT_NODE);
        if (!kids.length) lines.push(`${pad}${open}${o.selfClose ? '/>' : `></${el.tagName}>`}`);
        else if (preserve || mixed) lines.push(pad + inline(el));
        else if (kids.length === 1 && kids[0].nodeType !== Node.ELEMENT_NODE && kids[0].nodeType !== Node.COMMENT_NODE) {
          const k = kids[0];
          const inner = k.nodeType === Node.CDATA_SECTION_NODE ? `<![CDATA[${k.textContent}]]>` : escText(k.textContent!.trim());
          lines.push(`${pad}${open}>${inner}</${el.tagName}>`);
        } else {
          lines.push(`${pad}${open}>`);
          for (const k of kids) walk(k, depth + 1);
          lines.push(`${pad}</${el.tagName}>`);
        }
        return;
      }
      case Node.TEXT_NODE:
        lines.push(pad + escText(node.textContent!.trim()));
        return;
      case Node.CDATA_SECTION_NODE:
        lines.push(`${pad}<![CDATA[${node.textContent}]]>`);
        return;
      case Node.COMMENT_NODE:
        lines.push(`${pad}<!--${node.textContent}-->`);
        return;
      case Node.PROCESSING_INSTRUCTION_NODE: {
        const pi = node as ProcessingInstruction;
        lines.push(`${pad}<?${pi.target} ${pi.data}?>`);
        return;
      }
      case Node.DOCUMENT_TYPE_NODE:
        lines.push(ser.serializeToString(node));
        return;
    }
  };
  for (const k of [...r.doc.childNodes]) if (o.comments || k.nodeType !== Node.COMMENT_NODE) walk(k, 0);
  return lines.join(nl) + nl;
}

export interface XmlStats {
  elements: number;
  attributes: number;
  depth: number;
  root: string;
  namespaces: string[];
  tags: [string, number][];
  dupIds: string[];
}
export function xmlStats(doc: Document): XmlStats {
  const tags = new Map<string, number>();
  const ns = new Set<string>();
  const ids = new Map<string, number>();
  let attributes = 0;
  let depth = 0;
  const walk = (el: Element, d: number) => {
    depth = Math.max(depth, d);
    tags.set(el.tagName, (tags.get(el.tagName) ?? 0) + 1);
    if (el.namespaceURI) ns.add(el.namespaceURI);
    for (const a of el.attributes) {
      attributes += 1;
      if (a.name === 'id' || a.name === 'xml:id') ids.set(a.value, (ids.get(a.value) ?? 0) + 1);
    }
    for (const k of el.children) walk(k, d + 1);
  };
  if (doc.documentElement) walk(doc.documentElement, 1);
  return {
    elements: [...tags.values()].reduce((a, b) => a + b, 0),
    attributes,
    depth,
    root: doc.documentElement?.tagName ?? '',
    namespaces: [...ns],
    tags: [...tags].sort((a, b) => b[1] - a[1]),
    dupIds: [...ids].filter(([, n]) => n > 1).map(([k]) => k),
  };
}

// ---- HTML minifying

export interface HtmlMinOpts {
  comments: boolean;
  whitespace: boolean;
  quotes: boolean;
  css: boolean;
  booleans: boolean;
}

const BLOCK = new Set('html head body title meta link base script style noscript div p ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col section article aside header footer nav main figure figcaption form fieldset legend h1 h2 h3 h4 h5 h6 hr br blockquote pre address details summary option optgroup select template iframe video audio source track picture svg'.split(' '));
const BOOL = new Set('allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected'.split(' '));
const TAG = /<\/?([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/y;

export async function minifyHtml(html: string, o: HtmlMinOpts, minCss: (css: string) => string): Promise<string> {
  const out: string[] = [];
  const raw: string[] = [];
  let i = 0;
  const n = html.length;
  const pushText = (t: string) => {
    if (!t) return;
    out.push(o.whitespace ? t.replace(/\s+/g, ' ') : t);
  };
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      pushText(html.slice(i));
      break;
    }
    pushText(html.slice(i, lt));
    i = lt;
    if (html.startsWith('<!--', i)) {
      const e = html.indexOf('-->', i + 4);
      const end = e < 0 ? n : e + 3;
      const c = html.slice(i, end);
      // Conditional comments and <!-- ko --> style markers do something; keep them.
      if (!o.comments || /^<!--\[if|^<!--\s*\/?(ko|ng)\b/.test(c)) out.push(c);
      i = end;
      continue;
    }
    if (/^<!doctype/i.test(html.slice(i, i + 9))) {
      const e = html.indexOf('>', i);
      out.push(/^<!doctype\s+html\s*>/i.test(html.slice(i, e + 1)) ? '<!doctype html>' : html.slice(i, e + 1));
      i = e + 1;
      continue;
    }
    TAG.lastIndex = i;
    const m = TAG.exec(html);
    if (!m) {
      pushText('<');
      i += 1;
      continue;
    }
    const closing = m[0][1] === '/';
    const name = m[1].toLowerCase();
    const tag = closing ? `</${m[1]}>` : `<${m[1]}${attrsOut(m[2], name, o, minCss)}${m[3] ? '/' : ''}>`;
    out.push(tag);
    i = m.index + m[0].length;
    // Raw content: kept as is, except CSS which can be minified.
    if (!closing && /^(script|style|pre|textarea)$/.test(name)) {
      const close = new RegExp(`</${name}\\s*>`, 'i');
      const rest = html.slice(i);
      const cm = close.exec(rest);
      const end = cm ? i + cm.index : n;
      let body = html.slice(i, end);
      if (name === 'style' && o.css) body = minCss(body);
      else if (name === 'script' && /type\s*=\s*["']?application\/(ld\+)?json/i.test(m[2])) {
        try {
          body = JSON.stringify(JSON.parse(body));
        } catch {
          /* not valid JSON: leave it */
        }
      } else if (name === 'script') body = body.trim();
      // Held aside so the space clean-up below can't touch it.
      raw.push(body);
      out.push(`\u0000${raw.length - 1}\u0000`);
      if (cm) out.push(`</${m[1]}>`);
      i = cm ? end + cm[0].length : n;
    }
  }
  let s = out.join('');
  if (o.whitespace) {
    // Spaces next to block tags never show.
    s = s.replace(/\s*(<\/?([a-zA-Z][\w:-]*)[^>]*>)\s*/g, (all, tag: string, nm: string) => (BLOCK.has(nm.toLowerCase()) ? tag : all));
    s = s.trim();
  }
  return s.replace(/\u0000(\d+)\u0000/g, (_, k: string) => raw[Number(k)]);
}

function attrsOut(src: string, tag: string, o: HtmlMinOpts, minCss: (css: string) => string): string {
  const re = /([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
  let out = '';
  for (const m of src.matchAll(re)) {
    const name = m[1];
    let v = m[2];
    if (v !== undefined) {
      let raw = /^["']/.test(v) ? v.slice(1, -1) : v;
      const lname = name.toLowerCase();
      if (o.booleans && BOOL.has(lname)) {
        out += ` ${name}`;
        continue;
      }
      if (o.booleans && ((lname === 'type' && tag === 'script' && /^(text|application)\/javascript$/i.test(raw)) || (lname === 'type' && tag === 'style' && raw === 'text/css') || (lname === 'method' && raw.toLowerCase() === 'get' && tag === 'form'))) continue;
      if (o.css && lname === 'style') raw = minCss(`a{${raw}}`).replace(/^a\{|\}$/g, '');
      if (o.whitespace && lname === 'class') raw = raw.trim().replace(/\s+/g, ' ');
      const q = /^["']/.test(v) ? v[0] : '"';
      v = o.quotes && raw !== '' && !/[\s"'=<>`]/.test(raw) ? raw : `${q}${raw}${q}`;
      out += ` ${name}=${v}`;
    } else out += ` ${name}`;
  }
  return out;
}
