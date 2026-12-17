import { catalog } from './catalog.ts';
import { ready, type ReadyInfo } from './ready.ts';
import { toolIcons } from './tool-icons.ts';

export type Origin = 'same' | 'better' | 'new';

export interface Tool {
  slug: string;
  name: string;
  category: string;
  group: string;
  /** How it compares with JellyKit. */
  origin: Origin;
  note?: string;
  ready?: ReadyInfo;
}

export interface Category {
  id: string;
  name: string;
  blurb: string;
  jellykit: number;
  groups: { name: string; tools: Tool[] }[];
  tools: Tool[];
}

export function slugify(name: string): string {
  return name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[⇄↔]/g, ' to ')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseRow(row: string, category: string, group: string): Tool {
  let rest = row;
  let note: string | undefined;
  const noteAt = rest.indexOf(' :: ');
  if (noteAt >= 0) {
    note = rest.slice(noteAt + 4).trim();
    rest = rest.slice(0, noteAt);
  }
  let origin: Origin = 'same';
  rest = rest.replace(/\s\+(better|new)\b/, (_m, flag: Origin) => {
    origin = flag;
    return '';
  });
  let slug: string | undefined;
  rest = rest.replace(/\s@([a-z0-9-]+)/, (_m, s: string) => {
    slug = s;
    return '';
  });
  const name = rest.trim();
  slug ??= slugify(name);
  const r = ready[slug];
  return { slug, name, category, group, origin, note, ready: r && (toolIcons[slug] ? { ...r, icon: toolIcons[slug] } : r) };
}

export const categories: Category[] = catalog.map((c) => {
  const groups = c.groups.map((g) => ({
    name: g.name,
    tools: g.rows.map((r) => parseRow(r, c.id, g.name)),
  }));
  return { id: c.id, name: c.name, blurb: c.blurb, jellykit: c.jellykit, groups, tools: groups.flatMap((g) => g.tools) };
});

export const tools: Tool[] = categories.flatMap((c) => c.tools);
export const readyTools: Tool[] = tools.filter((t) => t.ready);

export function getTool(slug: string): Tool | undefined {
  return tools.find((t) => t.slug === slug);
}
export function getCategory(id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}

/** Problems in the catalogue. Empty when everything is consistent. */
export function validate(): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const t of tools) {
    const prev = seen.get(t.slug);
    if (prev) problems.push(`Duplicate slug "${t.slug}": ${prev} and ${t.name}`);
    seen.set(t.slug, t.name);
  }
  for (const c of categories) {
    const fromJk = c.tools.filter((t) => t.origin !== 'new').length;
    if (fromJk !== c.jellykit) problems.push(`${c.name}: ${fromJk} JellyKit tools listed, expected ${c.jellykit}`);
  }
  for (const slug of Object.keys(ready)) {
    if (!seen.has(slug)) problems.push(`ready.ts has "${slug}" but the catalogue does not`);
  }
  return problems;
}
