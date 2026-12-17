import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const branch = 'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9';
const tag = 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 7.5h.01';
const book = 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h6';

const tools: Record<string, ReadyInfo> = {
  'git-command-reference': t('git-command-reference', 'Everyday git by what you want to do: save, branch, share, undo, stash and dig through history. Fill in your branch and file names and copy.', book),
  'gitignore-generator': t('gitignore-generator', 'Build a .gitignore from 34 templates for languages, frameworks, editors and systems, then test paths to see which rule ignores them.', 'M4 4h16v16H4zM8 9h8M8 13h5'),
  'conventional-commit-builder': t('conventional-commit-builder', 'Write a Conventional Commits message with type, scope, body and footers, or paste one to check it. Shows which release it calls for.', branch),
  'git-branch-name-generator': t('git-branch-name-generator', 'Turn a ticket and a sentence into a clean branch name like feature/proj-142-magic-link-sign-in, one or many at once.', branch),
  'semver-calculator': t('semver-calculator', 'Bump a version every way npm can, see what a range like ^1.2.3 allows and which versions fit, or sort a list of versions.', tag),
  'semver-parser': t('semver-parser', 'Check a version against Semantic Versioning, split it into parts, and see which of two versions is newer and why.', tag),
  'github-url-parser': t('github-url-parser', 'Read any GitHub address: web, SSH, raw, API, Pages or gist. Get the owner, repo, branch and path, plus raw, blame, clone and CDN links.', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
};

export default tools;
