// Unix permissions: octal, symbolic (rwxr-xr-x), ls -l, chmod commands and umask.

export type Who = 'u' | 'g' | 'o';
export type Bit = 'r' | 'w' | 'x';
export const WHO: { id: Who; name: string }[] = [
  { id: 'u', name: 'Owner' },
  { id: 'g', name: 'Group' },
  { id: 'o', name: 'Others' },
];
export const BITS: { id: Bit; name: string; value: number }[] = [
  { id: 'r', name: 'Read', value: 4 },
  { id: 'w', name: 'Write', value: 2 },
  { id: 'x', name: 'Run', value: 1 },
];

/** 12 bits: setuid 4000, setgid 2000, sticky 1000, then rwx for owner, group, others. */
export type Mode = number;

export const has = (m: Mode, who: Who, bit: Bit) => (m & (BITS.find((b) => b.id === bit)!.value << (who === 'u' ? 6 : who === 'g' ? 3 : 0))) !== 0;
export const flip = (m: Mode, who: Who, bit: Bit) => m ^ (BITS.find((b) => b.id === bit)!.value << (who === 'u' ? 6 : who === 'g' ? 3 : 0));
export const SPECIAL = [
  { id: 'setuid', name: 'Set user ID', value: 0o4000 },
  { id: 'setgid', name: 'Set group ID', value: 0o2000 },
  { id: 'sticky', name: 'Sticky', value: 0o1000 },
] as const;

export function octal(m: Mode): string {
  const s = (m & 0o7777).toString(8).padStart(3, '0');
  return m & 0o7000 ? s.padStart(4, '0') : s.slice(-3);
}

/** rwxr-xr-x, with s/S and t/T for the special bits. */
export function symbolic(m: Mode): string {
  const part = (shift: number, special: number, ch: string) => {
    const r = m & (4 << shift) ? 'r' : '-';
    const w = m & (2 << shift) ? 'w' : '-';
    const x = m & (1 << shift);
    const sp = m & special;
    return r + w + (sp ? (x ? ch : ch.toUpperCase()) : x ? 'x' : '-');
  };
  return part(6, 0o4000, 's') + part(3, 0o2000, 's') + part(0, 0o1000, 't');
}

/** chmod u=rwx,g=rx,o=rx */
export function symbolicCommand(m: Mode): string {
  const one = (who: Who, shift: number, special: number, ch: string) => {
    let s = '';
    if (m & (4 << shift)) s += 'r';
    if (m & (2 << shift)) s += 'w';
    if (m & (1 << shift)) s += 'x';
    if (m & special) s += ch;
    return `${who}=${s}`;
  };
  return [one('u', 6, 0o4000, 's'), one('g', 3, 0o2000, 's'), one('o', 0, 0o1000, 't')].join(',');
}

export class ModeError extends Error {}

/** Reads 755, 0755, 4755, rwxr-xr-x, -rwxr-xr-x (ls -l), or drwxr-xr-x. */
export function readMode(text: string): { mode: Mode; type?: string } {
  const t = text.trim();
  if (/^[0-7]{1,4}$/.test(t)) return { mode: parseInt(t, 8) };
  const m = /^([-dlcbps])?([r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-])[.+@]?$/.exec(t);
  if (m) {
    const s = m[2];
    let mode = 0;
    const set = (i: number, v: number) => {
      if (s[i] !== '-') mode |= v;
    };
    [0, 3, 6].forEach((i, k) => {
      const shift = 6 - k * 3;
      set(i, 4 << shift);
      set(i + 1, 2 << shift);
      const x = s[i + 2];
      if (x === 'x' || x === 's' || x === 't') mode |= 1 << shift;
      if (x === 's' || x === 'S') mode |= k === 0 ? 0o4000 : 0o2000;
      if (x === 't' || x === 'T') mode |= 0o1000;
    });
    const TYPES: Record<string, string> = { '-': 'File', d: 'Folder', l: 'Link', c: 'Character device', b: 'Block device', p: 'Pipe', s: 'Socket' };
    return { mode, type: m[1] ? TYPES[m[1]] : undefined };
  }
  throw new ModeError('Type an octal mode like 755 or letters like rwxr-xr-x.');
}

/** Applies a symbolic change like u+x,go-w or a=r to a mode. */
export function applySymbolic(m: Mode, expr: string, isDir = false): Mode {
  let mode = m;
  for (const clause of expr.split(',')) {
    const c = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(clause.trim());
    if (!c) throw new ModeError(`Can’t read “${clause}”. Use forms like u+x, go-w or a=r.`);
    const whos = (c[1] || 'a').replace('a', 'ugo').split('') as Who[];
    let bits = 0;
    for (const p of c[3]) {
      for (const w of whos) {
        const shift = w === 'u' ? 6 : w === 'g' ? 3 : 0;
        if (p === 'r') bits |= 4 << shift;
        if (p === 'w') bits |= 2 << shift;
        if (p === 'x' || (p === 'X' && (isDir || m & 0o111))) bits |= 1 << shift;
        if (p === 's' && w === 'u') bits |= 0o4000;
        if (p === 's' && w === 'g') bits |= 0o2000;
        if (p === 't') bits |= 0o1000;
      }
    }
    if (c[2] === '+') mode |= bits;
    else if (c[2] === '-') mode &= ~bits;
    else {
      let clear = 0;
      for (const w of whos) clear |= 7 << (w === 'u' ? 6 : w === 'g' ? 3 : 0);
      if (whos.includes('u')) clear |= 0o4000;
      if (whos.includes('g')) clear |= 0o2000;
      mode = (mode & ~clear) | bits;
    }
  }
  return mode & 0o7777;
}

/** What new files and folders get under a umask. */
export function umaskResult(umask: Mode): { file: Mode; dir: Mode } {
  return { file: 0o666 & ~umask, dir: 0o777 & ~umask };
}

export const PRESETS = [
  { mode: 0o644, use: 'Files: everyone reads, you edit' },
  { mode: 0o755, use: 'Scripts and folders' },
  { mode: 0o600, use: 'Private files, SSH keys' },
  { mode: 0o700, use: 'Private folders, ~/.ssh' },
  { mode: 0o400, use: 'Read-only, e.g. .pem keys' },
  { mode: 0o664, use: 'Shared with your group' },
  { mode: 0o775, use: 'Group-shared folders' },
  { mode: 0o777, use: 'Anyone can do anything' },
];

/** Words for a mode, with a warning when others can write. */
export function describe(m: Mode): { lines: string[]; warn?: string } {
  const who = (w: Who) => {
    const can = BITS.filter((b) => has(m, w, b.id)).map((b) => b.name.toLowerCase());
    return can.length ? can.join(', ') : 'nothing';
  };
  const lines = WHO.map((w) => `${w.name}: ${who(w.id)}`);
  let warn: string | undefined;
  if (has(m, 'o', 'w')) warn = m & 0o1000 ? undefined : 'Anyone on the machine can change or delete this.';
  if (m & 0o4000 && has(m, 'u', 'x')) lines.push('Runs as its owner, whoever starts it.');
  if (m & 0o2000) lines.push('Runs as its group; in folders, new files take the folder’s group.');
  if (m & 0o1000) lines.push('In a folder, only owners may delete their own files.');
  return { lines, warn };
}
