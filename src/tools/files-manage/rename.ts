// The renaming rules for Batch Rename, kept apart from the page so they can be checked on their own.

export type Case = 'keep' | 'lower' | 'upper' | 'title' | 'sentence';
export type Spaces = 'keep' | 'dash' | 'under' | 'none';
export type ExtCase = 'keep' | 'lower' | 'upper';

export interface Rules {
  template: string;
  find: string;
  replace: string;
  regex: boolean;
  matchCase: boolean;
  caseMode: Case;
  spaces: Spaces;
  start: number;
  step: number;
  digits: number;
  ext: ExtCase;
}

export interface Source {
  name: string;
  /** Folder the file sits in, if any. */
  folder: string;
  modified: number;
  size: number;
  /** When a photo was taken, if known. */
  taken?: Date;
}

export const TOKENS: [string, string][] = [
  ['{name}', 'Old name'],
  ['{n}', 'Number'],
  ['{date}', 'Date changed'],
  ['{taken}', 'Date taken'],
  ['{folder}', 'Folder'],
  ['{ext}', 'Extension'],
];

const pad2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function split(name: string): [string, string] {
  const i = name.lastIndexOf('.');
  return i > 0 ? [name.slice(0, i), name.slice(i + 1)] : [name, ''];
}

/** Checks a find pattern; returns a plain message when it's broken. */
export function patternError(r: Rules): string {
  if (!r.regex || !r.find) return '';
  try {
    new RegExp(r.find);
    return '';
  } catch {
    return 'This pattern has a mistake.';
  }
}

function applyCase(s: string, c: Case): string {
  if (c === 'lower') return s.toLocaleLowerCase();
  if (c === 'upper') return s.toLocaleUpperCase();
  if (c === 'title') return s.toLocaleLowerCase().replace(/(^|[\s_\-.(])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase());
  if (c === 'sentence') {
    const l = s.toLocaleLowerCase();
    return l.replace(/\p{L}/u, (m) => m.toLocaleUpperCase());
  }
  return s;
}

/** The new name for the file at position k (0-based) in the chosen order. */
export function newName(src: Source, k: number, r: Rules): string {
  const [stem, ext] = split(src.name);
  const num = String(r.start + k * r.step).padStart(Math.max(1, r.digits), '0');
  let s = (r.template || '{name}').replace(/\{(name|n|date|taken|folder|ext)\}/g, (_, t: string) =>
    t === 'name' ? stem : t === 'n' ? num : t === 'date' ? ymd(new Date(src.modified)) : t === 'taken' ? ymd(src.taken ?? new Date(src.modified)) : t === 'folder' ? src.folder.split('/').pop() || '' : ext,
  );
  if (r.find) {
    if (r.regex) {
      try {
        s = s.replace(new RegExp(r.find, r.matchCase ? 'g' : 'gi'), r.replace);
      } catch {
        /* shown as an error elsewhere */
      }
    } else {
      const esc = r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(esc, r.matchCase ? 'g' : 'gi'), () => r.replace);
    }
  }
  s = applyCase(s, r.caseMode);
  if (r.spaces === 'dash') s = s.replace(/\s+/g, '-');
  else if (r.spaces === 'under') s = s.replace(/\s+/g, '_');
  else if (r.spaces === 'none') s = s.replace(/\s+/g, '');
  // Characters no system allows in names.
  s = s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^\.+/, '').trim() || stem;
  const e = r.ext === 'lower' ? ext.toLowerCase() : r.ext === 'upper' ? ext.toUpperCase() : ext;
  return e && !(r.template.includes('{ext}') && s.endsWith(`.${e}`)) ? `${s}.${e}` : s;
}

/** Names for every file, with clashes made unique: "a.jpg", "a (2).jpg". */
export function allNames(srcs: Source[], r: Rules): { name: string; clash: boolean }[] {
  const used = new Map<string, number>();
  return srcs.map((src, k) => {
    const want = newName(src, k, r);
    const key = `${src.folder}/${want}`.toLowerCase();
    const n = used.get(key) ?? 0;
    used.set(key, n + 1);
    if (!n) return { name: want, clash: false };
    const [stem, ext] = split(want);
    let m = n + 1;
    let alt = `${stem} (${m})${ext ? `.${ext}` : ''}`;
    while (used.has(`${src.folder}/${alt}`.toLowerCase())) {
      m += 1;
      alt = `${stem} (${m})${ext ? `.${ext}` : ''}`;
    }
    used.set(`${src.folder}/${alt}`.toLowerCase(), 1);
    return { name: alt, clash: true };
  });
}
