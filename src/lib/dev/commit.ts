// Conventional Commits 1.0.0: write a message, and check one.

export const COMMIT_TYPES = [
  { value: 'feat', label: 'feat', what: 'A new feature' },
  { value: 'fix', label: 'fix', what: 'A bug fix' },
  { value: 'docs', label: 'docs', what: 'Documentation only' },
  { value: 'style', label: 'style', what: 'Formatting, no code change' },
  { value: 'refactor', label: 'refactor', what: 'Code change, same behaviour' },
  { value: 'perf', label: 'perf', what: 'Faster or leaner' },
  { value: 'test', label: 'test', what: 'Tests only' },
  { value: 'build', label: 'build', what: 'Build system or dependencies' },
  { value: 'ci', label: 'ci', what: 'CI configuration' },
  { value: 'chore', label: 'chore', what: 'Upkeep, nothing users see' },
  { value: 'revert', label: 'revert', what: 'Undo an earlier commit' },
] as const;

export interface CommitParts {
  type: string;
  scope: string;
  breaking: boolean;
  subject: string;
  body: string;
  breakingNote: string;
  /** Issue references like 12, #12 or PROJ-12. */
  closes: string;
  coauthors: string;
}

export interface Lint {
  level: 'error' | 'warn';
  text: string;
}

const PAST = /^(added|adds|fixed|fixes|updated|updates|removed|removes|changed|changes|created|creates|improved|improves|refactored|deleted|deletes|implemented|implements|renamed|renames|moved|moves|made|makes)\b/i;

