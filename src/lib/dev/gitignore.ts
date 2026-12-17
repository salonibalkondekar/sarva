// .gitignore templates (written for Sarva) and a matcher that follows git's own rules.

export interface Template {
  id: string;
  name: string;
  kind: 'Language' | 'Framework' | 'Editor' | 'System' | 'Tool';
  lines: string[];
}

export const TEMPLATES: Template[] = [
  { id: 'node', name: 'Node', kind: 'Language', lines: ['node_modules/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*', '.npm/', '.yarn/*', '!.yarn/releases', '!.yarn/plugins', '.pnp.*', 'coverage/', '.nyc_output/', '*.tsbuildinfo', '.eslintcache'] },
  { id: 'python', name: 'Python', kind: 'Language', lines: ['__pycache__/', '*.py[cod]', '*.so', '.venv/', 'venv/', 'env/', 'build/', 'dist/', '*.egg-info/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.coverage', 'htmlcov/', '.tox/'] },
  { id: 'java', name: 'Java', kind: 'Language', lines: ['*.class', '*.jar', '*.war', '*.ear', 'hs_err_pid*', 'target/', '.gradle/', 'build/', '!gradle/wrapper/gradle-wrapper.jar', 'out/'] },
  { id: 'go', name: 'Go', kind: 'Language', lines: ['*.exe', '*.test', '*.out', 'vendor/', 'go.work', 'go.work.sum', 'bin/'] },
  { id: 'rust', name: 'Rust', kind: 'Language', lines: ['target/', '**/*.rs.bk', '*.pdb'] },
  { id: 'ruby', name: 'Ruby', kind: 'Language', lines: ['*.gem', '.bundle/', 'vendor/bundle/', 'coverage/', '.byebug_history', 'tmp/', 'log/*.log'] },
  { id: 'php', name: 'PHP', kind: 'Language', lines: ['vendor/', 'composer.phar', '.phpunit.result.cache', '.php-cs-fixer.cache'] },
  { id: 'dotnet', name: '.NET', kind: 'Language', lines: ['bin/', 'obj/', '*.user', '*.suo', '*.userprefs', '.vs/', 'TestResults/', '*.nupkg', 'packages/'] },
  { id: 'c', name: 'C / C++', kind: 'Language', lines: ['*.o', '*.obj', '*.a', '*.lib', '*.so', '*.dylib', '*.dll', '*.exe', '*.out', 'build/', 'cmake-build-*/', 'CMakeCache.txt', 'CMakeFiles/', 'compile_commands.json'] },
  { id: 'swift', name: 'Swift / Xcode', kind: 'Language', lines: ['DerivedData/', '*.xcuserstate', 'xcuserdata/', '*.xcscmblueprint', '.build/', '.swiftpm/', 'Pods/', '*.ipa', '*.dSYM.zip', '*.dSYM'] },
  { id: 'dart', name: 'Dart / Flutter', kind: 'Language', lines: ['.dart_tool/', '.packages', 'build/', '.flutter-plugins', '.flutter-plugins-dependencies', '*.iml'] },
  { id: 'react', name: 'React / Vite', kind: 'Framework', lines: ['node_modules/', 'dist/', 'dist-ssr/', '*.local', '.vite/'] },
  { id: 'next', name: 'Next.js', kind: 'Framework', lines: ['node_modules/', '.next/', 'out/', 'next-env.d.ts', '.vercel/'] },
  { id: 'astro', name: 'Astro', kind: 'Framework', lines: ['node_modules/', 'dist/', '.astro/'] },
  { id: 'nuxt', name: 'Nuxt / Vue', kind: 'Framework', lines: ['node_modules/', '.nuxt/', '.output/', 'dist/'] },
  { id: 'svelte', name: 'SvelteKit', kind: 'Framework', lines: ['node_modules/', '.svelte-kit/', 'build/'] },
  { id: 'django', name: 'Django', kind: 'Framework', lines: ['*.log', 'db.sqlite3', 'db.sqlite3-journal', 'media/', 'staticfiles/', 'local_settings.py'] },
  { id: 'rails', name: 'Rails', kind: 'Framework', lines: ['/log/*', '/tmp/*', '!/log/.keep', '!/tmp/.keep', '/storage/*', '/public/assets', '/config/master.key', '/node_modules/'] },
  { id: 'laravel', name: 'Laravel', kind: 'Framework', lines: ['/vendor/', '/node_modules/', '/public/hot', '/public/storage', '/storage/*.key', 'Homestead.json', '.phpunit.result.cache'] },
  { id: 'android', name: 'Android', kind: 'Framework', lines: ['*.apk', '*.aab', '.gradle/', 'build/', 'local.properties', 'captures/', '.externalNativeBuild/', '.cxx/', '*.keystore', '*.jks'] },
  { id: 'unity', name: 'Unity', kind: 'Framework', lines: ['/[Ll]ibrary/', '/[Tt]emp/', '/[Oo]bj/', '/[Bb]uild/', '/[Bb]uilds/', '/[Ll]ogs/', '/[Uu]ser[Ss]ettings/', '*.csproj', '*.sln', '*.pidb', '*.booproj'] },
  { id: 'vscode', name: 'VS Code', kind: 'Editor', lines: ['.vscode/*', '!.vscode/settings.json', '!.vscode/extensions.json', '!.vscode/launch.json', '*.code-workspace'] },
  { id: 'jetbrains', name: 'JetBrains', kind: 'Editor', lines: ['.idea/', '*.iml', '*.ipr', '*.iws', 'out/'] },
  { id: 'vim', name: 'Vim', kind: 'Editor', lines: ['[._]*.s[a-v][a-z]', '[._]*.sw[a-p]', '*~', 'Session.vim', 'tags'] },
  { id: 'emacs', name: 'Emacs', kind: 'Editor', lines: ['*~', '\\#*\\#', '.#*', 'auto-save-list/'] },
  { id: 'macos', name: 'macOS', kind: 'System', lines: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes'] },
  { id: 'windows', name: 'Windows', kind: 'System', lines: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk'] },
  { id: 'linux', name: 'Linux', kind: 'System', lines: ['*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*'] },
  { id: 'env', name: 'Secrets / .env', kind: 'Tool', lines: ['.env', '.env.*', '!.env.example', '*.pem', '*.key', 'secrets.json'] },
  { id: 'logs', name: 'Logs', kind: 'Tool', lines: ['logs/', '*.log'] },
  { id: 'docker', name: 'Docker', kind: 'Tool', lines: ['docker-compose.override.yml', '.docker/'] },
  { id: 'terraform', name: 'Terraform', kind: 'Tool', lines: ['.terraform/', '*.tfstate', '*.tfstate.*', 'crash.log', '*.tfvars', '*.tfvars.json', 'override.tf', '*_override.tf', '.terraformrc'] },
  { id: 'jupyter', name: 'Jupyter', kind: 'Tool', lines: ['.ipynb_checkpoints/', '*/.ipynb_checkpoints/*'] },
  { id: 'archives', name: 'Archives', kind: 'Tool', lines: ['*.zip', '*.tar', '*.tar.gz', '*.tgz', '*.7z', '*.rar'] },
];

/** Combine templates in the order given, dropping lines already written. */
export function combine(ids: string[], extra = ''): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) continue;
    const fresh = t.lines.filter((l) => !seen.has(l));
    if (!fresh.length) continue;
    fresh.forEach((l) => seen.add(l));
    out.push(`# ${t.name}`, ...fresh, '');
  }
  const own = extra.split('\n').map((l) => l.trimEnd()).filter((l) => l && !seen.has(l));
  if (own.length) out.push('# This project', ...own, '');
  return out.join('\n').trimEnd() + (out.length ? '\n' : '');
}

