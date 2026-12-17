// One HTTP request, read from a cURL command and written out as code for many tools and languages.

export interface Part {
  name: string;
  value: string;
  /** A file to send (path as written), instead of a value. */
  file?: string;
  type?: string;
}

export type Body = { kind: 'none' } | { kind: 'raw'; text: string } | { kind: 'form'; fields: [string, string][] } | { kind: 'multipart'; parts: Part[] };

export interface Req {
  method: string;
  url: string;
  headers: [string, string][];
  body: Body;
  auth?: { user: string; pass: string };
  insecure?: boolean;
  compressed?: boolean;
  follow?: boolean;
  timeout?: number;
}

export const emptyReq = (): Req => ({ method: 'GET', url: '', headers: [], body: { kind: 'none' } });

const hasHeader = (r: Req, name: string) => r.headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
const header = (r: Req, name: string) => r.headers.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];

// ---- Reading a cURL command

/** Splits a shell command into words: quotes, $'…', backslashes and line continuations (\, ^ and `). */
export function shellWords(cmd: string): string[] {
  const s = cmd.replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ').replace(/`\r?\n/g, ' ');
  const out: string[] = [];
  let cur = '';
  let has = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/\s/.test(c)) {
      if (has) out.push(cur);
      cur = '';
      has = false;
      continue;
    }
    has = true;
    if (c === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new Error('A single quote is never closed.');
      cur += s.slice(i + 1, end);
      i = end;
    } else if (c === '$' && s[i + 1] === "'") {
      i += 2;
      for (; i < s.length && s[i] !== "'"; i++) {
        if (s[i] === '\\') {
          const n = s[++i];
          const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0' };
          if (n === 'x') {
            cur += String.fromCharCode(parseInt(s.slice(i + 1, i + 3), 16));
            i += 2;
          } else if (n === 'u') {
            cur += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16));
            i += 4;
          } else cur += map[n] ?? n;
        } else cur += s[i];
      }
    } else if (c === '"') {
      i++;
      for (; i < s.length && s[i] !== '"'; i++) {
        if (s[i] === '\\' && /["\\$`\n]/.test(s[i + 1])) cur += s[++i];
        else cur += s[i];
      }
      if (i >= s.length) throw new Error('A double quote is never closed.');
    } else if (c === '\\' && i + 1 < s.length) cur += s[++i];
    else cur += c;
  }
  if (has) out.push(cur);
  return out;
}

const WITH_VALUE = new Set(['-X', '--request', '-H', '--header', '-d', '--data', '--data-raw', '--data-ascii', '--data-binary', '--data-urlencode', '--json', '-F', '--form', '--form-string', '-u', '--user', '-A', '--user-agent', '-e', '--referer', '-b', '--cookie', '-m', '--max-time', '--connect-timeout', '--url', '-o', '--output', '-x', '--proxy', '-T', '--upload-file', '--oauth2-bearer', '-c', '--cookie-jar', '-w', '--write-out', '--retry', '-r', '--range', '--resolve', '--cacert', '--cert', '--key', '-E', '--limit-rate', '--max-redirs', '-K', '--config', '--aws-sigv4']);
const IGNORED = new Set(['-s', '--silent', '-S', '--show-error', '-v', '--verbose', '-i', '--include', '-O', '--remote-name', '-f', '--fail', '-#', '--progress-bar', '--http1.1', '--http2', '--http2-prior-knowledge', '--http3', '-N', '--no-buffer', '-o', '--output', '-w', '--write-out', '-c', '--cookie-jar', '--retry', '-g', '--globoff']);

export interface Parsed {
  req: Req;
  notes: string[];
}