function wrap(text: string, width = 72): string {
  return text
    .split('\n')
    .map((line) => {
      if (line.length <= width || /^\s*([-*]|\d+\.)?\s*\S+$/.test(line) || /^ {4}|^\t|```/.test(line)) return line;
      const indent = /^(\s*(?:[-*]|\d+\.)\s+)/.exec(line)?.[1] ?? '';
      const words = line.slice(indent.length).split(/\s+/);
      const out: string[] = [];
      let cur = indent;
      for (const w of words) {
        if (cur.trim() && cur.length + 1 + w.length > width) {
          out.push(cur);
          cur = ' '.repeat(indent.length) + w;
        } else cur = cur.trim() ? `${cur} ${w}` : cur + w;
      }
      out.push(cur);
      return out.join('\n');
    })
    .join('\n');
}

export function header(p: Pick<CommitParts, 'type' | 'scope' | 'breaking' | 'subject'>): string {
  const scope = p.scope.trim() ? `(${p.scope.trim()})` : '';
  return `${p.type}${scope}${p.breaking ? '!' : ''}: ${p.subject.trim()}`;
}

function refs(closes: string): string[] {
  return closes
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((r) => (/^\d+$/.test(r) ? `#${r}` : r));
}

export function buildCommit(p: CommitParts, wrapBody = true): string {
  const parts = [header(p)];
  const body = p.body.trim();
  if (body) parts.push(wrapBody ? wrap(body) : body);
  const foot: string[] = [];
  if (p.breaking && p.breakingNote.trim()) foot.push(`BREAKING CHANGE: ${p.breakingNote.trim()}`);
  const r = refs(p.closes);
  if (r.length) foot.push(`${p.type === 'fix' ? 'Fixes' : 'Closes'} ${r.join(', ')}`);
  for (const c of p.coauthors.split(/[;\n]/).map((x) => x.trim()).filter(Boolean)) foot.push(`Co-authored-by: ${c}`);
  if (foot.length) parts.push(foot.join('\n'));
  return parts.join('\n\n');
}

/** Quote for a POSIX shell, one -m per paragraph. */
export function asCommand(msg: string): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return 'git commit ' + msg.split(/\n{2,}/).map((p) => `-m ${q(p)}`).join(' ');
}

export interface Parsed {
  type?: string;
  scope?: string;
  breaking: boolean;
  subject?: string;
  body?: string;
  footers: { key: string; value: string }[];
}

const HEAD = /^(\w[\w-]*)(?:\(([^()\r\n]*)\))?(!)?: (.*)$/;
const FOOTER = /^(BREAKING CHANGE|BREAKING-CHANGE|[\w-]+)(?:: | #)(.*)$/;

export function parseCommit(msg: string): Parsed {
  const text = msg.replace(/\r\n/g, '\n').replace(/^\s*\n/, '').replace(/^#.*\n?/gm, '').trimEnd();
  const [first, ...more] = text.split('\n');
  const m = HEAD.exec(first);
  const out: Parsed = { breaking: false, footers: [] };
  if (m) Object.assign(out, { type: m[1], scope: m[2], breaking: !!m[3], subject: m[4] });
  const paras = more.join('\n').replace(/^\n+/, '').split(/\n{2,}/);
  const last = paras[paras.length - 1] ?? '';
  const lastLines = last.split('\n');
  if (last && FOOTER.test(lastLines[0])) {
    paras.pop();
    for (const l of lastLines) {
      const f = FOOTER.exec(l);
      if (f) out.footers.push({ key: f[1], value: f[2] });
      else if (out.footers.length) out.footers[out.footers.length - 1].value += '\n' + l;
    }
  }
  out.body = paras.join('\n\n').trim() || undefined;
  if (out.footers.some((f) => /^BREAKING[ -]CHANGE$/.test(f.key))) out.breaking = true;
  return out;
}

export function lintCommit(msg: string, types: readonly string[] = COMMIT_TYPES.map((t) => t.value)): { parsed: Parsed; issues: Lint[] } {
  const parsed = parseCommit(msg);
  const issues: Lint[] = [];
  const first = msg.replace(/^\s*\n/, '').split('\n')[0] ?? '';
  if (!msg.trim()) return { parsed, issues };
  if (!parsed.type) {
    if (/^\w[\w-]*(\([^)]*\))?!?:\S/.test(first)) issues.push({ level: 'error', text: 'Put a space after the colon.' });
    else if (/^\w[\w-]*\s+\(/.test(first)) issues.push({ level: 'error', text: 'No space between the type and the (scope).' });
    else issues.push({ level: 'error', text: 'The first line should start with a type, like “feat: …” or “fix(api): …”.' });
    return { parsed, issues };
  }
  if (!types.includes(parsed.type)) issues.push({ level: 'warn', text: types.includes(parsed.type.toLowerCase()) ? `Most teams write the type in lower case: ${parsed.type.toLowerCase()}.` : `“${parsed.type}” isn’t one of the usual types (${types.join(', ')}).` });
  if (parsed.scope !== undefined && !parsed.scope.trim()) issues.push({ level: 'error', text: 'The scope in brackets is empty.' });
  const subj = parsed.subject ?? '';
  if (!subj.trim()) issues.push({ level: 'error', text: 'The summary after the colon is empty.' });
  else {
    if (/^\s/.test(subj)) issues.push({ level: 'warn', text: 'There’s more than one space after the colon.' });
    if (/\.$/.test(subj.trim())) issues.push({ level: 'warn', text: 'Leave the full stop off the summary.' });
    if (/^[A-Z][a-z]/.test(subj)) issues.push({ level: 'warn', text: 'Many teams start the summary in lower case.' });
    if (PAST.test(subj.trim())) issues.push({ level: 'warn', text: 'Write the summary as an instruction: “add”, not “added” or “adds”.' });
  }
  if (first.length > 100) issues.push({ level: 'error', text: `The first line is ${first.length} characters. Keep it under 72 (100 at most).` });
  else if (first.length > 72) issues.push({ level: 'warn', text: `The first line is ${first.length} characters. Keep it under 72.` });
  const lines = msg.split('\n');
  if (lines.length > 1 && lines[1].trim()) issues.push({ level: 'error', text: 'Leave the second line blank, between the summary and the body.' });
  const long = lines.slice(2).filter((l) => l.length > 100 && !/https?:\/\//.test(l)).length;
  if (long) issues.push({ level: 'warn', text: `${long} body line${long > 1 ? 's are' : ' is'} over 100 characters.` });
  const bang = /!$/.test(first.split(':')[0]);
  const footerBreak = parsed.footers.some((f) => /^BREAKING[ -]CHANGE$/.test(f.key));
  if (bang && !footerBreak && !parsed.body) issues.push({ level: 'warn', text: 'Marked breaking with !, but nothing says what breaks. Add a BREAKING CHANGE: footer or a body.' });
  if (/^breaking change:/i.test(msg.split('\n').find((l) => /^breaking[ -]change/i.test(l)) ?? '') && !footerBreak) issues.push({ level: 'error', text: 'Write BREAKING CHANGE in capitals, in the last paragraph.' });
  return { parsed, issues };
}

/** The release this commit calls for under SemVer. */
export function impliedBump(p: Pick<Parsed, 'type' | 'breaking'>): 'major' | 'minor' | 'patch' | 'none' {
  if (p.breaking) return 'major';
  const t = p.type?.toLowerCase();
  if (t === 'feat') return 'minor';
  if (t === 'fix' || t === 'perf') return 'patch';
  return 'none';
}

// ---- Branch names

export interface BranchOpts {
  prefix: string;
  ticket: string;
  text: string;
  joiner: '-' | '_';
  /** Between prefix and the rest. */
  sep: '/' | '-';
  maxLen: number;
  dropFiller: boolean;
  lower: boolean;
}

const FILLER = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'is', 'are', 'be', 'it', 'this', 'that', 'as']);

export function slugWords(text: string, o: Pick<BranchOpts, 'dropFiller' | 'lower'>): string[] {
  const plain = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
  let words = plain.split(/[^A-Za-z0-9.]+|\.(?=\s|$)|\.{2,}/).filter(Boolean);
  if (o.lower) words = words.map((w) => w.toLowerCase());
  if (o.dropFiller && words.length > 2) {
    const kept = words.filter((w) => !FILLER.has(w.toLowerCase()));
    if (kept.length) words = kept;
  }
  return words.map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
}

export function branchName(o: BranchOpts): string {
  const ticket = o.ticket.trim().replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  const head = [o.prefix.trim(), ''].filter(Boolean);
  const pre = head.length ? `${o.prefix.trim()}${o.sep}` : '';
  const t = ticket ? (o.lower ? ticket.toLowerCase() : ticket.toUpperCase()) : '';
  const words = slugWords(o.text, o);
  let name = pre + [t, ...words].filter(Boolean).join(o.joiner);
  if (name.length > o.maxLen) {
    // cut at a word boundary
    let out = pre + (t ? t : '');
    for (const w of words) {
      const next = out + (out.length > pre.length ? o.joiner : '') + w;
      if (next.length > o.maxLen) break;
      out = next;
    }
    name = out.length > pre.length ? out : name.slice(0, o.maxLen);
  }
  return name.replace(/[-_.]+$/, '');
}

/** git check-ref-format, in words. Empty list means fine. */
export function refProblems(name: string): string[] {
  const p: string[] = [];
  if (!name) return ['It’s empty.'];
  if (/\s/.test(name)) p.push('No spaces.');
  if (/[~^:?*[\\]/.test(name)) p.push('None of ~ ^ : ? * [ or \\.');
  if (/[\x00-\x1f\x7f]/.test(name)) p.push('No control characters.');
  if (name.includes('..')) p.push('No two dots in a row.');
  if (name.includes('@{')) p.push('No @{.');
  if (name === '@') p.push('It can’t be just @.');
  if (/^\/|\/$|\/\//.test(name)) p.push('No slash at the start or end, and no double slash.');
  if (/^-/.test(name)) p.push('It can’t start with a dash.');
  if (/\.$/.test(name)) p.push('It can’t end with a dot.');
  if (name.split('/').some((c) => c.startsWith('.') || c.endsWith('.lock'))) p.push('No part may start with a dot or end in .lock.');
  if (name === 'HEAD') p.push('HEAD is taken.');
  return p;
}
