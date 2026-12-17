// Keyboard event details: names, shortcuts, snippets and a drawn US layout.

export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  location: number;
}

export const LOCATIONS = ['Standard', 'Left side', 'Right side', 'Number pad'];

const MODIFIERS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'Fn', 'OS']);
export const isModifier = (key: string) => MODIFIERS.has(key);

const MAC_NAMES: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: '↩', Backspace: '⌫', Delete: '⌦', Escape: 'Esc', Tab: '⇥', ' ': 'Space' };
const PC_NAMES: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Esc', ' ': 'Space', Delete: 'Del' };

/** How a key reads on screen: "Space" for " ", "Dead key" for an accent waiting for the next key. */
export function keyName(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'Dead') return 'Dead key';
  if (key === 'Process') return 'Typing (IME)';
  if (key === 'Unidentified') return 'Unknown';
  return key;
}

/** The main key of a shortcut, from its position so Option+A on a Mac still reads "A". */
function mainKey(e: KeyLike, mac: boolean): string {
  let m: RegExpMatchArray | null;
  if ((m = e.code.match(/^Key([A-Z])$/))) return m[1];
  if ((m = e.code.match(/^Digit(\d)$/))) return m[1];
  const names = mac ? MAC_NAMES : PC_NAMES;
  if (names[e.key]) return names[e.key];
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

/** "⌃⌥⇧⌘K" on a Mac, "Ctrl+Alt+Shift+Win+K" elsewhere. */
export function shortcut(e: KeyLike, mac: boolean): string {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push(mac ? '⌃' : 'Ctrl');
  if (e.altKey) mods.push(mac ? '⌥' : 'Alt');
  if (e.shiftKey) mods.push(mac ? '⇧' : 'Shift');
  if (e.metaKey) mods.push(mac ? '⌘' : 'Win');
  if (!isModifier(e.key)) mods.push(mainKey(e, mac));
  return mods.join(mac ? '' : '+');
}

export function modsText(e: KeyLike, mac: boolean): string {
  const m: string[] = [];
  if (e.ctrlKey) m.push(mac ? 'Control' : 'Ctrl');
  if (e.altKey) m.push(mac ? 'Option' : 'Alt');
  if (e.shiftKey) m.push('Shift');
  if (e.metaKey) m.push(mac ? 'Command' : 'Windows');
  return m.join(' + ');
}

const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** A JavaScript condition that matches this press in a keydown handler. */
export function condition(e: KeyLike): string {
  // Option on a Mac turns letters into symbols, so test the key's position then
  const byCode = e.altKey && !isModifier(e.key) && /^(Key|Digit)/.test(e.code);
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('e.ctrlKey');
  if (e.altKey) parts.push('e.altKey');
  // "!" already means Shift was held; letters and named keys say it outright
  if (e.shiftKey && (e.key.length !== 1 || byCode || /\p{L}/u.test(e.key))) parts.push('e.shiftKey');
  if (e.metaKey) parts.push('e.metaKey');
  parts.push(byCode ? `e.code === ${q(e.code)}` : `e.key === ${q(e.key)}`);
  return parts.join(' && ');
}

export type KeyCap = [code: string, label: string, width?: number];

const F = Array.from({ length: 12 }, (_, i): KeyCap => [`F${i + 1}`, `F${i + 1}`]);
const letters = (s: string): KeyCap[] => [...s].map((c) => [`Key${c}`, c]);

export function layout(mac: boolean): KeyCap[][] {
  const meta = mac ? '⌘' : 'Win';
  const alt = mac ? '⌥' : 'Alt';
  return [
    [['Escape', 'Esc'], ...F],
    [['Backquote', '`'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d): KeyCap => [`Digit${d}`, String(d)]), ['Minus', '-'], ['Equal', '='], ['Backspace', mac ? '⌫' : 'Backspace', 2]],
    [['Tab', 'Tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5]],
    [['CapsLock', 'Caps', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter', 2.25]],
    [['ShiftLeft', 'Shift', 2.25], ...letters('ZXCVBNM'), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', 2.75]],
    [['ControlLeft', mac ? '⌃' : 'Ctrl', 1.25], [mac ? 'AltLeft' : 'MetaLeft', mac ? alt : meta, 1.25], [mac ? 'MetaLeft' : 'AltLeft', mac ? meta : alt, 1.25], ['Space', '', 6.25], [mac ? 'MetaRight' : 'AltRight', mac ? meta : alt, 1.25], [mac ? 'AltRight' : 'MetaRight', mac ? alt : meta, 1.25], ['ContextMenu', '☰', 1.25], ['ControlRight', mac ? '⌃' : 'Ctrl', 1.25]],
  ];
}

export const NAV: KeyCap[][] = [
  [['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause']],
  [['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp']],
  [['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn']],
  [],
  [['', ''], ['ArrowUp', '↑'], ['', '']],
  [['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
];

export const DRAWN = new Set([...layout(false), ...layout(true), ...NAV].flat().map((k) => k[0]).filter(Boolean));
