// Read any GitHub address (web, clone, raw, API, Pages, gist, jsDelivr) and write the related ones.

export type GhKind = 'user' | 'repo' | 'file' | 'folder' | 'commit' | 'commits' | 'pull' | 'issue' | 'release' | 'releases' | 'compare' | 'run' | 'discussion' | 'gist' | 'pages' | 'wiki' | 'other';

export interface GhInfo {
  kind: GhKind;
  owner: string;
  repo?: string;
  ref?: string;
  path?: string;
  lines?: [number, number?];
  number?: number;
  sha?: string;
  compare?: [string, string];
  gist?: string;
  /** Where it was read from: web, ssh, raw, api… */
  source: string;
  notes: string[];
}

export const KIND_NAME: Record<GhKind, string> = {
  user: 'Person or organisation',
  repo: 'Repository',
  file: 'File',
  folder: 'Folder',
  commit: 'Commit',
  commits: 'Commit history',
  pull: 'Pull request',
  issue: 'Issue',
  release: 'Release',
  releases: 'Releases',
  compare: 'Comparison',
  run: 'Actions run',
  discussion: 'Discussion',
  gist: 'Gist',
  pages: 'GitHub Pages site',
  wiki: 'Wiki',
  other: 'Repository page',
};

const SHA = /^[0-9a-f]{7,40}$/i;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

function lines(hash: string): [number, number?] | undefined {
  const m = /^#L(\d+)(?:C\d+)?(?:-L(\d+)(?:C\d+)?)?$/.exec(hash);
  return m ? [Number(m[1]), m[2] ? Number(m[2]) : undefined] : undefined;
}

function refPath(rest: string[], info: GhInfo) {
  if (!rest.length) return;
  // raw and codeload may spell the branch as refs/heads/x
  if (rest[0] === 'refs' && (rest[1] === 'heads' || rest[1] === 'tags') && rest.length > 2) {
    info.ref = rest[2];
    info.path = rest.slice(3).join('/') || undefined;
  } else {
    info.ref = rest[0];
    info.path = rest.slice(1).join('/') || undefined;
  }
  if (info.path && !SHA.test(info.ref) && !/^(main|master|develop|dev|trunk|next|canary|stable|gh-pages|v?\d+(\.\d+)*)$/i.test(info.ref)) info.notes.push(`Read “${info.ref}” as the branch. If the branch name has a slash in it, part of the path is really the branch.`);
}

