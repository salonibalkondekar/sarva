// Syntax colouring with Shiki (VS Code's grammars), loaded only when a page asks for it.
import type { HighlighterCore, ThemedToken } from 'shiki/core';

type Loader = () => Promise<{ default: unknown }>;

export const LANGS: { id: string; name: string; load: Loader }[] = [
  { id: 'javascript', name: 'JavaScript', load: () => import('shiki/langs/javascript.mjs') },
  { id: 'typescript', name: 'TypeScript', load: () => import('shiki/langs/typescript.mjs') },
  { id: 'tsx', name: 'TSX / JSX', load: () => import('shiki/langs/tsx.mjs') },
  { id: 'python', name: 'Python', load: () => import('shiki/langs/python.mjs') },
  { id: 'html', name: 'HTML', load: () => import('shiki/langs/html.mjs') },
  { id: 'css', name: 'CSS', load: () => import('shiki/langs/css.mjs') },
  { id: 'json', name: 'JSON', load: () => import('shiki/langs/json.mjs') },
  { id: 'shellscript', name: 'Shell', load: () => import('shiki/langs/shellscript.mjs') },
  { id: 'sql', name: 'SQL', load: () => import('shiki/langs/sql.mjs') },
  { id: 'go', name: 'Go', load: () => import('shiki/langs/go.mjs') },
  { id: 'rust', name: 'Rust', load: () => import('shiki/langs/rust.mjs') },
  { id: 'java', name: 'Java', load: () => import('shiki/langs/java.mjs') },
  { id: 'kotlin', name: 'Kotlin', load: () => import('shiki/langs/kotlin.mjs') },
  { id: 'swift', name: 'Swift', load: () => import('shiki/langs/swift.mjs') },
  { id: 'c', name: 'C', load: () => import('shiki/langs/c.mjs') },
  { id: 'cpp', name: 'C++', load: () => import('shiki/langs/cpp.mjs') },
  { id: 'csharp', name: 'C#', load: () => import('shiki/langs/csharp.mjs') },
  { id: 'php', name: 'PHP', load: () => import('shiki/langs/php.mjs') },
  { id: 'ruby', name: 'Ruby', load: () => import('shiki/langs/ruby.mjs') },
  { id: 'yaml', name: 'YAML', load: () => import('shiki/langs/yaml.mjs') },
  { id: 'markdown', name: 'Markdown', load: () => import('shiki/langs/markdown.mjs') },
  { id: 'dockerfile', name: 'Dockerfile', load: () => import('shiki/langs/dockerfile.mjs') },
  { id: 'text', name: 'Plain text', load: async () => ({ default: [] }) },
];

export const THEMES: { id: string; name: string; dark: boolean; load: Loader }[] = [
  { id: 'github-dark', name: 'GitHub Dark', dark: true, load: () => import('shiki/themes/github-dark.mjs') },
  { id: 'one-dark-pro', name: 'One Dark', dark: true, load: () => import('shiki/themes/one-dark-pro.mjs') },
  { id: 'dracula', name: 'Dracula', dark: true, load: () => import('shiki/themes/dracula.mjs') },
  { id: 'nord', name: 'Nord', dark: true, load: () => import('shiki/themes/nord.mjs') },
  { id: 'catppuccin-mocha', name: 'Mocha', dark: true, load: () => import('shiki/themes/catppuccin-mocha.mjs') },
  { id: 'vitesse-dark', name: 'Vitesse', dark: true, load: () => import('shiki/themes/vitesse-dark.mjs') },
  { id: 'github-light', name: 'GitHub Light', dark: false, load: () => import('shiki/themes/github-light.mjs') },
  { id: 'solarized-light', name: 'Solarized', dark: false, load: () => import('shiki/themes/solarized-light.mjs') },
  { id: 'min-light', name: 'Min Light', dark: false, load: () => import('shiki/themes/min-light.mjs') },
];

let core: Promise<HighlighterCore> | null = null;
const loaded = new Set<string>();

async function highlighter() {
  core ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('shiki/core'), import('shiki/engine/javascript')]);
    return createHighlighterCore({ themes: [], langs: [], engine: createJavaScriptRegexEngine() });
  })();
  return core;
}