export function parseCurl(cmd: string): Parsed {
  const words = shellWords(cmd.trim());
  if (!words.length) throw new Error('Paste a cURL command.');
  if (!/^curl(\.exe)?$/i.test(words[0])) throw new Error('A cURL command starts with “curl”.');
  const req = emptyReq();
  const notes: string[] = [];
  const data: string[] = [];
  let dataKind: 'form' | 'raw' | 'json' = 'form';
  const parts: Part[] = [];
  let method = '';
  let get = false;
  let head = false;
  // Expand -sSL into -s -S -L, and -XPOST into -X POST.
  const args: string[] = [];
  for (const w of words.slice(1)) {
    if (/^-[^-]./.test(w)) {
      for (let j = 1; j < w.length; j++) {
        const f = `-${w[j]}`;
        args.push(f);
        if (WITH_VALUE.has(f)) {
          if (j + 1 < w.length) args.push(w.slice(j + 1));
          break;
        }
      }
    } else args.push(w);
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const val = () => {
      if (i + 1 >= args.length) throw new Error(`${a} needs a value after it.`);
      return args[++i];
    };
    if (!a.startsWith('-') || a === '-') {
      if (!req.url) req.url = a;
      else notes.push(`Only the first address is used; ${a} was left out.`);
      continue;
    }
    switch (a) {
      case '-X':
      case '--request':
        method = val().toUpperCase();
        break;
      case '-H':
      case '--header': {
        const h = val();
        const at = h.indexOf(':');
        if (at > 0) {
          const v = h.slice(at + 1).trim();
          if (v || !h.endsWith(';')) req.headers.push([h.slice(0, at).trim(), v]);
        } else if (h.endsWith(';')) req.headers.push([h.slice(0, -1).trim(), '']);
        break;
      }
      case '-d':
      case '--data':
      case '--data-ascii':
      case '--data-raw':
      case '--data-binary': {
        const v = val();
        if (v.startsWith('@') && a !== '--data-raw') notes.push(`The body comes from the file ${v.slice(1)}; put its contents in instead.`);
        data.push(v);
        if (a === '--data-binary' || a === '--data-raw') dataKind = dataKind === 'json' ? 'json' : 'raw';
        break;
      }
      case '--data-urlencode': {
        const v = val();
        const at = v.indexOf('=');
        data.push(at < 0 ? encodeURIComponent(v) : at === 0 ? encodeURIComponent(v.slice(1)) : `${v.slice(0, at)}=${encodeURIComponent(v.slice(at + 1))}`);
        break;
      }
      case '--json':
        data.push(val());
        dataKind = 'json';
        break;
      case '-F':
      case '--form':
      case '--form-string': {
        const v = val();
        const at = v.indexOf('=');
        const name = v.slice(0, at);
        let rest = v.slice(at + 1);
        let type: string | undefined;
        const t = /;type=([^;]+)/.exec(rest);
        if (t && a !== '--form-string') {
          type = t[1];
          rest = rest.replace(t[0], '');
        }
        if (a !== '--form-string' && rest.startsWith('@')) parts.push({ name, value: '', file: rest.slice(1).replace(/;filename=.*$/, ''), type });
        else if (a !== '--form-string' && rest.startsWith('<')) parts.push({ name, value: '', file: rest.slice(1), type });
        else parts.push({ name, value: rest, type });
        break;
      }
      case '-u':
      case '--user': {
        const v = val();
        const at = v.indexOf(':');
        req.auth = at < 0 ? { user: v, pass: '' } : { user: v.slice(0, at), pass: v.slice(at + 1) };
        break;
      }
      case '--oauth2-bearer':
        req.headers.push(['Authorization', `Bearer ${val()}`]);
        break;
      case '-A':
      case '--user-agent':
        req.headers.push(['User-Agent', val()]);
        break;
      case '-e':
      case '--referer':
        req.headers.push(['Referer', val()]);
        break;
      case '-b':
      case '--cookie': {
        const v = val();
        if (v.includes('=')) req.headers.push(['Cookie', v]);
        else notes.push(`Cookies are read from the file ${v}; add them as a Cookie header instead.`);
        break;
      }
      case '-G':
      case '--get':
        get = true;
        break;
      case '-I':
      case '--head':
        head = true;
        break;
      case '-L':
      case '--location':
        req.follow = true;
        break;
      case '-k':
      case '--insecure':
        req.insecure = true;
        break;
      case '--compressed':
        req.compressed = true;
        break;
      case '-m':
      case '--max-time':
        req.timeout = Number(val());
        break;
      case '--url':
        req.url = val();
        break;
      case '-x':
      case '--proxy':
        notes.push(`It goes through the proxy ${val()}; set that up separately.`);
        break;
      case '-T':
      case '--upload-file':
        notes.push(`It uploads the file ${val()} with PUT; send its contents as the body.`);
        method ||= 'PUT';
        break;
      default:
        if (WITH_VALUE.has(a)) {
          const v = val();
          if (!IGNORED.has(a)) notes.push(`${a} ${v} has no match in the other tools and was left out.`);
        } else if (!IGNORED.has(a)) notes.push(`${a} was left out.`);
    }
  }
  if (!req.url) throw new Error('There’s no address in the command.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(req.url)) req.url = `http://${req.url}`;
  if (get && data.length) {
    req.url += (req.url.includes('?') ? '&' : '?') + data.join('&');
  } else if (parts.length) {
    req.body = { kind: 'multipart', parts };
  } else if (data.length) {
    const text = data.join('&');
    if (dataKind === 'json') {
      if (!hasHeader(req, 'content-type')) req.headers.push(['Content-Type', 'application/json']);
      if (!hasHeader(req, 'accept')) req.headers.push(['Accept', 'application/json']);
    }
    const ct = header(req, 'content-type') ?? '';
    const looksForm = /^[^=&\s{}[\]"]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(text);
    if (!ct && looksForm) req.body = { kind: 'form', fields: text.split('&').map((p) => { const at = p.indexOf('='); const d = (x: string) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch { return x; } }; return [d(p.slice(0, at)), d(p.slice(at + 1))] as [string, string]; }) };
    else {
      req.body = { kind: 'raw', text };
      if (!ct) req.headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
    }
  }
  req.method = method || (head ? 'HEAD' : req.body.kind !== 'none' ? 'POST' : 'GET');
  return { req, notes };
}

// ---- Writing code

export type Target = 'curl' | 'fetch' | 'axios' | 'python' | 'httpie' | 'php' | 'go' | 'powershell';
export const TARGETS: { value: Target; label: string; ext: string }[] = [
  { value: 'curl', label: 'cURL', ext: 'sh' },
  { value: 'fetch', label: 'fetch', ext: 'js' },
  { value: 'axios', label: 'Axios', ext: 'js' },
  { value: 'python', label: 'Python', ext: 'py' },
  { value: 'httpie', label: 'HTTPie', ext: 'sh' },
  { value: 'php', label: 'PHP', ext: 'php' },
  { value: 'go', label: 'Go', ext: 'go' },
  { value: 'powershell', label: 'PowerShell', ext: 'ps1' },
];

export interface CodeOpts {
  /** Shell: one option per line with \ at the ends. */
  multiline: boolean;
  /** cURL: --header instead of -H. */
  long: boolean;
  /** JavaScript: async/await instead of .then(). */
  awaitStyle: boolean;
}

const sh = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const js = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
const py = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
const php = (s: string) => (/[\n\r]/.test(s) ? `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"` : `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);
const go = (s: string) => (!s.includes('`') && /[\n"]/.test(s) ? `\`${s}\`` : JSON.stringify(s));
const ps = (s: string) => `'${s.replace(/'/g, "''")}'`;
const key = (s: string) => (/^[A-Za-z_$][\w$]*$/.test(s) ? s : js(s));

/** The body as a JS/Python object when it is JSON, else undefined. */
function jsonBody(r: Req): unknown {
  if (r.body.kind !== 'raw') return undefined;
  const ct = header(r, 'content-type') ?? '';
  if (!/json/i.test(ct) && !/^\s*[{[]/.test(r.body.text)) return undefined;
  try {
    return JSON.parse(r.body.text);
  } catch {
    return undefined;
  }
}

function jsLiteral(v: unknown, indent: string): string {
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? js(v) : JSON.stringify(v);
  const next = indent + '  ';
  if (Array.isArray(v)) {
    const flat = v.every((x) => x === null || typeof x !== 'object') ? `[${v.map((x) => jsLiteral(x, next)).join(', ')}]` : '';
    if (flat && flat.length < 70) return flat;
    return v.length ? `[\n${v.map((x) => next + jsLiteral(x, next)).join(',\n')}\n${indent}]` : '[]';
  }
  const e = Object.entries(v as object);
  return e.length ? `{\n${e.map(([k, x]) => `${next}${key(k)}: ${jsLiteral(x, next)}`).join(',\n')}\n${indent}}` : '{}';
}
function pyLiteral(v: unknown, indent: string): string {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v !== 'object') return typeof v === 'string' ? py(v) : JSON.stringify(v);
  const next = indent + '    ';
  if (Array.isArray(v)) {
    const flat = v.every((x) => x === null || typeof x !== 'object') ? `[${v.map((x) => pyLiteral(x, next)).join(', ')}]` : '';
    if (flat && flat.length < 70) return flat;
    return v.length ? `[\n${v.map((x) => next + pyLiteral(x, next)).join(',\n')},\n${indent}]` : '[]';
  }
  const e = Object.entries(v as object);
  return e.length ? `{\n${e.map(([k, x]) => `${next}${py(k)}: ${pyLiteral(x, next)}`).join(',\n')},\n${indent}}` : '{}';
}

const formText = (fields: [string, string][]) => fields.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

function curl(r: Req, o: CodeOpts): string {
  const f = (short: string, long: string) => (o.long ? long : short);
  const implied = r.body.kind !== 'none' ? 'POST' : 'GET';
  const verb = r.method === 'HEAD' ? `${f('-I', '--head')} ` : r.method !== implied ? `${f('-X', '--request')} ${r.method} ` : '';
  const bits: string[] = [`curl ${verb}${sh(r.url)}`];
  for (const [k, v] of r.headers) bits.push(`${f('-H', '--header')} ${sh(`${k}: ${v}`)}`);
  if (r.auth) bits.push(`${f('-u', '--user')} ${sh(`${r.auth.user}:${r.auth.pass}`)}`);
  if (r.body.kind === 'raw') bits.push(`--data-raw ${sh(r.body.text)}`);
  if (r.body.kind === 'form') for (const [k, v] of r.body.fields) bits.push(`--data-urlencode ${sh(`${k}=${v}`)}`);
  if (r.body.kind === 'multipart') for (const p of r.body.parts) bits.push(`${f('-F', '--form')} ${sh(`${p.name}=${p.file ? `@${p.file}` : p.value}${p.type ? `;type=${p.type}` : ''}`)}`);
  if (r.follow) bits.push(f('-L', '--location'));
  if (r.compressed) bits.push('--compressed');
  if (r.insecure) bits.push(f('-k', '--insecure'));
  if (r.timeout) bits.push(`${f('-m', '--max-time')} ${r.timeout}`);
  return o.multiline && bits.length > 1 ? bits.join(' \\\n  ') : bits.join(' ');
}

function httpie(r: Req, o: CodeOpts): string {
  const bits: string[] = ['http'];
  const json = jsonBody(r);
  const flat = !!json && typeof json === 'object' && !Array.isArray(json);
  if (r.body.kind === 'form') bits.push('--form');
  if (r.body.kind === 'multipart') bits.push('--multipart');
  if (r.follow) bits.push('--follow');
  if (r.insecure) bits.push('--verify=no');
  if (r.timeout) bits.push(`--timeout=${r.timeout}`);
  if (r.auth) bits.push(`--auth ${sh(`${r.auth.user}:${r.auth.pass}`)}`);
  const implied = r.body.kind !== 'none' ? 'POST' : 'GET';
  if (r.method !== implied || (r.body.kind === 'raw' && !flat)) bits.push(r.method);
  bits.push(sh(r.url));
  for (const [k, v] of r.headers) {
    if (flat && /^(content-type|accept)$/i.test(k) && /json/i.test(v)) continue;
    bits.push(sh(`${k}:${v}`));
  }
  if (r.body.kind === 'form') for (const [k, v] of r.body.fields) bits.push(sh(`${k}=${v}`));
  if (r.body.kind === 'multipart') for (const p of r.body.parts) bits.push(sh(p.file ? `${p.name}@${p.file}` : `${p.name}=${p.value}`));
  let cmd = o.multiline && bits.length > 3 ? bits.join(' \\\n  ') : bits.join(' ');
  if (r.body.kind === 'raw') {
    if (flat) {
      const items = Object.entries(json as Record<string, unknown>).map(([k, v]) => sh(typeof v === 'string' ? `${k}=${v}` : `${k}:=${JSON.stringify(v)}`));
      cmd = o.multiline ? [cmd, ...items].join(' \\\n  ') : [cmd, ...items].join(' ');
    } else cmd = `${o.multiline ? cmd + ' \\\n  ' : cmd + ' '}--raw ${sh(r.body.text)}`;
  }
  return cmd;
}

function fetchCode(r: Req, o: CodeOpts): string {
  const lines: string[] = [];
  const opts: string[] = [];
  const json = jsonBody(r);
  const headers = [...r.headers];
  if (r.auth) headers.push(['Authorization', `__BASIC__`]);
  if (r.method !== 'GET') opts.push(`  method: ${js(r.method)},`);
  if (headers.length) opts.push(`  headers: {\n${headers.map(([k, v]) => `    ${key(k)}: ${v === '__BASIC__' ? `'Basic ' + btoa(${js(`${r.auth!.user}:${r.auth!.pass}`)})` : js(v)},`).join('\n')}\n  },`);
  if (r.body.kind === 'raw') opts.push(json !== undefined ? `  body: JSON.stringify(${jsLiteral(json, '  ')}),` : `  body: ${js(r.body.text)},`);
  if (r.body.kind === 'form') opts.push(`  body: new URLSearchParams({\n${r.body.fields.map(([k, v]) => `    ${key(k)}: ${js(v)},`).join('\n')}\n  }),`);
  if (r.body.kind === 'multipart') {
    lines.push('const form = new FormData();');
    for (const p of r.body.parts) lines.push(p.file ? `form.append(${js(p.name)}, fileInput.files[0]); // ${p.file}` : `form.append(${js(p.name)}, ${js(p.value)});`);
    lines.push('');
    opts.push('  body: form,');
  }
  if (r.follow === false) opts.push(`  redirect: 'manual',`);
  if (r.timeout) opts.push(`  signal: AbortSignal.timeout(${r.timeout * 1000}),`);
  const call = `fetch(${js(r.url)}${opts.length ? `, {\n${opts.join('\n')}\n}` : ''})`;
  const read = /json/i.test(header(r, 'accept') ?? '') || json !== undefined ? 'json' : 'text';
  if (o.awaitStyle) lines.push(`const response = await ${call};`, `const data = await response.${read}();`, 'console.log(response.status, data);');
  else lines.push(`${call}\n  .then((response) => response.${read}())\n  .then((data) => console.log(data))\n  .catch((error) => console.error(error));`);
  if (r.insecure) lines.push('', '// Browsers always check certificates; there is no fetch option to skip it.');
  return lines.join('\n');
}

function axios(r: Req, o: CodeOpts): string {
  const lines: string[] = ["import axios from 'axios';", ''];
  const cfg: string[] = [`  method: ${js(r.method.toLowerCase())},`, `  url: ${js(r.url)},`];
  const json = jsonBody(r);
  const headers = r.headers.filter(([k, v]) => !(json !== undefined && /^content-type$/i.test(k) && /json/i.test(v)));
  if (headers.length) cfg.push(`  headers: {\n${headers.map(([k, v]) => `    ${key(k)}: ${js(v)},`).join('\n')}\n  },`);
  if (r.auth) cfg.push(`  auth: { username: ${js(r.auth.user)}, password: ${js(r.auth.pass)} },`);
  if (r.body.kind === 'raw') cfg.push(`  data: ${json !== undefined ? jsLiteral(json, '  ') : js(r.body.text)},`);
  if (r.body.kind === 'form') cfg.push(`  data: new URLSearchParams({\n${r.body.fields.map(([k, v]) => `    ${key(k)}: ${js(v)},`).join('\n')}\n  }),`);
  if (r.body.kind === 'multipart') {
    lines.push('const form = new FormData();');
    for (const p of r.body.parts) lines.push(p.file ? `form.append(${js(p.name)}, fileInput.files[0]); // ${p.file}` : `form.append(${js(p.name)}, ${js(p.value)});`);
    lines.push('');
    cfg.push('  data: form,');
  }
  if (r.timeout) cfg.push(`  timeout: ${r.timeout * 1000},`);
  if (r.follow === false) cfg.push('  maxRedirects: 0,');
  const call = `axios({\n${cfg.join('\n')}\n})`;
  if (o.awaitStyle) lines.push(`const response = await ${call};`, 'console.log(response.status, response.data);');
  else lines.push(`${call}\n  .then((response) => console.log(response.data))\n  .catch((error) => console.error(error));`);
  return lines.join('\n');
}

function python(r: Req): string {
  const lines = ['import requests', ''];
  const args: string[] = [py(r.url)];
  const json = jsonBody(r);
  const headers = r.headers.filter(([k, v]) => !(json !== undefined && /^content-type$/i.test(k) && /json/i.test(v)));
  if (headers.length) lines.push(`headers = {\n${headers.map(([k, v]) => `    ${py(k)}: ${py(v)},`).join('\n')}\n}`, '');
  if (headers.length) args.push('headers=headers');
  if (r.body.kind === 'raw') {
    if (json !== undefined) {
      lines.push(`payload = ${pyLiteral(json, '')}`, '');
      args.push('json=payload');
    } else {
      lines.push(`data = ${py(r.body.text)}`, '');
      args.push('data=data');
    }
  }
  if (r.body.kind === 'form') {
    lines.push(`data = {\n${r.body.fields.map(([k, v]) => `    ${py(k)}: ${py(v)},`).join('\n')}\n}`, '');
    args.push('data=data');
  }
  if (r.body.kind === 'multipart') {
    const files = r.body.parts.filter((p) => p.file);
    const vals = r.body.parts.filter((p) => !p.file);
    if (vals.length) {
      lines.push(`data = {\n${vals.map((p) => `    ${py(p.name)}: ${py(p.value)},`).join('\n')}\n}`);
      args.push('data=data');
    }
    if (files.length) {
      lines.push(`files = {\n${files.map((p) => `    ${py(p.name)}: open(${py(p.file!)}, 'rb'),`).join('\n')}\n}`);
      args.push('files=files');
    }
    lines.push('');
  }
  if (r.auth) args.push(`auth=(${py(r.auth.user)}, ${py(r.auth.pass)})`);
  if (r.insecure) args.push('verify=False');
  if (r.timeout) args.push(`timeout=${r.timeout}`);
  if (r.follow === false || (r.method === 'HEAD' && r.follow)) args.push(`allow_redirects=${r.follow ? 'True' : 'False'}`);
  const fn = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(r.method) ? r.method.toLowerCase() : null;
  const call = fn ? `requests.${fn}(${args.join(', ')})` : `requests.request(${py(r.method)}, ${args.join(', ')})`;
  lines.push(`response = ${call.length > 90 ? call.replace(/\((.*)\)$/, (_, a) => `(\n    ${a.split(', ').join(',\n    ')},\n)`) : call}`, '', 'print(response.status_code)', `print(response.${/json/i.test(header(r, 'accept') ?? '') ? 'json()' : 'text'})`);
  return lines.join('\n');
}

function phpCode(r: Req): string {
  const L = ['<?php', '', `$ch = curl_init(${php(r.url)});`, '', 'curl_setopt_array($ch, ['];
  L.push('    CURLOPT_RETURNTRANSFER => true,');
  if (r.method !== 'GET') L.push(`    CURLOPT_CUSTOMREQUEST => ${php(r.method)},`);
  if (r.headers.length) L.push(`    CURLOPT_HTTPHEADER => [\n${r.headers.map(([k, v]) => `        ${php(`${k}: ${v}`)},`).join('\n')}\n    ],`);
  if (r.auth) L.push(`    CURLOPT_USERPWD => ${php(`${r.auth.user}:${r.auth.pass}`)},`);
  if (r.body.kind === 'raw') L.push(`    CURLOPT_POSTFIELDS => ${php(r.body.text)},`);
  if (r.body.kind === 'form') L.push(`    CURLOPT_POSTFIELDS => http_build_query([\n${r.body.fields.map(([k, v]) => `        ${php(k)} => ${php(v)},`).join('\n')}\n    ]),`);
  if (r.body.kind === 'multipart') L.push(`    CURLOPT_POSTFIELDS => [\n${r.body.parts.map((p) => `        ${php(p.name)} => ${p.file ? `new CURLFile(${php(p.file)})` : php(p.value)},`).join('\n')}\n    ],`);
  if (r.follow) L.push('    CURLOPT_FOLLOWLOCATION => true,');
  if (r.insecure) L.push('    CURLOPT_SSL_VERIFYPEER => false,', '    CURLOPT_SSL_VERIFYHOST => 0,');
  if (r.compressed) L.push("    CURLOPT_ENCODING => '',");
  if (r.timeout) L.push(`    CURLOPT_TIMEOUT => ${r.timeout},`);
  L.push(']);', '', '$response = curl_exec($ch);', '$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);', 'curl_close($ch);', '', 'echo $status, PHP_EOL, $response;');
  return L.join('\n');
}

function goCode(r: Req): string {
  const imports = new Set(['fmt', 'io', 'net/http']);
  const L: string[] = [];
  let body = 'nil';
  if (r.body.kind === 'raw') {
    imports.add('strings');
    body = `strings.NewReader(${go(r.body.text)})`;
  } else if (r.body.kind === 'form') {
    imports.add('strings');
    imports.add('net/url');
    L.push('\tform := url.Values{}');
    for (const [k, v] of r.body.fields) L.push(`\tform.Add(${go(k)}, ${go(v)})`);
    body = 'strings.NewReader(form.Encode())';
  } else if (r.body.kind === 'multipart') {
    imports.add('bytes');
    imports.add('mime/multipart');
    L.push('\tvar buf bytes.Buffer', '\tw := multipart.NewWriter(&buf)');
    for (const p of r.body.parts) {
      if (p.file) {
        imports.add('os');
        L.push(`\tif f, err := os.Open(${go(p.file)}); err == nil {`, `\t\tpart, _ := w.CreateFormFile(${go(p.name)}, f.Name())`, '\t\tio.Copy(part, f)', '\t\tf.Close()', '\t}');
      } else L.push(`\tw.WriteField(${go(p.name)}, ${go(p.value)})`);
    }
    L.push('\tw.Close()');
    body = '&buf';
  }
  L.push(`\treq, err := http.NewRequest(${go(r.method)}, ${go(r.url)}, ${body})`, '\tif err != nil {', '\t\tpanic(err)', '\t}');
  for (const [k, v] of r.headers) L.push(`\treq.Header.Set(${go(k)}, ${go(v)})`);
  if (r.body.kind === 'multipart') L.push('\treq.Header.Set("Content-Type", w.FormDataContentType())');
  if (r.body.kind === 'form' && !hasHeader(r, 'content-type')) L.push('\treq.Header.Set("Content-Type", "application/x-www-form-urlencoded")');
  if (r.auth) L.push(`\treq.SetBasicAuth(${go(r.auth.user)}, ${go(r.auth.pass)})`);
  const client: string[] = [];
  if (r.timeout) {
    imports.add('time');
    client.push(`Timeout: ${r.timeout} * time.Second`);
  }
  if (r.insecure) {
    imports.add('crypto/tls');
    client.push('Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}');
  }
  L.push('', `\tclient := &http.Client{${client.join(', ')}}`, '\tresp, err := client.Do(req)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer resp.Body.Close()', '', '\tdata, _ := io.ReadAll(resp.Body)', '\tfmt.Println(resp.Status)', '\tfmt.Println(string(data))');
  return `package main\n\nimport (\n${[...imports].sort().map((i) => `\t"${i}"`).join('\n')}\n)\n\nfunc main() {\n${L.join('\n')}\n}`;
}

function powershell(r: Req): string {
  const L: string[] = [];
  const args: string[] = [`-Uri ${ps(r.url)}`, `-Method ${r.method.charAt(0) + r.method.slice(1).toLowerCase()}`];
  const headers = r.headers.filter(([k]) => !/^content-type$/i.test(k));
  const ct = header(r, 'content-type');
  if (r.auth) headers.push(['Authorization', `__BASIC__`]);
  if (headers.length) {
    L.push(`$headers = @{\n${headers.map(([k, v]) => `    ${ps(k)} = ${v === '__BASIC__' ? `'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(${ps(`${r.auth!.user}:${r.auth!.pass}`)}))` : ps(v)}`).join('\n')}\n}`);
    args.push('-Headers $headers');
  }
  if (ct && r.body.kind !== 'multipart') args.push(`-ContentType ${ps(ct)}`);
  if (r.body.kind === 'raw') {
    L.push(`$body = ${/\n/.test(r.body.text) ? `@'\n${r.body.text}\n'@` : ps(r.body.text)}`);
    args.push('-Body $body');
  }
  if (r.body.kind === 'form') {
    L.push(`$body = @{\n${r.body.fields.map(([k, v]) => `    ${ps(k)} = ${ps(v)}`).join('\n')}\n}`);
    args.push('-Body $body');
  }
  if (r.body.kind === 'multipart') {
    L.push(`$form = @{\n${r.body.parts.map((p) => `    ${ps(p.name)} = ${p.file ? `Get-Item -Path ${ps(p.file)}` : ps(p.value)}`).join('\n')}\n}`);
    args.push('-Form $form');
  }
  if (r.insecure) args.push('-SkipCertificateCheck');
  if (r.timeout) args.push(`-TimeoutSec ${r.timeout}`);
  if (r.follow === false) args.push('-MaximumRedirection 0');
  if (L.length) L.push('');
  L.push(`$response = Invoke-RestMethod ${args.join(' `\n    ')}`, '$response');
  return L.join('\n');
}

export function toCode(r: Req, t: Target, o: CodeOpts): string {
  switch (t) {
    case 'curl':
      return curl(r, o);
    case 'httpie':
      return httpie(r, o);
    case 'fetch':
      return fetchCode(r, o);
    case 'axios':
      return axios(r, o);
    case 'python':
      return python(r);
    case 'php':
      return phpCode(r);
    case 'go':
      return goCode(r);
    case 'powershell':
      return powershell(r);
  }
}

export { formText };