export function parseGithub(input: string): GhInfo {
  let t = input.trim().replace(/^<|>$/g, '');
  if (!t) throw new Error('Paste a GitHub address.');
  const info: GhInfo = { kind: 'repo', owner: '', source: 'web', notes: [] };
  // ssh / scp style
  let m = /^(?:ssh:\/\/)?git@github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(t);
  if (m) return { ...info, owner: m[1], repo: m[2], source: 'ssh' };
  m = /^git:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(t);
  if (m) return { ...info, owner: m[1], repo: m[2], source: 'git' };
  // owner/repo shorthand
  m = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(t);
  if (m) return { ...info, owner: m[1], repo: m[2].replace(/\.git$/, ''), source: 'short' };
  if (!/^[a-z]+:\/\//i.test(t)) t = 'https://' + t;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    throw new Error('That isn’t a web address.');
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const seg = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const hash = u.hash;
  if (host === 'raw.githubusercontent.com') {
    if (seg.length < 3) throw new Error('A raw address needs owner, repository and branch.');
    Object.assign(info, { owner: seg[0], repo: seg[1], kind: 'file', source: 'raw' });
    refPath(seg.slice(2), info);
    return info;
  }
  if (host === 'gist.github.com' || host === 'gist.githubusercontent.com') {
    const id = seg.find((s) => /^[0-9a-f]{20,32}$/i.test(s));
    if (!id) throw new Error('Couldn’t find the gist ID.');
    return { ...info, kind: 'gist', owner: seg[0] === id ? '' : seg[0], gist: id, source: host.startsWith('gist.githubusercontent') ? 'raw' : 'web' };
  }
  if (host.endsWith('.github.io')) {
    const owner = host.slice(0, -'.github.io'.length);
    const repo = seg[0] ?? `${owner}.github.io`;
    if (seg.length) info.notes.push(`Pages sites can also live at the root (${owner}.github.io). If “${seg[0]}” is a page, the repository is ${owner}.github.io.`);
    return { ...info, kind: 'pages', owner, repo, path: seg.slice(1).join('/') || undefined, source: 'pages' };
  }
  if (host === 'api.github.com') {
    if (seg[0] === 'repos' && seg.length >= 3) {
      Object.assign(info, { owner: seg[1], repo: seg[2], source: 'api' });
      const r = seg.slice(3);
      if (r[0] === 'contents') Object.assign(info, { kind: 'file', path: r.slice(1).join('/'), ref: u.searchParams.get('ref') ?? undefined });
      else if (r[0] === 'pulls' && r[1]) Object.assign(info, { kind: 'pull', number: Number(r[1]) });
      else if (r[0] === 'issues' && r[1]) Object.assign(info, { kind: 'issue', number: Number(r[1]) });
      else if (r[0] === 'commits' && r[1]) Object.assign(info, { kind: 'commit', sha: r[1] });
      return info;
    }
    if (seg[0] === 'users' && seg[1]) return { ...info, kind: 'user', owner: seg[1], source: 'api' };
    throw new Error('That API address isn’t about a repository.');
  }
  if (host === 'codeload.github.com' && seg.length >= 3) {
    Object.assign(info, { owner: seg[0], repo: seg[1], source: 'zip' });
    refPath(seg.slice(3), info);
    return info;
  }
  if (host === 'cdn.jsdelivr.net' && seg[0] === 'gh' && seg.length >= 3) {
    const [repo, ref] = seg[2].split('@');
    return { ...info, owner: seg[1], repo, ref, path: seg.slice(3).join('/') || undefined, kind: seg.length > 3 ? 'file' : 'repo', source: 'jsdelivr' };
  }
  if (host !== 'github.com') throw new Error(`${host} isn’t a GitHub address.`);
  if (!seg.length) throw new Error('That’s the GitHub home page, not a repository.');
  info.owner = seg[0];
  if (seg.length === 1) {
    info.kind = 'user';
    if (!NAME.test(seg[0])) info.notes.push('That doesn’t look like a GitHub user name.');
    return info;
  }
  info.repo = seg[1].replace(/\.git$/, '');
  const [what, ...rest] = seg.slice(2);
  switch (what) {
    case undefined:
      info.kind = 'repo';
      break;
    case 'blob':
    case 'raw':
    case 'blame':
      info.kind = 'file';
      refPath(rest, info);
      info.lines = lines(hash);
      break;
    case 'tree':
      info.kind = 'folder';
      refPath(rest, info);
      if (!info.path) info.kind = 'repo';
      break;
    case 'commit':
      info.kind = 'commit';
      info.sha = rest[0];
      break;
    case 'commits':
      info.kind = 'commits';
      refPath(rest, info);
      break;
    case 'pull':
    case 'pulls':
      info.kind = rest[0] ? 'pull' : 'other';
      if (rest[0]) info.number = Number(rest[0]);
      break;
    case 'issues':
      info.kind = rest[0] && /^\d+$/.test(rest[0]) ? 'issue' : 'other';
      if (info.kind === 'issue') info.number = Number(rest[0]);
      break;
    case 'discussions':
      info.kind = rest[0] ? 'discussion' : 'other';
      if (rest[0]) info.number = Number(rest[0]);
      break;
    case 'releases':
      if (rest[0] === 'tag' && rest[1]) Object.assign(info, { kind: 'release', ref: rest.slice(1).join('/') });
      else if (rest[0] === 'download' && rest[1]) Object.assign(info, { kind: 'release', ref: rest[1], path: rest.slice(2).join('/') });
      else info.kind = 'releases';
      break;
    case 'compare': {
      const spec = rest.join('/');
      const [a, b] = spec.includes('...') ? spec.split('...') : spec.split('..');
      if (b !== undefined) Object.assign(info, { kind: 'compare', compare: [a, b] });
      else Object.assign(info, { kind: 'compare', compare: ['default branch', a] });
      break;
    }
    case 'actions':
      if (rest[0] === 'runs' && rest[1]) Object.assign(info, { kind: 'run', number: Number(rest[1]) });
      else info.kind = 'other';
      break;
    case 'wiki':
      info.kind = 'wiki';
      info.path = rest.join('/') || undefined;
      break;
    case 'archive': {
      const file = rest.join('/').replace(/\.(zip|tar\.gz)$/, '');
      info.ref = file.replace(/^refs\/(heads|tags)\//, '');
      info.source = 'zip';
      break;
    }
    default:
      info.kind = 'other';
  }
  if (info.ref && SHA.test(info.ref) && info.ref.length === 40) info.sha = info.ref;
  return info;
}

export interface GhLink {
  id: string;
  label: string;
  value: string;
}

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');

export function ghLinks(g: GhInfo): GhLink[] {
  const out: GhLink[] = [];
  const add = (id: string, label: string, value: string | false | undefined) => value && out.push({ id, label, value });
  if (g.kind === 'gist') {
    add('web', 'Gist page', `https://gist.github.com/${g.owner ? g.owner + '/' : ''}${g.gist}`);
    add('clone', 'Clone', `git clone https://gist.github.com/${g.gist}.git`);
    add('embed', 'Embed', `<script src="https://gist.github.com/${g.owner ? g.owner + '/' : ''}${g.gist}.js"></script>`);
    add('api', 'API', `https://api.github.com/gists/${g.gist}`);
    return out;
  }
  if (!g.repo) {
    add('profile', 'Profile', `https://github.com/${g.owner}`);
    add('repos', 'Repositories', `https://github.com/${g.owner}?tab=repositories`);
    add('api', 'API', `https://api.github.com/users/${g.owner}`);
    add('avatar', 'Avatar image', `https://github.com/${g.owner}.png`);
    return out;
  }
  const base = `https://github.com/${g.owner}/${g.repo}`;
  const ref = g.ref ?? 'HEAD';
  const path = g.path ? enc(g.path) : '';
  const L = g.lines ? `#L${g.lines[0]}${g.lines[1] ? `-L${g.lines[1]}` : ''}` : '';
  add('repo', 'Repository', base);
  if (g.kind === 'file' && path) {
    add('page', 'File page', `${base}/blob/${ref}/${path}${L}`);
    add('raw', 'Raw file', `https://raw.githubusercontent.com/${g.owner}/${g.repo}/${ref}/${path}`);
    add('blame', 'Blame', `${base}/blame/${ref}/${path}${L}`);
    add('history', 'History', `${base}/commits/${ref}/${path}`);
    add('cdn', 'jsDelivr', `https://cdn.jsdelivr.net/gh/${g.owner}/${g.repo}${g.ref ? `@${g.ref}` : ''}/${path}`);
    add('apifile', 'API', `https://api.github.com/repos/${g.owner}/${g.repo}/contents/${path}${g.ref ? `?ref=${encodeURIComponent(g.ref)}` : ''}`);
  }
  if (g.kind === 'folder' && path) add('page', 'Folder page', `${base}/tree/${ref}/${path}`);
  if (g.kind === 'commit' && g.sha) {
    add('page', 'Commit', `${base}/commit/${g.sha}`);
    add('patch', 'Patch', `${base}/commit/${g.sha}.patch`);
    add('diff', 'Diff', `${base}/commit/${g.sha}.diff`);
    add('browse', 'Files at this commit', `${base}/tree/${g.sha}`);
  }
  if (g.kind === 'pull' && g.number) {
    add('page', 'Pull request', `${base}/pull/${g.number}`);
    add('files', 'Changed files', `${base}/pull/${g.number}/files`);
    add('patch', 'Patch', `${base}/pull/${g.number}.patch`);
    add('checkout', 'Check out locally', `gh pr checkout ${g.number} -R ${g.owner}/${g.repo}`);
    add('fetch', 'Fetch with git', `git fetch origin pull/${g.number}/head:pr-${g.number}`);
  }
  if (g.kind === 'issue' && g.number) add('page', 'Issue', `${base}/issues/${g.number}`);
  if (g.kind === 'release' && g.ref) add('page', 'Release', `${base}/releases/tag/${g.ref}`);
  if (g.kind === 'compare' && g.compare) add('page', 'Comparison', `${base}/compare/${g.compare[0] === 'default branch' ? '' : g.compare[0] + '...'}${g.compare[1]}`);
  if (g.kind === 'pages') add('site', 'Pages site', `https://${g.owner}.github.io/${g.repo === `${g.owner}.github.io` ? '' : g.repo + '/'}`);
  add('https', 'Clone (HTTPS)', `git clone ${base}.git`);
  add('ssh', 'Clone (SSH)', `git clone git@github.com:${g.owner}/${g.repo}.git`);
  add('gh', 'Clone (GitHub CLI)', `gh repo clone ${g.owner}/${g.repo}`);
  add('zip', 'Download ZIP', g.ref ? `${base}/archive/${g.ref}.zip` : `${base}/archive/HEAD.zip`);
  add('api', 'API', `https://api.github.com/repos/${g.owner}/${g.repo}`);
  return out;
}