export interface Colored {
  lines: ThemedToken[][];
  fg: string;
  bg: string;
}

export async function colorize(code: string, lang: string, theme: string): Promise<Colored> {
  const h = await highlighter();
  const L = LANGS.find((l) => l.id === lang) ?? LANGS[LANGS.length - 1];
  const T = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  if (L.id !== 'text' && !loaded.has('l:' + L.id)) {
    await h.loadLanguage((await L.load()).default as never);
    loaded.add('l:' + L.id);
  }
  if (!loaded.has('t:' + T.id)) {
    await h.loadTheme((await T.load()).default as never);
    loaded.add('t:' + T.id);
  }
  const r = h.codeToTokens(code, { lang: L.id === 'text' ? 'text' : L.id, theme: T.id });
  return { lines: r.tokens, fg: r.fg ?? '#ddd', bg: r.bg ?? '#111' };
}

/** A best guess at the language, from tell-tale bits of syntax. */
export function guessLang(code: string): string {
  const t = code.trim();
  if (!t) return 'javascript';
  if (/^\s*[[{]/.test(t)) {
    try {
      JSON.parse(t);
      return 'json';
    } catch {
      /* not JSON */
    }
  }
  if (/^<!doctype html|^<(html|head|body|div|section|p|span|ul|main|template)\b/i.test(t)) return 'html';
  if (/^<\?php/.test(t)) return 'php';
  if (/^#!.*\b(ba|z)?sh\b/.test(t) || /^\s*(sudo |apt |brew |npm |git |cd |echo |export \w+=)/m.test(t)) return 'shellscript';
  if (/^FROM\s+\S+/m.test(t) && /^(RUN|COPY|CMD|ENTRYPOINT|WORKDIR)\s/m.test(t)) return 'dockerfile';
  if (/^\s*(SELECT|INSERT INTO|CREATE TABLE|UPDATE \w+ SET|DELETE FROM|WITH \w+ AS)\b/im.test(t)) return 'sql';
  if (/^package \w+/m.test(t) && /\bfunc\b/.test(t)) return 'go';
  if (/\bfn \w+\s*\(|\blet mut\b|\bimpl\b.*\{|use std::/.test(t)) return 'rust';
  if (/^\s*(def |class \w+(\(.*\))?:|import \w+$|from \w+ import)/m.test(t) && !/[;{}]\s*$/m.test(t)) return 'python';
  if (/\bpublic (static )?(void|class)\b|System\.out\.print/.test(t)) return /\bConsole\.Write|namespace \w+|using System/.test(t) ? 'csharp' : 'java';
  if (/using System|Console\.Write|namespace \w+\s*\{?/.test(t)) return 'csharp';
  if (/#include\s*</.test(t)) return /\bstd::|\bclass\b|cout\s*<</.test(t) ? 'cpp' : 'c';
  if (/\bfun \w+\(|\bval \w+\s*=/.test(t)) return 'kotlin';
  if (/\bfunc \w+\(|\bguard let\b|import SwiftUI|import Foundation/.test(t)) return 'swift';
  if (/^\s*(def |end$|puts |require ['"])/m.test(t)) return 'ruby';
  if (/^[\w-]+:\s*(\S.*)?$/m.test(t) && !/[;{}()]/.test(t)) return 'yaml';
  if (/^#{1,6} \S|^\s*[-*] \S|\[[^\]]+\]\([^)]+\)/m.test(t) && !/[;{}]/.test(t)) return 'markdown';
  const jsy = /\b(function|const|let|var|return|=>|import|export|class)\b|=>/.test(t);
  if (!jsy && /^\s*[.#@:*a-z][^{()=;]*\{\s*$/im.test(t) && /^\s*[a-z-]+\s*:\s*[^;]+;\s*$/m.test(t)) return 'css';
  if (/<[A-Z]\w*[\s/>]|return\s*\(\s*</.test(t)) return 'tsx';
  if (/:\s*(string|number|boolean|void)\b|\binterface \w+|\btype \w+\s*=|<\w+>\(/.test(t)) return 'typescript';
  return 'javascript';
}
