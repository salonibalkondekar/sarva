// A light LaTeX-to-HTML converter for the LaTeX editor. Maths is drawn by
// KaTeX; the text side understands the everyday article commands (sections,
// lists, tables, footnotes, references, emphasis, title block). Commands it
// does not know keep their text and are listed as warnings.
import katex from 'katex';

export interface LatexResult {
  html: string;
  title: string;
  /** Problems found: maths errors and commands that were skipped. */
  problems: string[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const PH = '\u0000';
const safeUrl = (u: string) => (/^\s*(javascript|vbscript|data):/i.test(u) ? '#' : esc(u).replace(/"/g, '&quot;'));
const REF = '\u0001';

/** Reads a {balanced} group starting at s[i] === '{'. Returns the inside and the index after it. */
function group(s: string, i: number): [string, number] | null {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j += 1) {
    const c = s[j];
    if (c === '\\') {
      j += 1;
      continue;
    }
    if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return [s.slice(i + 1, j), j + 1];
    }
  }
  return [s.slice(i + 1), s.length];
}

function optional(s: string, i: number): [string | null, number] {
  let k = i;
  while (s[k] === ' ') k += 1;
  if (s[k] !== '[') return [null, i];
  let depth = 0;
  for (let j = k; j < s.length; j += 1) {
    if (s[j] === '{') depth += 1;
    else if (s[j] === '}') depth -= 1;
    else if (s[j] === ']' && depth === 0) return [s.slice(k + 1, j), j + 1];
  }
  return [null, i];
}

function args(s: string, i: number, n: number): [string[], number] {
  const out: string[] = [];
  let k = i;
  for (let a = 0; a < n; a += 1) {
    while (s[k] === ' ' || s[k] === '\n') k += 1;
    const g = group(s, k);
    if (!g) {
      // A single token argument: \frac12 style.
      if (k < s.length && s[k] !== '}') {
        out.push(s[k]);
        k += 1;
        continue;
      }
      break;
    }
    out.push(g[0]);
    k = g[1];
  }
  return [out, k];
}

class Converter {
  macros: Record<string, string> = {};
  problems = new Set<string>();
  math: string[] = [];
  labels = new Map<string, string>();
  footnotes: string[] = [];
  counters = { section: 0, subsection: 0, subsubsection: 0, equation: 0, figure: 0, table: 0 };
  lastLabel = '';
  toc: { level: number; num: string; text: string; id: string }[] = [];
  meta = { title: '', author: '', date: '' };
  mathml = false;

  renderMath(tex: string, display: boolean): string {
    try {
      return katex.renderToString(tex, { displayMode: display, throwOnError: true, macros: { ...this.macros }, output: this.mathml ? 'mathml' : 'htmlAndMathml', strict: false, trust: false });
    } catch (e) {
      const msg = e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : 'error';
      this.problems.add(`Maths: ${msg}`);
      return `<code class="tex-error" title="${esc(msg)}">${esc(tex)}</code>`;
    }
  }

  /** Takes maths and verbatim text out first, so the text pass cannot touch them. */
  protect(src: string): string {
    let s = src.replace(/\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}/g, (_m, body: string) => this.hold(`<pre class="verbatim">${esc(body.replace(/^\n/, ''))}</pre>`));
    s = s.replace(/\\verb\*?([^a-zA-Z\s])(.*?)\1/g, (_m, _d, body: string) => this.hold(`<code>${esc(body)}</code>`));
    const re = /\\begin\{(equation|align|gather|multline|eqnarray|displaymath|math|flalign)(\*?)\}([\s\S]*?)\\end\{\1\2\}|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<!\\)\$((?:\\\$|[^$])+?)\$/g;
    return s.replace(re, (_m, env: string | undefined, star: string, body: string, dd: string, br: string, pr: string, d: string) => {
      if (env) {
        let tex = body;
        const labels = [...tex.matchAll(/\\label\{([^}]*)\}/g)].map((m) => m[1]);
        tex = tex.replace(/\\label\{[^}]*\}/g, '').replace(/\\(nonumber|notag)\b/g, '');
        const numbered = !star && env !== 'displaymath' && env !== 'math';
        if (env === 'align' || env === 'flalign') tex = `\\begin{aligned}${tex}\\end{aligned}`;
        else if (env === 'gather' || env === 'multline') tex = `\\begin{gathered}${tex}\\end{gathered}`;
        else if (env === 'eqnarray') tex = `\\begin{array}{rcl}${tex}\\end{array}`;
        if (env === 'math') return this.hold(this.renderMath(tex.trim(), false));
        let num = '';
        if (numbered) {
          this.counters.equation += 1;
          num = String(this.counters.equation);
          for (const l of labels) this.labels.set(l, num);
        }
        return this.hold(`<span class="eq">${this.renderMath(tex.trim(), true)}${num ? `<span class="eqno">(${num})</span>` : ''}</span>`);
      }
      if (dd !== undefined || br !== undefined) return this.hold(`<span class="eq">${this.renderMath((dd ?? br).trim(), true)}</span>`);
      return this.hold(this.renderMath((pr ?? d).trim(), false));
    });
  }

  hold(html: string): string {
    this.math.push(html);
    return `${PH}${this.math.length - 1}${PH}`;
  }

  /** Text with inline commands to HTML. */
  inline(s: string): string {
    let out = '';
    let i = 0;
    let plain = '';
    const flush = () => {
      out += this.typo(plain);
      plain = '';
    };
    while (i < s.length) {
      const c = s[i];
      if (c === PH) {
        const end = s.indexOf(PH, i + 1);
        flush();
        out += s.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      if (c === '{') {
        const [inner, next] = group(s, i)!;
        flush();
        out += this.declarations(inner);
        i = next;
        continue;
      }
      if (c === '}') {
        i += 1;
        continue;
      }
      if (c === '~') {
        plain += ' ';
        i += 1;
        continue;
      }
      if (c !== '\\') {
        plain += c;
        i += 1;
        continue;
      }
      // A command.
      const m = /^\\([a-zA-Z@]+\*?|.)/.exec(s.slice(i));
      if (!m) {
        i += 1;
        continue;
      }
      const name = m[1];
      let k = i + m[0].length;
      if (name.length === 1 && !/[a-zA-Z]/.test(name)) {
        flush();
        out += { '\\': '<br>', ',': ' ', ' ': ' ', '-': '', '&': '&amp;', '%': '%', $: '$', '#': '#', _: '_', '{': '{', '}': '}', '/': '', '@': '', ';': ' ', ':': ' ', '!': '' }[name] ?? esc(name);
        if (name === '\\') {
          const [, after] = optional(s, k);
          k = after;
        }
        i = k;
        continue;
      }
      flush();
      const r = this.command(name, s, k);
      out += r[0];
      i = r[1];
      // Commands without arguments swallow the space after them, as in TeX.
      if (r[2] && s[i] === ' ') i += 1;
    }
    flush();
    return out;
  }

  /** {\bf text}, {\em text} and friends. */
  declarations(inner: string): string {
    const m = /^\s*\\(bf|bfseries|it|itshape|em|sl|tt|ttfamily|sc|scshape|sf|rm|small|footnotesize|scriptsize|tiny|large|Large|LARGE|huge|Huge|normalsize)\b\s*/.exec(inner);
    if (!m) return this.inline(inner);
    const body = this.inline(inner.slice(m[0].length));
    const tag: Record<string, [string, string]> = { bf: ['<strong>', '</strong>'], bfseries: ['<strong>', '</strong>'], it: ['<em>', '</em>'], itshape: ['<em>', '</em>'], em: ['<em>', '</em>'], sl: ['<em>', '</em>'], tt: ['<code>', '</code>'], ttfamily: ['<code>', '</code>'], sc: ['<span class="sc">', '</span>'], scshape: ['<span class="sc">', '</span>'] };
    const size: Record<string, string> = { small: '.9em', footnotesize: '.8em', scriptsize: '.7em', tiny: '.6em', large: '1.2em', Large: '1.44em', LARGE: '1.73em', huge: '2.07em', Huge: '2.49em' };
    if (tag[m[1]]) return tag[m[1]][0] + body + tag[m[1]][1];
    if (size[m[1]]) return `<span style="font-size:${size[m[1]]}">${body}</span>`;
    return body;
  }

  command(name: string, s: string, k: number): [string, number, boolean?] {
    const wrap = (open: string, close: string): [string, number] => {
      const [a, next] = args(s, k, 1);
      return [open + this.inline(a[0] ?? '') + close, next];
    };
    switch (name) {
      case 'textbf':
        return wrap('<strong>', '</strong>');
      case 'textit':
      case 'emph':
      case 'textsl':
        return wrap('<em>', '</em>');
      case 'underline':
        return wrap('<u>', '</u>');
      case 'texttt':
        return wrap('<code>', '</code>');
      case 'textsc':
        return wrap('<span class="sc">', '</span>');
      case 'textsf':
      case 'textrm':
      case 'textnormal':
      case 'text':
      case 'mbox':
      case 'hbox':
        return wrap('', '');
      case 'textsuperscript':
        return wrap('<sup>', '</sup>');
      case 'textsubscript':
        return wrap('<sub>', '</sub>');
      case 'sout':
        return wrap('<s>', '</s>');
      case 'href': {
        const [a, next] = args(s, k, 2);
        return [`<a href="${safeUrl(a[0] ?? '')}">${this.inline(a[1] ?? '')}</a>`, next];
      }
      case 'url': {
        const [a, next] = args(s, k, 1);
        return [`<a href="${safeUrl(a[0] ?? '')}"><code>${esc(a[0] ?? '')}</code></a>`, next];
      }
      case 'footnote': {
        const [a, next] = args(s, k, 1);
        this.footnotes.push(this.inline(a[0] ?? ''));
        const n = this.footnotes.length;
        return [`<sup class="fn"><a href="#fn${n}" id="fnref${n}">${n}</a></sup>`, next];
      }
      case 'label': {
        const [a, next] = args(s, k, 1);
        if (this.lastLabel) this.labels.set(a[0] ?? '', this.lastLabel);
        return ['', next];
      }
      case 'ref':
      case 'pageref':
      case 'autoref':
      case 'cref':
      case 'Cref': {
        const [a, next] = args(s, k, 1);
        return [`${REF}${a[0]}${REF}`, next];
      }
      case 'eqref': {
        const [a, next] = args(s, k, 1);
        return [`(${REF}${a[0]}${REF})`, next];
      }
      case 'cite':
      case 'citep':
      case 'citet': {
        const [, after] = optional(s, k);
        const [a, next] = args(s, after, 1);
        return [`[${esc(a[0] ?? '')}]`, next];
      }
      case 'LaTeX':
        return ['L<span class="la">a</span>T<span class="te">e</span>X', k, true];
      case 'TeX':
        return ['T<span class="te">e</span>X', k, true];
      case 'today':
        return [new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), k, true];
      case 'ldots':
      case 'dots':
      case 'textellipsis':
        return ['…', k, true];
      case 'textbackslash':
        return ['\\', k, true];
      case 'S':
        return ['§', k, true];
      case 'P':
        return ['¶', k, true];
      case 'copyright':
        return ['©', k, true];
      case 'textendash':
        return ['–', k, true];
      case 'textemdash':
        return ['—', k, true];
      case 'quad':
        return [' ', k, true];
      case 'qquad':
        return ['  ', k, true];
      case 'newline':
      case 'linebreak':
        return ['<br>', k, true];
      case 'item':
        return ['', k, true];
      case 'centering':
      case 'noindent':
      case 'indent':
      case 'par':
      case 'raggedright':
      case 'raggedleft':
      case 'protect':
      case 'smallskip':
      case 'medskip':
      case 'bigskip':
      case 'hfill':
      case 'vfill':
      case 'clearpage':
      case 'newpage':
      case 'maketitle':
      case 'tableofcontents':
      case 'hline':
      case 'toprule':
      case 'midrule':
      case 'bottomrule':
        return ['', k, true];
      case 'vspace':
      case 'vspace*':
      case 'hspace':
      case 'hspace*':
      case 'setlength':
      case 'pagestyle':
      case 'thispagestyle':
      case 'bibliographystyle':
      case 'bibliography':
      case 'addcontentsline':
      case 'setcounter':
      case 'caption':
      case 'includegraphics': {
        const [, after] = optional(s, k);
        const n = name === 'setlength' || name === 'setcounter' ? 2 : name === 'addcontentsline' ? 3 : 1;
        const [a, next] = args(s, after, n);
        if (name === 'includegraphics') return [`<span class="pic">[picture: ${esc(a[0] ?? '')}]</span>`, next];
        return ['', next];
      }
      default: {
        // Known accents and symbols that KaTeX can draw inline.
        if (/^(alpha|beta|gamma|delta|epsilon|pi|sigma|mu|lambda|theta|omega|infty|pm|times|cdot|leq|geq|neq|approx|rightarrow|leftarrow|Rightarrow|deg)$/.test(name)) return [this.renderMath(`\\${name}`, false), k, true];
        if (name.length === 1 && /['`^"~=.uvHc]/.test(name)) {
          const [a, next] = args(s, k, 1);
          const accents: Record<string, string> = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇', u: '̆', v: '̌', H: '̋', c: '̧' };
          return [((a[0] ?? '') + (accents[name] ?? '')).normalize('NFC'), next];
        }
        this.problems.add(`Skipped \\${name}`);
        const [, after] = optional(s, k);
        const g = group(s, after);
        if (g) return [this.inline(g[0]), g[1]];
        return ['', k, true];
      }
    }
  }

  /** Smart quotes and dashes on plain text. */
  typo(t: string): string {
    return esc(t)
      .replace(/``/g, '“')
      .replace(/''/g, '”')
      .replace(/`/g, '‘')
      .replace(/(\w)'/g, '$1’')
      .replace(/---/g, '—')
      .replace(/--/g, '–')
      .replace(/\s+/g, ' ');
  }

  /** Paragraphs and section headings. */
  text(t: string): string {
    const parts: string[] = [];
    const re = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)(\*?)\s*(?:\[[^\]]*\])?\s*\{|\\(maketitle|tableofcontents|newpage|clearpage)\b/g;
    let last = 0;
    let m: RegExpExecArray | null;
    const paras = (chunk: string) => {
      for (const p of chunk.split(/\n\s*\n/)) {
        const h = this.inline(p).trim();
        if (h && h !== '<br>') parts.push(`<p>${h}</p>`);
      }
    };
    while ((m = re.exec(t))) {
      paras(t.slice(last, m.index));
      if (m[3]) {
        parts.push(m[3] === 'maketitle' ? `${REF}maketitle${REF}` : m[3] === 'tableofcontents' ? `${REF}toc${REF}` : '<hr class="page">');
        last = re.lastIndex;
        continue;
      }
      const [title, next] = group(t, re.lastIndex - 1)!;
      const level = { part: 1, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, subparagraph: 6 }[m[1]]!;
      let num = '';
      if (!m[2] && level >= 2 && level <= 4) {
        const c = this.counters;
        if (level === 2) {
          c.section += 1;
          c.subsection = 0;
          c.subsubsection = 0;
          num = `${c.section}`;
        } else if (level === 3) {
          c.subsection += 1;
          c.subsubsection = 0;
          num = `${c.section}.${c.subsection}`;
        } else {
          c.subsubsection += 1;
          num = `${c.section}.${c.subsection}.${c.subsubsection}`;
        }
        this.lastLabel = num;
      }
      const body = this.inline(title);
      const id = `sec-${this.toc.length + 1}`;
      if (level <= 4) this.toc.push({ level, num, text: body, id });
      parts.push(level >= 5 ? `<p><strong>${body}</strong>` : `<h${level} id="${id}">${num ? `<span class="secnum">${num}</span>` : ''}${body}</h${level}>`);
      last = next;
      re.lastIndex = next;
    }
    paras(t.slice(last));
    // Run-in paragraph headings join the paragraph that follows.
    return parts.join('\n').replace(/<p><strong>([^]*?)<\/strong>\n<p>/g, '<p><strong>$1</strong> ');
  }

  /** Environments, then text between them. */
  blocks(src: string): string {
    let out = '';
    let i = 0;
    const open = /\\begin\{([a-zA-Z*]+)\}/g;
    while (i < src.length) {
      open.lastIndex = i;
      const m = open.exec(src);
      if (!m) {
        out += this.text(src.slice(i));
        break;
      }
      out += this.text(src.slice(i, m.index));
      const env = m[1];
      // Find the matching \end, counting nested ones of the same name.
      const tag = new RegExp(`\\\\(begin|end)\\{${env.replace('*', '\\*')}\\}`, 'g');
      tag.lastIndex = open.lastIndex;
      let depth = 1;
      let t: RegExpExecArray | null;
      let endAt = src.length;
      let after = src.length;
      while ((t = tag.exec(src))) {
        depth += t[1] === 'begin' ? 1 : -1;
        if (depth === 0) {
          endAt = t.index;
          after = tag.lastIndex;
          break;
        }
      }
      if (depth !== 0) this.problems.add(`\\begin{${env}} has no \\end{${env}}`);
      out += this.env(env, src.slice(open.lastIndex, endAt));
      i = after;
    }
    return out;
  }

  items(body: string): { label: string | null; text: string }[] {
    const out: { label: string | null; text: string }[] = [];
    // Split on \item at this level only (not inside nested lists).
    let depth = 0;
    let cur: { label: string | null; start: number } | null = null;
    const re = /\\(begin|end)\{(itemize|enumerate|description)\}|\\item\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) {
      if (m[1] === 'begin') depth += 1;
      else if (m[1] === 'end') depth -= 1;
      else if (depth === 0) {
        if (cur) out.push({ label: cur.label, text: body.slice(cur.start, m.index) });
        const [label, next] = optional(body, re.lastIndex);
        cur = { label, start: next };
        re.lastIndex = next;
      }
    }
    if (cur) out.push({ label: cur.label, text: body.slice(cur.start) });
    return out;
  }

  env(name: string, body: string): string {
    const inner = (b: string) => this.blocks(b).replace(/^<p>([\s\S]*)<\/p>$/, '$1');
    switch (name) {
      case 'document':
        return this.blocks(body);
      case 'itemize':
        return `<ul>${this.items(body).map((it) => `<li>${it.label !== null ? `<span class="lbl">${this.inline(it.label)}</span> ` : ''}${inner(it.text)}</li>`).join('')}</ul>`;
      case 'enumerate':
        return `<ol>${this.items(body).map((it) => `<li>${inner(it.text)}</li>`).join('')}</ol>`;
      case 'description':
        return `<dl>${this.items(body).map((it) => `<dt>${this.inline(it.label ?? '')}</dt><dd>${inner(it.text)}</dd>`).join('')}</dl>`;
      case 'abstract':
        return `<div class="abstract"><p class="abstract-title">Abstract</p>${this.blocks(body)}</div>`;
      case 'quote':
      case 'quotation':
      case 'verse':
        return `<blockquote>${this.blocks(body)}</blockquote>`;
      case 'center':
        return `<div class="center">${this.blocks(body)}</div>`;
      case 'flushright':
        return `<div style="text-align:right">${this.blocks(body)}</div>`;
      case 'flushleft':
      case 'minipage':
        return `<div>${this.blocks(body.replace(/^\s*(\[[^\]]*\])?\s*\{[^}]*\}/, ''))}</div>`;
      case 'figure':
      case 'figure*':
      case 'table':
      case 'table*': {
        const kind = name.startsWith('figure') ? 'figure' : 'table';
        const b = body.replace(/^\s*\[[^\]]*\]/, '');
        const cap = /\\caption\s*(?:\[[^\]]*\])?\s*\{/.exec(b);
        let caption = '';
        if (cap) {
          const [c] = group(b, cap.index + cap[0].length - 1)!;
          this.counters[kind] += 1;
          this.lastLabel = String(this.counters[kind]);
          caption = `<figcaption>${kind === 'figure' ? 'Figure' : 'Table'} ${this.counters[kind]}: ${this.inline(c)}</figcaption>`;
        }
        const content = this.blocks(b);
        return `<figure class="${kind}">${kind === 'table' ? caption + content : content + caption}</figure>`;
      }
      case 'tabular':
      case 'tabular*':
      case 'tabularx':
      case 'longtable': {
        let b = body;
        if (name !== 'tabular') b = b.replace(/^\s*\{[^}]*\}/, '');
        const spec = group(b.replace(/^\s*(\[[^\]]*\])?\s*/, ''), 0);
        const cols = spec ? spec[0].replace(/\{[^}]*\}/g, '').replace(/[^lcrpXmb]/g, '') : '';
        if (spec) b = b.replace(/^\s*(\[[^\]]*\])?\s*/, '').slice(spec[1]);
        const rows = b.split(/\\\\(?:\[[^\]]*\])?/).map((r) => r.trim()).filter((r) => r && !/^(\\hline|\\toprule|\\midrule|\\bottomrule|\\cline\{[^}]*\})+$/.test(r.replace(/\s/g, '')));
        const align = (j: number) => ({ c: 'center', r: 'right' })[cols[j] as 'c' | 'r'] ?? 'left';
        const html = rows
          .map((r) => {
            const top = /^\s*\\(hline|toprule|midrule)/.test(r) ? ' class="rule"' : '';
            const cells = r.replace(/\\(hline|toprule|midrule|bottomrule)/g, '').split(/(?<!\\)&/);
            return `<tr${top}>${cells.map((c, j) => {
              const mc = /^\s*\\multicolumn\{(\d+)\}\{([^}]*)\}\{([\s\S]*)\}\s*$/.exec(c);
              if (mc) return `<td colspan="${mc[1]}" style="text-align:${mc[2].includes('c') ? 'center' : mc[2].includes('r') ? 'right' : 'left'}">${this.inline(mc[3])}</td>`;
              return `<td style="text-align:${align(j)}">${this.inline(c.trim())}</td>`;
            }).join('')}</tr>`;
          })
          .join('');
        return `<table class="tabular">${html}</table>`;
      }
      case 'thebibliography':
        return `<h2>References</h2><ol class="bib">${this.items(body.replace(/^\s*\{[^}]*\}/, '')).map((it) => `<li>${inner(it.text)}</li>`).join('')}</ol>`;
      case 'theorem':
      case 'lemma':
      case 'proof':
      case 'definition':
      case 'corollary':
      case 'proposition':
      case 'example':
      case 'remark': {
        const [opt, k] = optional(body, 0);
        const label = name[0].toUpperCase() + name.slice(1);
        return `<div class="thm"><strong>${label}${opt ? ` (${this.inline(opt)})` : ''}.</strong> ${inner(body.slice(k))}${name === 'proof' ? ' <span class="qed">∎</span>' : ''}</div>`;
      }
      default:
        this.problems.add(`Unknown block ${name}: shown as plain text`);
        return this.blocks(body);
    }
  }

  readPreamble(pre: string) {
    const defs = /\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*(?:\[(\d)\])?\s*(?:\[[^\]]*\])?\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = defs.exec(pre))) {
      const g = group(pre, defs.lastIndex - 1);
      if (g) this.macros[`\\${m[1]}`] = g[0];
    }
    for (const d of pre.matchAll(/\\DeclareMathOperator\*?\s*\{\\([a-zA-Z]+)\}\s*\{([^}]*)\}/g)) this.macros[`\\${d[1]}`] = `\\operatorname{${d[2]}}`;
    for (const d of pre.matchAll(/\\def\\([a-zA-Z]+)\s*\{([^}]*)\}/g)) this.macros[`\\${d[1]}`] = d[2];
    const field = (name: string) => {
      const at = new RegExp(`\\\\${name}\\s*(\\[[^\\]]*\\])?\\s*\\{`).exec(pre);
      return at ? group(pre, at.index + at[0].length - 1)![0] : '';
    };
    this.meta = { title: field('title'), author: field('author'), date: field('date') };
  }
}

export function latexToHtml(src: string, opts: { mathml?: boolean } = {}): LatexResult {
  const c = new Converter();
  c.mathml = !!opts.mathml;
  // Comments go first (but not \%).
  const noComments = src.replace(/(^|[^\\])%.*$/gm, '$1');
  const begin = noComments.indexOf('\\begin{document}');
  const end = noComments.indexOf('\\end{document}');
  const pre = begin >= 0 ? noComments.slice(0, begin) : noComments;
  let body = begin >= 0 ? noComments.slice(begin + '\\begin{document}'.length, end >= 0 ? end : undefined) : noComments;
  c.readPreamble(pre);
  if (begin < 0) {
    // A snippet without a document: drop preamble-only lines.
    body = body.replace(/\\(documentclass|usepackage|title|author|date|newcommand|renewcommand|DeclareMathOperator|def)\b[^\n]*\n?/g, '');
  }
  const held = c.protect(body);
  let html = c.blocks(held);
  // Title block and contents.
  const titleBlock = c.meta.title ? `<header class="titleblock"><h1 class="title">${c.inline(c.meta.title)}</h1>${c.meta.author ? `<p class="author">${c.inline(c.meta.author.replace(/\\and\b/g, ', '))}</p>` : ''}<p class="date">${c.meta.date ? c.inline(c.meta.date) : c.command('today', '', 0)[0]}</p></header>` : '';
  const toc = c.toc.length ? `<nav class="toc"><p class="toc-title">Contents</p><ul>${c.toc.map((t) => `<li class="l${t.level}"><a href="#${t.id}">${t.num ? `${t.num} ` : ''}${t.text}</a></li>`).join('')}</ul></nav>` : '';
  html = html.replace(new RegExp(`<p>${REF}maketitle${REF}</p>|${REF}maketitle${REF}`, 'g'), titleBlock).replace(new RegExp(`<p>${REF}toc${REF}</p>|${REF}toc${REF}`, 'g'), toc);
  html = html.replace(new RegExp(`${REF}([^${REF}]*)${REF}`, 'g'), (_m, key: string) => {
    const v = c.labels.get(key);
    if (!v) c.problems.add(`Unknown reference: ${key}`);
    return v ?? '??';
  });
  // Put the held maths back (twice: a held block can contain held maths).
  for (let n = 0; n < 2; n += 1) html = html.replace(new RegExp(`${PH}(\\d+)${PH}`, 'g'), (_m, idx: string) => c.math[Number(idx)]);
  if (c.footnotes.length) html += `<ol class="footnotes">${c.footnotes.map((f, i) => `<li id="fn${i + 1}">${f} <a href="#fnref${i + 1}">↩</a></li>`).join('')}</ol>`;
  return { html, title: c.meta.title.replace(/\\[a-zA-Z]+|[{}]/g, '').trim(), problems: [...c.problems] };
}

export const LATEX_CSS = `.tex{font-family:"Latin Modern Roman","Computer Modern Serif","CMU Serif",Georgia,"Times New Roman",serif;font-size:17px;line-height:1.55;color:#111;background:#fff;max-width:720px;margin:0 auto;padding:36px 40px;text-align:justify;hyphens:auto}
.tex h1,.tex h2,.tex h3,.tex h4{text-align:left;line-height:1.25;font-weight:700}.tex h2{font-size:1.35em;margin:1.6em 0 .6em}.tex h3{font-size:1.15em;margin:1.3em 0 .5em}.tex h4{font-size:1em;margin:1.1em 0 .4em}
.tex .secnum{margin-right:.8em}.tex p{margin:0 0 .8em}.tex .titleblock{text-align:center;margin:0 0 2em}.tex .title{font-size:1.75em;margin:0 0 .6em;text-align:center}.tex .author,.tex .date{margin:.2em 0;font-size:1.1em}
.tex .abstract{margin:1.5em 2.5em;font-size:.92em}.tex .abstract-title{text-align:center;font-weight:700;margin-bottom:.4em}.tex blockquote{margin:1em 2.5em}.tex .center{text-align:center}
.tex .eq{display:flex;align-items:center;justify-content:center;gap:1em;position:relative;margin:.8em 0}.tex .eq .katex-display{margin:0;flex:1}.tex .eqno{position:absolute;right:0}
.tex table.tabular{border-collapse:collapse;margin:.8em auto}.tex table.tabular td{padding:3px 10px}.tex table.tabular tr.rule td{border-top:1px solid #111}.tex table.tabular{border-bottom:1px solid #111}
.tex figure{margin:1.2em 0;text-align:center}.tex figcaption{font-size:.92em;margin:.5em 0}.tex .pic{display:inline-block;padding:24px 32px;border:1px dashed #999;color:#666;font-size:.9em}
.tex .sc{font-variant:small-caps}.tex code{font-family:"Latin Modern Mono",ui-monospace,Menlo,monospace;font-size:.92em}.tex pre.verbatim{font-size:.85em;background:#f6f6f6;padding:8px 10px;overflow:auto;text-align:left}
.tex .footnotes{font-size:.85em;border-top:1px solid #bbb;margin-top:2em;padding-top:.6em}.tex sup.fn a{text-decoration:none}.tex a{color:#1a4f9c}
.tex .toc{margin:1em 0 2em}.tex .toc-title{font-weight:700;font-size:1.2em}.tex .toc ul{list-style:none;padding:0}.tex .toc .l3{padding-left:1.5em}.tex .toc .l4{padding-left:3em}
.tex .thm{margin:.8em 0}.tex .qed{float:right}.tex .la{font-size:.75em;vertical-align:.25em;margin:0 -.36em 0 -.15em}.tex .te{vertical-align:-.5ex;margin:0 -.1em}
.tex .tex-error{color:#b42318;background:#fef3f2;padding:0 3px;border-radius:3px}.tex dt{font-weight:700}.tex dd{margin:0 0 .4em 1.5em}.tex hr.page{border:0;border-top:1px dashed #bbb;margin:2em 0}`;

export const LATEX_TEMPLATE = String.raw`\documentclass{article}
\title{A Short Note on Sums}
\author{Your Name}
\date{\today}
\newcommand{\R}{\mathbb{R}}

\begin{document}
\maketitle

\begin{abstract}
We look at one classic sum and write it down \emph{beautifully}.
\end{abstract}

\section{Introduction}
For every whole number $n \ge 1$ the first $n$ numbers add up to
\begin{equation}
  \sum_{k=1}^{n} k = \frac{n(n+1)}{2}. \label{eq:gauss}
\end{equation}
Equation~\eqref{eq:gauss} is often credited to Gauss.\footnote{The story may be a legend.}

\section{More examples}
\begin{itemize}
  \item A famous identity: $e^{i\pi} + 1 = 0$.
  \item The Gaussian integral: \[ \int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}. \]
\end{itemize}

\begin{tabular}{|l|r|}
\hline
$n$ & Sum \\
\hline
10 & 55 \\
100 & 5050 \\
\hline
\end{tabular}

\end{document}
`;
