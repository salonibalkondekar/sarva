// Tools that are built and working. A tool appears as "Ready" on the site
// only when it has an entry in one of the files in ./ready/ (one file per
// group of tools, so each group can be worked on separately).

export interface ReadyInfo {
  /** Key of the tool's code: a file named <impl>.tool.tsx under src/tools. */
  impl: string;
  /** Optional stroke icon path (24x24) for the tool; the category icon is used otherwise. */
  icon?: string;
  /** One or two sentences: the page's meta description and the card text. */
  description: string;
  /** File types the tool takes, for the home page drop zone. */
  accepts?: { mime?: string[]; ext?: string[] };
  /** Kept for a future help panel; not shown on the page today. */
  steps?: string[];
  notes?: string[];
  faq?: { q: string; a: string }[];
}

const modules = import.meta.glob<{ default: Record<string, ReadyInfo> }>('./ready/*.ts', { eager: true });

export const ready: Record<string, ReadyInfo> = Object.assign({}, ...Object.values(modules).map((m) => m.default));