// ---- Matching

export interface Rule {
  line: number;
  text: string;
  negate: boolean;
  dirOnly: boolean;
  re: RegExp;
}

function globBody(p: string): string {
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\' && i + 1 < p.length) {
      out += p[++i].replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    } else if (c === '*') {
      if (p[i + 1] === '*') {
        const before = i === 0 || p[i - 1] === '/';
        const after = i + 2 === p.length || p[i + 2] === '/';
        if (before && after) {
          if (i + 2 === p.length) out += '.*';
          else {
            out += '(?:.*/)?';
            i += 2; // eat "**/"
            continue;
          }
          i++;
          continue;
        }
        i++;
      }
      out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else if (c === '[') {
      const end = p.indexOf(']', i + 2);
      if (end < 0) out += '\\[';
      else {
        let set = p.slice(i + 1, end);
        if (set[0] === '!') set = '^' + set.slice(1);
        out += `[${set.replace(/\\/g, '\\\\')}]`;
        i = end;
      }
    } else out += c.replace(/[.+^${}()|\\/]/g, '\\$&');
  }
  return out;
}

export function parseRules(text: string): Rule[] {
  const rules: Rule[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    let t = raw.replace(/(?<!\\)\s+$/, '');
    if (!t || t.startsWith('#')) return;
    let negate = false;
    if (t.startsWith('!')) {
      negate = true;
      t = t.slice(1);
    } else if (t.startsWith('\\!') || t.startsWith('\\#')) t = t.slice(1);
    let dirOnly = false;
    if (t.endsWith('/')) {
      dirOnly = true;
      t = t.replace(/\/+$/, '');
    }
    if (!t) return;
    const anchored = t.includes('/');
    t = t.replace(/^\//, '');
    try {
      const re = new RegExp(`^${anchored ? '' : '(?:.*/)?'}${globBody(t)}$`);
      rules.push({ line: i + 1, text: raw.trim(), negate, dirOnly, re });
    } catch {
      /* a pattern git would also ignore */
    }
  });
  return rules;
}

export interface Verdict {
  path: string;
  ignored: boolean;
  rule?: Rule;
  /** Set when a parent folder is what's ignored. */
  via?: string;
}

function lastMatch(rules: Rule[], path: string, isDir: boolean): Rule | undefined {
  for (let i = rules.length - 1; i >= 0; i--) {
    const r = rules[i];
    if (r.dirOnly && !isDir) continue;
    if (r.re.test(path)) return r;
  }
  return undefined;
}

/** Decide one path (a trailing / marks a folder). Git can’t re-include a file whose folder is ignored. */
export function check(rules: Rule[], input: string): Verdict {
  const isDir = input.trim().endsWith('/');
  const path = input.trim().replace(/^\.?\/+/, '').replace(/\/+$/, '');
  const parts = path.split('/');
  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    const r = lastMatch(rules, dir, true);
    if (r && !r.negate) return { path: input.trim(), ignored: true, rule: r, via: dir + '/' };
  }
  const r = lastMatch(rules, path, isDir);
  return { path: input.trim(), ignored: !!r && !r.negate, rule: r };
}
