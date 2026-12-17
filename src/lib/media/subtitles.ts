// Turning recognised speech into text and subtitle files.
import type { Segment } from './whisper.worker.ts';
export type { Segment };

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** 00:01:02,345 (SRT) or 00:01:02.345 (VTT). */
export function stamp(sec: number, sep: ',' | '.'): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${sep}${pad(ms % 1000, 3)}`;
}

/** Breaks long lines into subtitle cards of at most `lines` lines of `chars` characters, timed by length. */
export function toCues(segs: Segment[], chars: number, lines: number): Segment[] {
  const cues: Segment[] = [];
  for (const s of segs) {
    const words = s.text.split(/\s+/).filter(Boolean);
    const cards: string[][] = [];
    let card: string[] = [];
    let line = '';
    for (const w of words) {
      if (line && (line + ' ' + w).length > chars) {
        card.push(line);
        line = '';
        if (card.length === lines) {
          cards.push(card);
          card = [];
        }
      }
      line = line ? `${line} ${w}` : w;
    }
    if (line) card.push(line);
    if (card.length) cards.push(card);
    const total = cards.reduce((n, c) => n + c.join(' ').length, 0) || 1;
    let t = s.start;
    for (const c of cards) {
      const len = ((s.end - s.start) * c.join(' ').length) / total;
      cues.push({ start: t, end: t + len, text: c.join('\n') });
      t += len;
    }
  }
  // Never overlap the next card.
  for (let i = 0; i < cues.length - 1; i++) cues[i].end = Math.min(cues[i].end, cues[i + 1].start);
  return cues;
}

export const toSrt = (cues: Segment[]) => cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
export const toVtt = (cues: Segment[]) => `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;

/** Plain text: sentences joined into paragraphs at longer pauses, with optional [m:ss] times. */
export function toText(segs: Segment[], times: boolean): string {
  const fmt = (s: number) => `[${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}]`;
  if (times) return segs.map((s) => `${fmt(s.start)} ${s.text}`).join('\n');
  let out = '';
  segs.forEach((s, i) => {
    const gap = i ? s.start - segs[i - 1].end : 0;
    out += i === 0 ? s.text : gap > 1.5 ? `\n\n${s.text}` : ` ${s.text}`;
  });
  return out;
}

/** Languages Whisper knows, the common ones first. */
export const LANGUAGES: [string, string][] = [
  ['en', 'English'], ['hi', 'Hindi'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['it', 'Italian'],
  ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['ar', 'Arabic'], ['ru', 'Russian'], ['bn', 'Bengali'], ['mr', 'Marathi'],
  ['ta', 'Tamil'], ['te', 'Telugu'], ['gu', 'Gujarati'], ['kn', 'Kannada'], ['ml', 'Malayalam'], ['pa', 'Punjabi'], ['ur', 'Urdu'],
  ['nl', 'Dutch'], ['tr', 'Turkish'], ['pl', 'Polish'], ['uk', 'Ukrainian'], ['sv', 'Swedish'], ['id', 'Indonesian'], ['vi', 'Vietnamese'],
  ['th', 'Thai'], ['fa', 'Persian'], ['he', 'Hebrew'], ['el', 'Greek'], ['cs', 'Czech'], ['ro', 'Romanian'], ['hu', 'Hungarian'],
  ['da', 'Danish'], ['fi', 'Finnish'], ['no', 'Norwegian'], ['ms', 'Malay'], ['tl', 'Tagalog'], ['sw', 'Swahili'], ['ne', 'Nepali'],
];
export const languageName = (code: string) => LANGUAGES.find(([c]) => c === code)?.[1] ?? code.toUpperCase();
