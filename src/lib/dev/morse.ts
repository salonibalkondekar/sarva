// International Morse code (ITU-R M.1677-1), plus the common extras.

const TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
  ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', _: '..--.-', '"': '.-..-.', $: '...-..-', '@': '.--.-.',
  À: '.--.-', Ä: '.-.-', Å: '.--.-', Ç: '-.-..', É: '..-..', È: '.-..-', Ñ: '--.--', Ö: '---.', Ü: '..--',
};
const BACK: Record<string, string> = {};
for (const [k, v] of Object.entries(TABLE)) BACK[v] ??= k;

/** Morse for text. Letters that have no code are listed in `missing`. */
export function toMorse(text: string): { code: string; missing: string[] } {
  const missing = new Set<string>();
  const words = text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      [...w]
        .map((ch) => {
          const c = TABLE[ch] ?? TABLE[ch.normalize('NFD').replace(/[̀-ͯ]/g, '')];
          if (!c) missing.add(ch);
          return c;
        })
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean);
  return { code: words.join(' / '), missing: [...missing] };
}

/** Text from Morse. Dots may be . · • and dashes - − – —; words split by / or several spaces. */
export function fromMorse(code: string): { text: string; unknown: string[] } {
  const unknown = new Set<string>();
  const norm = code.replace(/[·•∙]/g, '.').replace(/[−–—_]/g, '-').trim();
  const text = norm
    .split(/\s*[/|]\s*|\s{3,}|\n+/)
    .map((w) =>
      w
        .split(/\s+/)
        .filter(Boolean)
        .map((c) => {
          if (BACK[c]) return BACK[c];
          unknown.add(c);
          return '?';
        })
        .join(''),
    )
    .filter(Boolean)
    .join(' ');
  return { text, unknown: [...unknown] };
}

export const looksLikeMorse = (t: string) => /^[\s.\-·•−–—_/|]+$/.test(t.trim()) && /[.\-·−]/.test(t);

/** On/off steps of the signal in dot units. Farnsworth spacing stretches the gaps only. */
export function timeline(code: string, wpm: number, fwpm: number): { on: boolean; ms: number }[] {
  const unit = 1200 / wpm;
  const gapUnit = fwpm < wpm ? (60000 / fwpm - 31 * unit) / 19 : unit;
  const out: { on: boolean; ms: number }[] = [];
  const words = code.trim().split(/\s*\/\s*/);
  words.forEach((w, wi) => {
    w.split(/\s+/).forEach((letter, li) => {
      [...letter].forEach((s, si) => {
        if (si) out.push({ on: false, ms: unit });
        out.push({ on: true, ms: s === '-' ? 3 * unit : unit });
      });
      if (li < w.split(/\s+/).length - 1) out.push({ on: false, ms: 3 * gapUnit });
    });
    if (wi < words.length - 1) out.push({ on: false, ms: 7 * gapUnit });
  });
  return out;
}

/** The signal as a mono 16-bit WAV file, with soft edges so it doesn't click. */
export function toWav(steps: { on: boolean; ms: number }[], hz: number, rate = 22050): Blob {
  const total = Math.ceil((steps.reduce((a, s) => a + s.ms, 0) / 1000) * rate) + rate / 4;
  const pcm = new Int16Array(total);
  const ramp = Math.round(rate * 0.005);
  let i = 0;
  for (const s of steps) {
    const n = Math.round((s.ms / 1000) * rate);
    if (s.on)
      for (let k = 0; k < n && i + k < total; k++) {
        const env = Math.min(1, k / ramp, (n - k) / ramp);
        pcm[i + k] = Math.round(Math.sin((2 * Math.PI * hz * (i + k)) / rate) * env * 0.6 * 32767);
      }
    i += n;
  }
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, j) => v.setUint8(o + j, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, pcm.length * 2, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: 'audio/wav' });
}
